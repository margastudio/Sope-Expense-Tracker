import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  createOAuthMetadata,
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthRouter,
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import {
  createSupabaseAdminClient,
  createSupabaseAuthClient,
  loadServerConfig,
  type ServerConfig,
} from './config.js';
import {
  createSupabaseUserAuthenticator,
  SopeOAuthProvider,
  SUPPORTED_SCOPES,
  SupabaseOAuthStorage,
  type OAuthStorage,
  type UserAuthenticator,
} from './oauthStore.js';
import {
  ALLOWED_TRANSACTION_TYPES,
  FinanceValidationError,
  SopeFinanceService,
  SupabaseFinanceRepository,
  type FinanceRepository,
  type TransactionType,
} from './financeService.js';
import { createSopeMcpServer } from './mcpServer.js';
import {
  GeminiServiceError,
  parseFinancialCommandWithGemini,
  type GeminiCommandRequest,
  type GeminiGenerator,
} from './geminiService.js';

export interface CreateMcpAppOptions {
  issuerUrl: URL;
  config?: ServerConfig;
  oauthStorage?: OAuthStorage;
  authenticator?: UserAuthenticator;
  financeRepo?: FinanceRepository;
  geminiGenerator?: GeminiGenerator;
}

function createUnconfiguredStorage(): OAuthStorage {
  const err = () =>
    new FinanceValidationError(
      'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.',
      503
    );
  return {
    async getClient() {
      throw err();
    },
    async saveClient() {
      throw err();
    },
    async saveAuthCode() {
      throw err();
    },
    async getAuthCode() {
      throw err();
    },
    async consumeAuthCode() {
      throw err();
    },
    async saveRefreshToken() {
      throw err();
    },
    async getRefreshToken() {
      throw err();
    },
    async revokeRefreshToken() {
      throw err();
    },
  };
}

function createUnconfiguredAuthenticator(): UserAuthenticator {
  const err = () =>
    new FinanceValidationError(
      'Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el servidor.',
      503
    );
  return {
    async signIn() {
      throw err();
    },
    async signUp() {
      throw err();
    },
    async verifySupabaseToken() {
      return null;
    },
  };
}

function createUnconfiguredFinanceRepo(): FinanceRepository {
  const err = () =>
    new FinanceValidationError(
      'Supabase no está configurado en el servidor (faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY).',
      503
    );
  return {
    async listAccounts() {
      throw err();
    },
    async findAccountById() {
      throw err();
    },
    async createDefaultAccount() {
      throw err();
    },
    async upsertUserAccount() {
      throw err();
    },
    async findDebtById() {
      throw err();
    },
    async findGoalById() {
      throw err();
    },
    async findProjectById() {
      throw err();
    },
    async listTransactions() {
      throw err();
    },
    async findTransactionByIdempotencyKey() {
      throw err();
    },
    async findRecentDuplicate() {
      throw err();
    },
    async insertTransaction() {
      throw err();
    },
  };
}

