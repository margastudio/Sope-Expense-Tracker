import crypto from 'node:crypto';
import net from 'node:net';
import type { Request, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import type {
  AuthorizationParams,
  OAuthServerProvider,
} from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import {
  InvalidClientMetadataError,
  InvalidGrantError,
  InvalidRequestError,
  InvalidScopeError,
  InvalidTokenError,
} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type {
  OAuthClientInformationFull,
  OAuthTokenRevocationRequest,
  OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';

export const SUPPORTED_SCOPES = ['mcp:read', 'mcp:write'] as const;
const ACCESS_TOKEN_TTL_SECONDS = 3600; // 1 hora
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 3600; // 30 días
const AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutos
const TX_TTL_SECONDS = 10 * 60; // 10 minutos
const CSRF_COOKIE_NAME = 'sope_oauth_csrf';

export interface OAuthAuthCodeRecord {
  codeHash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  codeChallenge: string;
  scopes: string[];
  resource?: string;
  expiresAt: string;
  consumedAt?: string | null;
}

export interface OAuthRefreshTokenRecord {
  tokenHash: string;
  clientId: string;
  userId: string;
  scopes: string[];
  resource?: string;
  expiresAt: string;
  revokedAt?: string | null;
}

export interface OAuthStorage {
  getClient(clientId: string): Promise<OAuthClientInformationFull | undefined>;
  saveClient(client: OAuthClientInformationFull): Promise<OAuthClientInformationFull>;
  saveAuthCode(record: OAuthAuthCodeRecord): Promise<void>;
  getAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined>;
  consumeAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined>;
  saveRefreshToken(record: OAuthRefreshTokenRecord): Promise<void>;
  getRefreshToken(tokenHash: string): Promise<OAuthRefreshTokenRecord | undefined>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
}

export interface AuthenticatedIdentity {
  userId: string;
  email: string;
}

export interface UserAuthenticator {
  signIn(email: string, password: string): Promise<AuthenticatedIdentity>;
  signUp(email: string, password: string): Promise<AuthenticatedIdentity>;
  verifySupabaseToken?(jwt: string): Promise<AuthenticatedIdentity | null>;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function deriveAesKey(secret: Uint8Array): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptSecret(plaintext: string, keyMaterial: Uint8Array): string {
  const iv = crypto.randomBytes(12);
  const key = deriveAesKey(keyMaterial);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decryptSecret(payload: string, keyMaterial: Uint8Array): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Formato inválido de secreto cifrado');
  }
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  const key = deriveAesKey(keyMaterial);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowedRedirectUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.hash) return false;
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    clean === 'localhost' ||
    clean === 'ip6-localhost' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    const octets = clean.split('.').map(Number);
    if (octets[0] === 10 || octets[0] === 127 || octets[0] === 0) return true;
    if (octets[0] === 169 && octets[1] === 254) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
    if (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) return true;
  }
  if (ipVersion === 6) {
    if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

async function fetchCimdMetadata(clientIdUrl: string): Promise<OAuthClientInformationFull | undefined> {
  let url: URL;
  try {
    url = new URL(clientIdUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' || url.username || url.password || isPrivateOrLoopbackHost(url.hostname)) {
    return undefined;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url.href, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      redirect: 'error',
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as Record<string, unknown>;
    if (json.client_id !== clientIdUrl) return undefined;
    if (!Array.isArray(json.redirect_uris) || json.redirect_uris.length === 0) return undefined;
    const redirectUris = json.redirect_uris.filter(
      (u): u is string => typeof u === 'string' && isAllowedRedirectUri(u)
    );
    if (redirectUris.length !== json.redirect_uris.length) return undefined;

    return {
      client_id: clientIdUrl,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: typeof json.client_name === 'string' ? json.client_name : url.hostname,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: typeof json.scope === 'string' ? json.scope : SUPPORTED_SCOPES.join(' '),
    };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export function createSupabaseUserAuthenticator(supabaseAuth: SupabaseClient): UserAuthenticator {
  return {
    async signIn(email: string, password: string): Promise<AuthenticatedIdentity> {
      const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        throw new Error(error?.message || 'Credenciales inválidas en Supabase Auth');
      }
      return {
        userId: data.user.id,
        email: data.user.email || email,
      };
    },
    async signUp(email: string, password: string): Promise<AuthenticatedIdentity> {
      const { data, error } = await supabaseAuth.auth.signUp({ email, password });
      if (error || !data.user) {
        throw new Error(error?.message || 'No se pudo crear la cuenta en Supabase Auth');
      }
      if (!data.session) {
        throw new Error(
          'Cuenta creada. Revisa tu correo para confirmar el email en Supabase antes de autorizar.'
        );
      }
      return {
        userId: data.user.id,
        email: data.user.email || email,
      };
    },
    async verifySupabaseToken(jwt: string): Promise<AuthenticatedIdentity | null> {
      const { data, error } = await supabaseAuth.auth.getUser(jwt);
      if (error || !data.user) {
        return null;
      }
      return {
        userId: data.user.id,
        email: data.user.email || '',
      };
    },
  };
}

export class SupabaseOAuthStorage implements OAuthStorage {
  constructor(
    private readonly adminClient: SupabaseClient,
    private readonly secretKey: Uint8Array
  ) {}

  async getClient(clientId: string): Promise<OAuthClientInformationFull | undefined> {
    const { data, error } = await this.adminClient
      .from('mcp_oauth_clients')
      .select('*')
      .eq('client_id', clientId)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al consultar cliente OAuth: ${error.message}`);
    }
    if (!data) return undefined;

    const decryptedSecret = data.client_secret_encrypted
      ? decryptSecret(String(data.client_secret_encrypted), this.secretKey)
      : undefined;

    return {
      ...(typeof data.metadata === 'object' && data.metadata ? data.metadata : {}),
      client_id: data.client_id,
      client_secret: decryptedSecret,
      client_secret_expires_at: data.client_secret_expires_at ?? undefined,
      client_id_issued_at: Number(data.client_id_issued_at),
      redirect_uris: Array.isArray(data.redirect_uris) ? data.redirect_uris : [],
      client_name: data.client_name ?? undefined,
      token_endpoint_auth_method: data.token_endpoint_auth_method ?? 'none',
      grant_types: Array.isArray(data.grant_types) ? data.grant_types : ['authorization_code'],
      response_types: Array.isArray(data.response_types) ? data.response_types : ['code'],
      scope: data.scope ?? undefined,
    };
  }

  async saveClient(client: OAuthClientInformationFull): Promise<OAuthClientInformationFull> {
    const encryptedSecret = client.client_secret
      ? encryptSecret(client.client_secret, this.secretKey)
      : null;

    const metadataCopy: Record<string, unknown> = { ...client };
    delete metadataCopy.client_secret;

    const { error } = await this.adminClient.from('mcp_oauth_clients').upsert({
      client_id: client.client_id,
      client_secret_encrypted: encryptedSecret,
      client_secret_expires_at: client.client_secret_expires_at ?? null,
      client_id_issued_at: client.client_id_issued_at ?? Math.floor(Date.now() / 1000),
      redirect_uris: client.redirect_uris,
      client_name: client.client_name ?? null,
      token_endpoint_auth_method: client.token_endpoint_auth_method ?? 'none',
      grant_types: client.grant_types ?? ['authorization_code', 'refresh_token'],
      response_types: client.response_types ?? ['code'],
      scope: client.scope ?? null,
      metadata: metadataCopy,
    });

    if (error) {
      throw new Error(`Error al guardar cliente OAuth: ${error.message}`);
    }
    return client;
  }

  async saveAuthCode(record: OAuthAuthCodeRecord): Promise<void> {
    const { error } = await this.adminClient.from('mcp_oauth_codes').insert({
      code_hash: record.codeHash,
      client_id: record.clientId,
      user_id: record.userId,
      redirect_uri: record.redirectUri,
      code_challenge: record.codeChallenge,
      scopes: record.scopes,
      resource: record.resource ?? null,
      expires_at: record.expiresAt,
      consumed_at: null,
    });
    if (error) {
      throw new Error(`Error al guardar código OAuth: ${error.message}`);
    }
  }

  async getAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined> {
    const { data, error } = await this.adminClient
      .from('mcp_oauth_codes')
      .select('*')
      .eq('code_hash', codeHash)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al leer código OAuth: ${error.message}`);
    }
    if (!data) return undefined;

    return {
      codeHash: data.code_hash,
      clientId: data.client_id,
      userId: data.user_id,
      redirectUri: data.redirect_uri,
      codeChallenge: data.code_challenge,
      scopes: Array.isArray(data.scopes) ? data.scopes : [],
      resource: data.resource ?? undefined,
      expiresAt: data.expires_at,
      consumedAt: data.consumed_at ?? null,
    };
  }

  async consumeAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.adminClient
      .from('mcp_oauth_codes')
      .update({ consumed_at: nowIso })
      .eq('code_hash', codeHash)
      .is('consumed_at', null)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new Error(`Error al consumir código OAuth: ${error.message}`);
    }
    if (!data) return undefined;

    return {
      codeHash: data.code_hash,
      clientId: data.client_id,
      userId: data.user_id,
      redirectUri: data.redirect_uri,
      codeChallenge: data.code_challenge,
      scopes: Array.isArray(data.scopes) ? data.scopes : [],
      resource: data.resource ?? undefined,
      expiresAt: data.expires_at,
      consumedAt: data.consumed_at ?? nowIso,
    };
  }

  async saveRefreshToken(record: OAuthRefreshTokenRecord): Promise<void> {
    const { error } = await this.adminClient.from('mcp_oauth_refresh_tokens').insert({
      token_hash: record.tokenHash,
      client_id: record.clientId,
      user_id: record.userId,
      scopes: record.scopes,
      resource: record.resource ?? null,
      expires_at: record.expiresAt,
      revoked_at: null,
    });
    if (error) {
      throw new Error(`Error al guardar refresh token: ${error.message}`);
    }
  }

  async getRefreshToken(tokenHash: string): Promise<OAuthRefreshTokenRecord | undefined> {
    const { data, error } = await this.adminClient
      .from('mcp_oauth_refresh_tokens')
      .select('*')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al consultar refresh token: ${error.message}`);
    }
    if (!data) return undefined;

    return {
      tokenHash: data.token_hash,
      clientId: data.client_id,
      userId: data.user_id,
      scopes: Array.isArray(data.scopes) ? data.scopes : [],
      resource: data.resource ?? undefined,
      expiresAt: data.expires_at,
      revokedAt: data.revoked_at ?? null,
    };
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    const { error } = await this.adminClient
      .from('mcp_oauth_refresh_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('token_hash', tokenHash)
      .is('revoked_at', null);

    if (error) {
      throw new Error(`Error al revocar refresh token: ${error.message}`);
    }
  }
}

export class InMemoryOAuthStorage implements OAuthStorage {
  private clients = new Map<string, OAuthClientInformationFull>();
  private codes = new Map<string, OAuthAuthCodeRecord>();
  private refreshTokens = new Map<string, OAuthRefreshTokenRecord>();

  async getClient(clientId: string): Promise<OAuthClientInformationFull | undefined> {
    return this.clients.get(clientId);
  }

  async saveClient(client: OAuthClientInformationFull): Promise<OAuthClientInformationFull> {
    this.clients.set(client.client_id, client);
    return client;
  }

  async saveAuthCode(record: OAuthAuthCodeRecord): Promise<void> {
    this.codes.set(record.codeHash, { ...record });
  }

  async getAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined> {
    return this.codes.get(codeHash);
  }

  async consumeAuthCode(codeHash: string): Promise<OAuthAuthCodeRecord | undefined> {
    const existing = this.codes.get(codeHash);
    if (!existing || existing.consumedAt) return undefined;
    existing.consumedAt = new Date().toISOString();
    this.codes.set(codeHash, existing);
    return existing;
  }

  async saveRefreshToken(record: OAuthRefreshTokenRecord): Promise<void> {
    this.refreshTokens.set(record.tokenHash, { ...record });
  }

  async getRefreshToken(tokenHash: string): Promise<OAuthRefreshTokenRecord | undefined> {
    return this.refreshTokens.get(tokenHash);
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    const existing = this.refreshTokens.get(tokenHash);
    if (existing && !existing.revokedAt) {
      existing.revokedAt = new Date().toISOString();
      this.refreshTokens.set(tokenHash, existing);
    }
  }
}

function normalizeResourceUrl(value: string): string {
  const hashIdx = value.indexOf('#');
  const noHash = hashIdx === -1 ? value : value.slice(0, hashIdx);
  return noHash.replace(/\/$/, '');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SopeOAuthProviderOptions {
  storage: OAuthStorage;
  authenticator: UserAuthenticator;
  jwtSecret: Uint8Array;
  issuerUrl: URL;
  resourceServerUrl: URL;
}

export class SopeOAuthProvider implements OAuthServerProvider {
  public readonly clientsStore: OAuthRegisteredClientsStore;
  private readonly storage: OAuthStorage;
  private readonly authenticator: UserAuthenticator;
  private readonly jwtSecret: Uint8Array;
  private readonly issuerUrl: URL;
  private readonly resourceServerUrl: URL;

  constructor(options: SopeOAuthProviderOptions) {
    this.storage = options.storage;
    this.authenticator = options.authenticator;
    this.jwtSecret = options.jwtSecret;
    this.issuerUrl = options.issuerUrl;
    this.resourceServerUrl = options.resourceServerUrl;

    this.clientsStore = {
      getClient: async (clientId: string) => {
        const stored = await this.storage.getClient(clientId);
        if (stored) return stored;
        if (clientId.startsWith('https://')) {
          return fetchCimdMetadata(clientId);
        }
        return undefined;
      },
      registerClient: async (client) => {
        if (!Array.isArray(client.redirect_uris) || client.redirect_uris.length === 0) {
          throw new InvalidClientMetadataError('redirect_uris es obligatorio');
        }
        for (const uri of client.redirect_uris) {
          if (!isAllowedRedirectUri(uri)) {
            throw new InvalidClientMetadataError(`redirect_uri no permitido: ${uri}`);
          }
        }
        const clientWithOptionalId = client as Partial<OAuthClientInformationFull>;
        const fullClient: OAuthClientInformationFull = {
          ...client,
          client_id: clientWithOptionalId.client_id || crypto.randomUUID(),
          client_id_issued_at:
            clientWithOptionalId.client_id_issued_at || Math.floor(Date.now() / 1000),
        };
        return this.storage.saveClient(fullClient);
      },
    };
  }

  private validateAndNormalizeScopes(requestedScopes?: string[]): string[] {
    if (!requestedScopes || requestedScopes.length === 0) {
      return [...SUPPORTED_SCOPES];
    }
    const clean = requestedScopes.filter(Boolean);
    if (clean.length === 0) {
      return [...SUPPORTED_SCOPES];
    }
    const unsupported = clean.filter(
      (s) => !SUPPORTED_SCOPES.includes(s as (typeof SUPPORTED_SCOPES)[number])
    );
    if (unsupported.length > 0) {
      throw new InvalidScopeError(`Scopes no soportados: ${unsupported.join(', ')}`);
    }
    return Array.from(new Set(clean));
  }

  private validateResourceParam(resource?: URL): string {
    const expected = normalizeResourceUrl(this.resourceServerUrl.href);
    if (!resource) return this.resourceServerUrl.href;
    const requested = normalizeResourceUrl(resource.href);
    if (requested !== expected) {
      throw new InvalidRequestError('El parámetro resource no coincide con este servidor MCP');
    }
    return this.resourceServerUrl.href;
  }

  async authorize(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
    res: Response
  ): Promise<void> {
    const scopes = this.validateAndNormalizeScopes(params.scopes);
    const resource = this.validateResourceParam(params.resource);
    const csrfToken = crypto.randomBytes(24).toString('base64url');

    const txJwt = await new SignJWT({
      clientId: client.client_id,
      clientName: client.client_name || client.client_id,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      state: params.state ?? null,
      scopes,
      resource,
      csrf: csrfToken,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(this.issuerUrl.href)
      .setAudience('sope-oauth-tx')
      .setIssuedAt()
      .setExpirationTime(`${TX_TTL_SECONDS}s`)
      .sign(this.jwtSecret);

    const isHttps =
      this.issuerUrl.protocol === 'https:' ||
      res.req?.headers['x-forwarded-proto'] === 'https';

    res.setHeader(
      'Set-Cookie',
      `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TX_TTL_SECONDS}${
        isHttps ? '; Secure' : ''
      }`
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
    res.status(200).send(
      this.renderConsentHtml({
        txJwt,
        clientName: client.client_name || client.client_id,
        scopes,
      })
    );
  }

  async handleConsentPost(req: Request, res: Response): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, string>;
    const txToken = typeof body.oauth_tx === 'string' ? body.oauth_tx : '';
    if (!txToken) {
      res.status(400).send('Solicitud OAuth inválida o expirada.');
      return;
    }

    let txPayload: {
      clientId: string;
      clientName: string;
      redirectUri: string;
      codeChallenge: string;
      state: string | null;
      scopes: string[];
      resource: string;
      csrf: string;
    };

    try {
      const verified = await jwtVerify(txToken, this.jwtSecret, {
        issuer: this.issuerUrl.href,
        audience: 'sope-oauth-tx',
        algorithms: ['HS256'],
      });
      txPayload = verified.payload as unknown as typeof txPayload;
    } catch {
      res.status(400).send('La sesión de autorización expiró. Volvé a iniciar la conexión desde ChatGPT.');
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieCsrf = cookies[CSRF_COOKIE_NAME];
    if (!cookieCsrf || !txPayload.csrf || !safeEqualStrings(cookieCsrf, txPayload.csrf)) {
      res.status(403).send('Validación CSRF inválida. Recargá la pantalla de autorización.');
      return;
    }

    if (body.action === 'deny') {
      const denyUrl = new URL(txPayload.redirectUri);
      denyUrl.searchParams.set('error', 'access_denied');
      denyUrl.searchParams.set('error_description', 'El usuario canceló la autorización');
      if (txPayload.state) denyUrl.searchParams.set('state', txPayload.state);
      res.redirect(302, denyUrl.href);
      return;
    }

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const authMode = body.mode === 'signup' ? 'signup' : 'signin';

    if (!email || !password || password.length < 6) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(400).send(
        this.renderConsentHtml({
          txJwt: txToken,
          clientName: txPayload.clientName,
          scopes: txPayload.scopes,
          email,
          errorMessage: 'Ingresá un correo válido y contraseña (mínimo 6 caracteres).',
        })
      );
      return;
    }

    let identity: AuthenticatedIdentity;
    try {
      identity =
        authMode === 'signup'
          ? await this.authenticator.signUp(email, password)
          : await this.authenticator.signIn(email, password);
    } catch (err) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(401).send(
        this.renderConsentHtml({
          txJwt: txToken,
          clientName: txPayload.clientName,
          scopes: txPayload.scopes,
          email,
          errorMessage: err instanceof Error ? err.message : 'No se pudo autenticar la cuenta.',
        })
      );
      return;
    }

    const rawCode = crypto.randomBytes(32).toString('base64url');
    await this.storage.saveAuthCode({
      codeHash: sha256Hex(rawCode),
      clientId: txPayload.clientId,
      userId: identity.userId,
      redirectUri: txPayload.redirectUri,
      codeChallenge: txPayload.codeChallenge,
      scopes: txPayload.scopes,
      resource: txPayload.resource,
      expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS).toISOString(),
    });

    res.setHeader('Set-Cookie', `${CSRF_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    const redirectUrl = new URL(txPayload.redirectUri);
    redirectUrl.searchParams.set('code', rawCode);
    if (txPayload.state) {
      redirectUrl.searchParams.set('state', txPayload.state);
    }
    res.redirect(302, redirectUrl.href);
  }

  async challengeForAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string
  ): Promise<string> {
    const record = await this.storage.getAuthCode(sha256Hex(authorizationCode));
    if (!record || record.clientId !== client.client_id) {
      throw new InvalidGrantError('Código de autorización inválido');
    }
    if (record.consumedAt) {
      throw new InvalidGrantError('El código de autorización ya fue utilizado');
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      throw new InvalidGrantError('El código de autorización expiró');
    }
    return record.codeChallenge;
  }

  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
    _codeVerifier?: string,
    redirectUri?: string,
    resource?: URL
  ): Promise<OAuthTokens> {
    const codeHash = sha256Hex(authorizationCode);
    const record = await this.storage.consumeAuthCode(codeHash);
    if (!record || record.clientId !== client.client_id) {
      throw new InvalidGrantError('Código de autorización inválido o ya consumido');
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      throw new InvalidGrantError('Código de autorización expirado');
    }
    if (redirectUri && record.redirectUri !== redirectUri) {
      throw new InvalidGrantError('redirect_uri no coincide con la solicitud original');
    }

    const boundResource = record.resource || this.resourceServerUrl.href;
    if (resource && normalizeResourceUrl(resource.href) !== normalizeResourceUrl(boundResource)) {
      throw new InvalidGrantError('resource no coincide con el autorizado');
    }

    return this.issueTokenPair(client.client_id, record.userId, record.scopes, boundResource);
  }

  async exchangeRefreshToken(
    client: OAuthClientInformationFull,
    refreshToken: string,
    scopes?: string[],
    resource?: URL
  ): Promise<OAuthTokens> {
    const tokenHash = sha256Hex(refreshToken);
    const existing = await this.storage.getRefreshToken(tokenHash);
    if (!existing || existing.clientId !== client.client_id || existing.revokedAt) {
      throw new InvalidGrantError('Refresh token inválido o revocado');
    }
    if (new Date(existing.expiresAt).getTime() <= Date.now()) {
      throw new InvalidGrantError('Refresh token expirado');
    }

    let grantedScopes = existing.scopes;
    if (scopes && scopes.length > 0) {
      const invalid = scopes.filter((s) => !existing.scopes.includes(s));
      if (invalid.length > 0) {
        throw new InvalidScopeError('No se pueden ampliar permisos durante el refresh');
      }
      grantedScopes = scopes;
    }

    const boundResource = existing.resource || this.resourceServerUrl.href;
    if (resource && normalizeResourceUrl(resource.href) !== normalizeResourceUrl(boundResource)) {
      throw new InvalidGrantError('resource inválido para este refresh token');
    }

    await this.storage.revokeRefreshToken(tokenHash);
    return this.issueTokenPair(client.client_id, existing.userId, grantedScopes, boundResource);
  }

  private async issueTokenPair(
    clientId: string,
    userId: string,
    scopes: string[],
    resource: string
  ): Promise<OAuthTokens> {
    const accessToken = await new SignJWT({
      client_id: clientId,
      scope: scopes.join(' '),
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .setIssuer(this.issuerUrl.href)
      .setAudience(resource)
      .setSubject(userId)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.jwtSecret);

    const rawRefreshToken = crypto.randomBytes(32).toString('base64url');
    await this.storage.saveRefreshToken({
      tokenHash: sha256Hex(rawRefreshToken),
      clientId,
      userId,
      scopes,
      resource,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString(),
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: rawRefreshToken,
      scope: scopes.join(' '),
    };
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    try {
      const { payload } = await jwtVerify(token, this.jwtSecret, {
        issuer: this.issuerUrl.href,
        audience: this.resourceServerUrl.href,
        algorithms: ['HS256'],
      });

      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const clientId = typeof payload.client_id === 'string' ? payload.client_id : '';
      const rawScope = typeof payload.scope === 'string' ? payload.scope : '';
      const exp = typeof payload.exp === 'number' ? payload.exp : undefined;

      if (!sub || !clientId || !exp) {
        throw new InvalidTokenError('Token sin claims obligatorios (sub/client_id/exp)');
      }

      const scopes = rawScope
        .split(' ')
        .map((s) => s.trim())
        .filter(Boolean);

      return {
        token,
        clientId,
        scopes,
        expiresAt: exp,
        resource: this.resourceServerUrl,
        extra: {
          userId: sub,
        },
      };
    } catch (err) {
      if (err instanceof InvalidTokenError) throw err;
      throw new InvalidTokenError('Token de acceso inválido, expirado o con audiencia incorrecta');
    }
  }

  async revokeToken(
    client: OAuthClientInformationFull,
    request: OAuthTokenRevocationRequest
  ): Promise<void> {
    const tokenHash = sha256Hex(request.token);
    const existing = await this.storage.getRefreshToken(tokenHash);
    if (existing && existing.clientId === client.client_id) {
      await this.storage.revokeRefreshToken(tokenHash);
    }
  }

  private renderConsentHtml(opts: {
    txJwt: string;
    clientName: string;
    scopes: string[];
    email?: string;
    errorMessage?: string;
  }): string {
    const scopeLabels: Record<string, string> = {
      'mcp:read': 'Leer tus movimientos recientes (listarMovimientos)',
      'mcp:write': 'Registrar gastos e ingresos en tu cuenta (registrarGasto, registrarIngreso)',
    };
    const scopesHtml = opts.scopes
      .map((s) => `<li>${escapeHtml(scopeLabels[s] || s)}</li>`)
      .join('');

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Autorizar Sope Finance · OAuth 2.1</title>
  <style>
    body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:#FBF5DB; color:#46261A; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:20px; }
    .card { width:100%; max-width:440px; background:#FFFDF8; border:1px solid rgba(102,58,41,.18); border-radius:24px; padding:28px; box-shadow:0 12px 36px rgba(102,58,41,.09); }
    .brand { display:flex; align-items:center; gap:12px; margin-bottom:16px; }
    .badge { width:40px; height:40px; border-radius:12px; background:#663A29; color:#FBF5DB; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:18px; }
    h1 { font-size:22px; margin:0; }
    .sub { font-size:13px; color:#8E6554; margin:4px 0 16px; }
    .scopes { background:#FAF4E4; border:1px solid rgba(102,58,41,.12); border-radius:14px; padding:12px 16px; margin-bottom:16px; font-size:13px; }
    .scopes ul { margin:8px 0 0; padding-left:18px; }
    .err { background:#FDF0EE; border:1px solid rgba(185,107,116,.5); color:#6B282F; border-radius:12px; padding:10px 12px; font-size:12px; margin-bottom:14px; }
    label { display:block; font-size:12px; font-weight:600; margin-bottom:6px; color:#663A29; }
    input[type="email"], input[type="password"] { width:100%; box-sizing:border-box; padding:10px 12px; border-radius:12px; border:1px solid rgba(102,58,41,.22); background:#FAF4E4; color:#46261A; margin-bottom:12px; font-size:14px; }
    .modes { display:flex; gap:12px; margin-bottom:14px; font-size:12px; }
    .actions { display:flex; gap:10px; margin-top:8px; }
    button { flex:1; border:none; border-radius:12px; padding:11px 14px; font-size:13px; font-weight:600; cursor:pointer; }
    .primary { background:#663A29; color:#FBF5DB; }
    .secondary { background:#FAF4E4; color:#663A29; border:1px solid rgba(102,58,41,.2); }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <div class="badge">S</div>
      <div>
        <h1>Conectar Sope Finance</h1>
        <p class="sub">Cliente solicitante: <strong>${escapeHtml(opts.clientName)}</strong></p>
      </div>
    </div>

    <div class="scopes">
      <strong>Permisos solicitados:</strong>
      <ul>${scopesHtml}</ul>
    </div>

    ${opts.errorMessage ? `<div class="err">${escapeHtml(opts.errorMessage)}</div>` : ''}

    <form method="POST" action="/oauth/consent">
      <input type="hidden" name="oauth_tx" value="${escapeHtml(opts.txJwt)}" />
      <label for="email">Correo de tu cuenta Sope (Supabase)</label>
      <input id="email" name="email" type="email" required value="${escapeHtml(opts.email || '')}" placeholder="tu@correo.com" />

      <label for="password">Contraseña</label>
      <input id="password" name="password" type="password" required minlength="6" placeholder="Mínimo 6 caracteres" />

      <div class="modes">
        <label style="display:flex;align-items:center;gap:6px;font-weight:500;">
          <input type="radio" name="mode" value="signin" checked /> Iniciar sesión
        </label>
        <label style="display:flex;align-items:center;gap:6px;font-weight:500;">
          <input type="radio" name="mode" value="signup" /> Crear cuenta nueva
        </label>
      </div>

      <div class="actions">
        <button type="submit" name="action" value="deny" class="secondary" formnovalidate>Cancelar</button>
        <button type="submit" name="action" value="approve" class="primary">Autorizar acceso</button>
      </div>
    </form>
  </main>
</body>
</html>`;
  }
}
