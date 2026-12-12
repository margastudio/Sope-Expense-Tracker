import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface ServerConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  oauthJwtSecret: Uint8Array;
  oauthIssuerUrl?: string;
  allowedCorsOrigins: string[];
  defaultUsdToCny: number;
  defaultCnyToArs: number;
}

let ephemeralJwtSecret: Uint8Array | null = null;

function getJwtSecretBytes(): Uint8Array {
  const configured = process.env.OAUTH_JWT_SECRET?.trim();
  if (configured) {
    if (configured.length < 32) {
      return new Uint8Array(crypto.createHash('sha256').update(configured).digest());
    }
    return new TextEncoder().encode(configured);
  }
  if (!ephemeralJwtSecret) {
    ephemeralJwtSecret = new Uint8Array(crypto.randomBytes(32));
  }
  return ephemeralJwtSecret;
}

export function loadServerConfig(): ServerConfig {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const supabaseServiceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();

  const oauthIssuerUrl = (
    process.env.OAUTH_ISSUER_URL ||
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  )
    .trim()
    .replace(/\/+$/, '');

  const allowedCorsOrigins = (process.env.ALLOWED_CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const usdToCny = Number(process.env.MCP_EXCHANGE_RATE_USD_TO_CNY || 7.24);
  const cnyToArs = Number(process.env.MCP_EXCHANGE_RATE_CNY_TO_ARS || 145);

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    oauthJwtSecret: getJwtSecretBytes(),
    oauthIssuerUrl: oauthIssuerUrl || undefined,
    allowedCorsOrigins,
    defaultUsdToCny: Number.isFinite(usdToCny) && usdToCny > 0 ? usdToCny : 7.24,
    defaultCnyToArs: Number.isFinite(cnyToArs) && cnyToArs > 0 ? cnyToArs : 145,
  };
}

export function createSupabaseAuthClient(config: ServerConfig): SupabaseClient {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el servidor.');
  }
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createSupabaseAdminClient(config: ServerConfig): SupabaseClient {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.');
  }
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function resolveBaseUrlFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  fallbackOrigin?: string
): URL {
  if (fallbackOrigin) {
    return new URL(fallbackOrigin);
  }
  const rawHost = headers['x-forwarded-host'] || headers.host || 'localhost:3001';
  const host = Array.isArray(rawHost) ? rawHost[0] : rawHost.split(',')[0].trim();
  const rawProto = headers['x-forwarded-proto'];
  const proto = Array.isArray(rawProto)
    ? rawProto[0]
    : rawProto
    ? rawProto.split(',')[0].trim()
    : host.startsWith('localhost') || host.startsWith('127.0.0.1')
    ? 'http'
    : 'https';
  return new URL(`${proto}://${host}`);
}