function buildOriginMatcher(issuerUrl: URL, extraOrigins: string[]) {
  const allowed = new Set<string>([
    issuerUrl.origin,
    'https://chatgpt.com',
    'https://chat.openai.com',
    ...extraOrigins,
  ]);
  const isLocalDev =
    issuerUrl.hostname === 'localhost' || issuerUrl.hostname === '127.0.0.1';

  return (origin: string | undefined): string | undefined => {
    if (!origin) return undefined;
    if (allowed.has(origin)) return origin;
    if (
      isLocalDev &&
      (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
    ) {
      return origin;
    }
    return undefined;
  };
}

export function createMcpApp(options: CreateMcpAppOptions): {
  app: Express;
  provider: SopeOAuthProvider;
  financeService: SopeFinanceService;
  resourceServerUrl: URL;
} {
  const config = options.config || loadServerConfig();
  const issuerUrl = new URL(options.issuerUrl.origin);
  const resourceServerUrl = new URL('/mcp', issuerUrl);
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(resourceServerUrl);

  const hasSupabaseAdmin = Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);
  const hasSupabaseAuth = Boolean(config.supabaseUrl && config.supabaseAnonKey);

  const storage: OAuthStorage =
    options.oauthStorage ||
    (hasSupabaseAdmin
      ? new SupabaseOAuthStorage(createSupabaseAdminClient(config), config.oauthJwtSecret)
      : createUnconfiguredStorage());

  const authenticator: UserAuthenticator =
    options.authenticator ||
    (hasSupabaseAuth
      ? createSupabaseUserAuthenticator(createSupabaseAuthClient(config))
      : createUnconfiguredAuthenticator());

  const financeRepo: FinanceRepository =
    options.financeRepo ||
    (hasSupabaseAdmin
      ? new SupabaseFinanceRepository(createSupabaseAdminClient(config))
      : createUnconfiguredFinanceRepo());

  const financeService = new SopeFinanceService({
    repo: financeRepo,
    defaultUsdToCny: config.defaultUsdToCny,
    defaultCnyToArs: config.defaultCnyToArs,
  });

  const provider = new SopeOAuthProvider({
    storage,
    authenticator,
    jwtSecret: config.oauthJwtSecret,
    issuerUrl,
    resourceServerUrl,
  });

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const matchOrigin = buildOriginMatcher(issuerUrl, config.allowedCorsOrigins);

  const corsMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const matched = matchOrigin(req.headers.origin);
    if (matched) {
      res.setHeader('Access-Control-Allow-Origin', matched);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Idempotency-Key, Mcp-Session-Id, Mcp-Protocol-Version'
      );
      res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, WWW-Authenticate');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };

  // Health check (sin secretos ni telemetría)
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, service: 'sope-mcp' });
  });

  // Configuración pública para inicializar Supabase Auth en el navegador (solo URL y clave pública anon)
  app.get('/api/public-config', (_req, res) => {
    res.status(200).json({
      ok: true,
      supabaseConfigured: hasSupabaseAuth,
      supabaseUrl: hasSupabaseAuth ? config.supabaseUrl : null,
      supabaseAnonKey: hasSupabaseAuth ? config.supabaseAnonKey : null,
    });
  });

  // OAuth 2.1 Discovery, Dynamic Client Registration (/register), /authorize, /token, /revoke
  app.use(
    mcpAuthRouter({
      provider,
      issuerUrl,
      resourceServerUrl,
      resourceName: 'Sope Expense Tracker MCP',
      scopesSupported: [...SUPPORTED_SCOPES],
    })
  );

  // Alias raíz RFC 9728 /.well-known/oauth-protected-resource además de /.well-known/oauth-protected-resource/mcp
  const oauthMeta = createOAuthMetadata({
    provider,
    issuerUrl,
    scopesSupported: [...SUPPORTED_SCOPES],
  });
  app.get('/.well-known/oauth-protected-resource', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).json({
      resource: resourceServerUrl.href,
      authorization_servers: [oauthMeta.issuer],
      scopes_supported: [...SUPPORTED_SCOPES],
      resource_name: 'Sope Expense Tracker MCP',
    });
  });

  const parseJsonIfNeeded = (limit: string) => {
    const parser = express.json({ limit });
    return (req: Request, res: Response, next: NextFunction) => {
      if (req.body !== undefined) {
        next();
        return;
      }
      parser(req, res, next);
    };
  };

  const parseFormIfNeeded = (() => {
    const parser = express.urlencoded({ extended: false });
    return (req: Request, res: Response, next: NextFunction) => {
      if (req.body !== undefined && typeof req.body === 'object') {
        next();
        return;
      }
      parser(req, res, next);
    };
  })();

  // Consent form submission for OAuth 2.1 login/signup
  app.post(
    '/oauth/consent',
    parseFormIfNeeded,
    async (req: Request, res: Response) => {
      try {
        await provider.handleConsentPost(req, res);
      } catch (err) {
        console.error('OAuth consent error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).send('Error interno procesando la autorización.');
      }
    }
  );

  const bearerAuth = requireBearerAuth({
    verifier: provider,
    expectedResource: resourceServerUrl,
    resourceMetadataUrl,
  });

  // MCP Streamable HTTP endpoint (stateless serverless-safe transport)
  app.all('/mcp', corsMiddleware, bearerAuth, parseJsonIfNeeded('1mb'), async (req, res) => {
    const server = createSopeMcpServer(financeService);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      void transport.close().catch(() => {});
      void server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(
        req,
        res,
        req.method === 'POST' && req.body !== undefined ? req.body : undefined
      );
    } catch (err) {
      console.error('MCP transport error:', err instanceof Error ? err.message : 'unknown');
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Error interno en el servidor MCP de Sope' },
          id: null,
        });
      }
    }
  });

  // Autenticación de usuario por token para API REST (/api/expenses y /api/sync/local):
  // acepta OAuth 2.1 Bearer JWT o JWT directo de Supabase Auth del usuario (sin claves estáticas compartidas).
  const requireUserApiAuth = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) {
      res.setHeader(
        'WWW-Authenticate',
        `Bearer resource_metadata="${resourceMetadataUrl}"`
      );
      res.status(401).json({ error: 'Unauthorized: Bearer token required' });
      return;
    }

    try {
      const oauthAuth = await provider.verifyAccessToken(token);
      req.auth = oauthAuth;
      next();
      return;
    } catch {
      // Fallback: verificar si es un access_token válido emitido por Supabase Auth
    }

    if (authenticator.verifySupabaseToken) {
      try {
        const identity = await authenticator.verifySupabaseToken(token);
        if (identity?.userId) {
          req.auth = {
            token,
            clientId: 'supabase-user-jwt',
            scopes: ['mcp:read', 'mcp:write'],
            extra: {
              userId: identity.userId,
              email: identity.email,
            },
          };
          next();
          return;
        }
      } catch {
        // Rechazado abajo con 401
      }
    }

    res.setHeader(
      'WWW-Authenticate',
      `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`
    );
    res.status(401).json({ error: 'Invalid or expired Bearer token' });
  };

  // Ruta REST /api/expenses normalizada y protegida por usuario (OAuth 2.1 o Supabase Auth JWT)
  app.all(
    '/api/expenses',
    corsMiddleware,
    requireUserApiAuth,
    parseJsonIfNeeded('256kb'),
    async (req, res) => {
      const userId = req.auth?.extra?.userId;
      const scopes = req.auth?.scopes || [];

      if (typeof userId !== 'string' || !userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      try {
        if (req.method === 'GET') {
          if (!scopes.includes('mcp:read')) {
            res.status(403).json({ error: 'Insufficient scope: mcp:read required' });
            return;
          }
          const query = req.query as Record<string, string | undefined>;
          const result = await financeService.listarMovimientos(userId, {
            limit: query.limit ? Number(query.limit) : 30,
            type: (query.type as TransactionType | 'todos' | undefined) || 'todos',
            currency: query.currency as 'CNY' | 'USD' | 'ARS' | undefined,
            date_from: query.date_from,
            date_to: query.date_to,
            category_group: query.category_group,
            account_id: query.account_id,
          });
          res.status(200).json({
            ok: true,
            count: result.count,
            total_cny: result.total_cny,
            transactions: result.movimientos,
          });
          return;
        }

        if (req.method === 'POST') {
          if (!scopes.includes('mcp:write')) {
            res.status(403).json({ error: 'Insufficient scope: mcp:write required' });
            return;
          }
          const body = (req.body || {}) as Record<string, unknown>;
          const rawType = typeof body.type === 'string' ? body.type.trim() : 'gasto';
          if (!ALLOWED_TRANSACTION_TYPES.includes(rawType as TransactionType)) {
            res.status(400).json({
              error:
                'Tipo de movimiento inválido. Permitidos: gasto, ingreso, transferencia, pago_deuda, aporte_objetivo',
            });
            return;
          }
          const kind = rawType as TransactionType;
          const result = await financeService.registrarMovimiento(userId, kind, {
            description: String(body.description || body.concepto || ''),
            amount: Number(body.amount ?? body.monto),
            currency: (body.currency || body.moneda || 'CNY') as 'CNY' | 'USD' | 'ARS',
            category_group: (body.category_group || body.categoryGroup || body.grupo) as
              | string
              | undefined,
            category_name: (
              body.category_name ||
              body.categoryName ||
              body.categoria ||
              body.category
            ) as string | undefined,
            account_id: (body.account_id || body.accountId) as string | undefined,
            target_account_id: (body.target_account_id || body.targetAccountId) as
              | string
              | undefined,
            related_goal_id: (body.related_goal_id || body.relatedGoalId) as string | undefined,
            related_debt_id: (body.related_debt_id || body.relatedDebtId) as string | undefined,
            related_project_id: (body.related_project_id || body.relatedProjectId) as
              | string
              | undefined,
            date: (body.date || body.fecha) as string | undefined,
            status: body.status as 'pagado' | 'pendiente' | undefined,
            notes: (body.notes || body.nota) as string | undefined,
            exchange_rate_to_cny:
              body.exchange_rate_to_cny !== undefined
                ? Number(body.exchange_rate_to_cny)
                : body.exchangeRateToCNY !== undefined
                ? Number(body.exchangeRateToCNY)
                : undefined,
            idempotency_key:
              (body.idempotency_key as string | undefined) ||
              (typeof req.headers['idempotency-key'] === 'string'
                ? req.headers['idempotency-key']
                : undefined),
            source: 'chatgpt_rest',
          });
          res.status(result.idempotent_replay || result.duplicate_prevented ? 200 : 201).json(
            result
          );
          return;
        }

        res.status(405).json({ error: 'Method not allowed' });
      } catch (err) {
        if (err instanceof FinanceValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        console.error('Expenses API error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).json({ error: 'Error interno procesando la operación' });
      }
    }
  );

  // Ruta idempotente para sincronizar datos locales (localStorage) hacia la cuenta del usuario autenticado
  app.all(
    '/api/sync/local',
    corsMiddleware,
    requireUserApiAuth,
    parseJsonIfNeeded('1mb'),
    async (req, res) => {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const userId = req.auth?.extra?.userId;
      const scopes = req.auth?.scopes || [];
      if (typeof userId !== 'string' || !userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!scopes.includes('mcp:write')) {
        res.status(403).json({ error: 'Insufficient scope: mcp:write required' });
        return;
      }

      try {
        const body = (req.body || {}) as {
          accounts?: Parameters<SopeFinanceService['syncLocalData']>[1]['accounts'];
          transactions?: Parameters<SopeFinanceService['syncLocalData']>[1]['transactions'];
        };
        const result = await financeService.syncLocalData(userId, body);
        res.status(200).json(result);
      } catch (err) {
        if (err instanceof FinanceValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        console.error('Local sync API error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).json({ error: 'Error interno sincronizando datos locales' });
      }
    }
  );

  // Asistente Gemini para interpretar lenguaje natural y anotar movimientos automáticamente
  app.all(
    '/api/gemini/command',
    corsMiddleware,
    parseJsonIfNeeded('512kb'),
    async (req, res) => {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const body = (req.body || {}) as GeminiCommandRequest & { requestId?: string };
      const authHeader = req.headers.authorization || '';
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      const token = bearerMatch?.[1]?.trim();

      let authenticatedUserId: string | null = null;
      if (token) {
        let verified = false;
        try {
          const oauthAuth = await provider.verifyAccessToken(token);
          if (typeof oauthAuth.extra?.userId === 'string' && oauthAuth.extra.userId) {
            if (!oauthAuth.scopes.includes('mcp:write')) {
              res.status(403).json({ error: 'Insufficient scope: mcp:write required' });
              return;
            }
            authenticatedUserId = oauthAuth.extra.userId;
            verified = true;
          }
        } catch {
          // Intentar con token de Supabase Auth
        }

        if (!verified && authenticator.verifySupabaseToken) {
          try {
            const identity = await authenticator.verifySupabaseToken(token);
            if (identity?.userId) {
              authenticatedUserId = identity.userId;
              verified = true;
            }
          } catch {
            // Rechazado abajo con 401
          }
        }

        if (!verified || !authenticatedUserId) {
          res.status(401).json({ error: 'Invalid or expired Bearer token' });
          return;
        }
      }

      try {
        let contextAccounts = body.accounts;
        if (authenticatedUserId && hasSupabaseAdmin) {
          const dbAccounts = await financeRepo.listAccounts(authenticatedUserId).catch(() => []);
          if (dbAccounts.length > 0) {
            contextAccounts = dbAccounts.map((a) => ({
              id: a.id,
              name: a.name,
              currency: a.currency,
              type: a.type,
            }));
          }
        }

        const parsed = await parseFinancialCommandWithGemini(
          {
            ...body,
            accounts: contextAccounts,
          },
          options.geminiGenerator
        );

        if (authenticatedUserId && parsed.movements.length > 0) {
          const createdTransactions = [];
          for (let i = 0; i < parsed.movements.length; i += 1) {
            const movement = parsed.movements[i];
            const reqId = typeof body.requestId === 'string' && body.requestId.trim()
              ? `gemini:${body.requestId.trim()}:${i}`
              : undefined;
            const saved = await financeService.registrarMovimiento(authenticatedUserId, movement.kind, {
              ...movement.input,
              idempotency_key: reqId,
              source: 'gemini_assistant',
            });
            createdTransactions.push(saved.transaction);
          }

          res.status(201).json({
            ok: true,
            mode: 'supabase',
            reply: parsed.reply,
            createdTransactions,
            parsedMovements: parsed.movements,
          });
          return;
        }

        res.status(200).json({
          ok: true,
          mode: authenticatedUserId ? 'supabase' : 'local',
          reply: parsed.reply,
          createdTransactions: [],
          parsedMovements: parsed.movements,
        });
      } catch (err) {
        if (err instanceof GeminiServiceError || err instanceof FinanceValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        console.error('Gemini command error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).json({ error: 'Error interno procesando el comando con Gemini' });
      }
    }
  );

  return { app, provider, financeService, resourceServerUrl };
}
