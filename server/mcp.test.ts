import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { SignJWT } from 'jose';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createMcpApp } from './app.js';
import { InMemoryOAuthStorage, type UserAuthenticator } from './oauthStore.js';
import {
  InMemoryFinanceRepository,
  SupabaseFinanceRepository,
} from './financeService.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ServerConfig } from './config.js';
import {
  GeminiServiceError,
  parseFinancialCommandWithGemini,
  type GeminiGenerator,
} from './geminiService.js';

const USER_A = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'marga@sope.app',
  password: 'secret-password-a',
};

const USER_B = {
  userId: '22222222-2222-4222-8222-222222222222',
  email: 'otro@sope.app',
  password: 'secret-password-b',
};

function createTestAuthenticator(): UserAuthenticator {
  const users = new Map([
    [USER_A.email, USER_A],
    [USER_B.email, USER_B],
  ]);

  return {
    async signIn(email, password) {
      const user = users.get(email.toLowerCase());
      if (!user || user.password !== password) {
        throw new Error('Invalid login credentials');
      }
      return { userId: user.userId, email: user.email };
    },
    async signUp(email, password) {
      const id = crypto.randomUUID();
      const rec = { userId: id, email: email.toLowerCase(), password };
      users.set(rec.email, rec);
      return { userId: rec.userId, email: rec.email };
    },
    async verifySupabaseToken(jwt) {
      if (jwt === 'supa-jwt-a') return { userId: USER_A.userId, email: USER_A.email };
      if (jwt === 'supa-jwt-b') return { userId: USER_B.userId, email: USER_B.email };
      return null;
    },
  };
}

function generatePkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

async function startTestServer(geminiGenerator?: GeminiGenerator) {
  const jwtSecret = new Uint8Array(crypto.randomBytes(32));
  const oauthStorage = new InMemoryOAuthStorage();
  const financeRepo = new InMemoryFinanceRepository();
  financeRepo.accounts.push(
    {
      id: 'acc-a-alipay',
      user_id: USER_A.userId,
      name: 'Alipay Marga',
      type: 'digital_wallet',
      currency: 'CNY',
      balance: 10000,
      is_liquid: true,
    },
    {
      id: 'acc-a-savings',
      user_id: USER_A.userId,
      name: 'Ahorro Marga',
      type: 'savings',
      currency: 'CNY',
      balance: 20000,
      is_liquid: true,
    },
    {
      id: 'acc-b-bank',
      user_id: USER_B.userId,
      name: 'Banco Otro',
      type: 'bank',
      currency: 'CNY',
      balance: 5000,
      is_liquid: true,
    }
  );
  financeRepo.debts.push(
    { id: 'debt-a-1', user_id: USER_A.userId },
    { id: 'debt-b-1', user_id: USER_B.userId }
  );
  financeRepo.goals.push(
    { id: 'goal-a-1', user_id: USER_A.userId },
    { id: 'goal-b-1', user_id: USER_B.userId }
  );
  financeRepo.projects.push(
    { id: 'proj-a-1', user_id: USER_A.userId },
    { id: 'proj-b-1', user_id: USER_B.userId }
  );

  const config: ServerConfig = {
    supabaseUrl: 'https://example.supabase.co',
    supabaseAnonKey: 'anon-key',
    supabaseServiceRoleKey: 'service-key',
    oauthJwtSecret: jwtSecret,
    allowedCorsOrigins: [],
    defaultUsdToCny: 7.24,
    defaultCnyToArs: 145,
  };

  // Start temporary server on ephemeral port to get real origin first
  const temp = createMcpApp({
    issuerUrl: new URL('http://127.0.0.1:3099'),
    config,
    oauthStorage,
    authenticator: createTestAuthenticator(),
    financeRepo,
  });

  const server = temp.app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  await new Promise<void>((resolve) => server.close(() => resolve()));

  // Recreate with exact dynamic port origin
  const { app, resourceServerUrl } = createMcpApp({
    issuerUrl: new URL(origin),
    config,
    oauthStorage,
    authenticator: createTestAuthenticator(),
    financeRepo,
    geminiGenerator,
  });

  const liveServer = app.listen(port, '127.0.0.1');
  await new Promise<void>((resolve) => liveServer.once('listening', () => resolve()));

  return {
    origin,
    resourceUrl: resourceServerUrl.href,
    jwtSecret,
    financeRepo,
    close: () => new Promise<void>((resolve) => liveServer.close(() => resolve())),
  };
}

async function runOAuthFlowForUser(
  origin: string,
  resourceUrl: string,
  user: { email: string; password: string },
  scope = 'mcp:read mcp:write'
) {
  const redirectUri = 'https://chatgpt.com/connector_platform_oauth_redirect';
  const regRes = await fetch(`${origin}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'ChatGPT Test Connector',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
    }),
  });
  assert.equal(regRes.status, 201);
  const clientInfo = (await regRes.json()) as {
    client_id: string;
    client_secret?: string;
  };
  assert.ok(clientInfo.client_id);
  assert.ok(clientInfo.client_secret);

  const { verifier, challenge } = generatePkcePair();
  const state = 'state-xyz-123';
  const authUrl = new URL(`${origin}/authorize`);
  authUrl.searchParams.set('client_id', clientInfo.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('scope', scope);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('resource', resourceUrl);

  const authPageRes = await fetch(authUrl.href);
  assert.equal(authPageRes.status, 200);
  const setCookie = authPageRes.headers.get('set-cookie') || '';
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('sope_oauth_csrf='));

  const html = await authPageRes.text();
  const txMatch = html.match(/name="oauth_tx"\s+value="([^"]+)"/);
  assert.ok(txMatch?.[1], 'Expected hidden oauth_tx token in consent HTML');

  const form = new URLSearchParams({
    oauth_tx: txMatch[1],
    email: user.email,
    password: user.password,
    mode: 'signin',
    action: 'approve',
  });

  const consentRes = await fetch(`${origin}/oauth/consent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: cookiePair,
    },
    body: form.toString(),
    redirect: 'manual',
  });
  assert.equal(consentRes.status, 302);
  const location = consentRes.headers.get('location') || '';
  const redirected = new URL(location);
  assert.equal(redirected.origin + redirected.pathname, redirectUri);
  assert.equal(redirected.searchParams.get('state'), state);
  const code = redirected.searchParams.get('code');
  assert.ok(code);

  const tokenRes = await fetch(`${origin}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientInfo.client_id,
      client_secret: clientInfo.client_secret,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      resource: resourceUrl,
    }).toString(),
  });
  assert.equal(tokenRes.status, 200);
  const tokens = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
    token_type: string;
    scope: string;
  };
  assert.equal(tokens.token_type, 'Bearer');
  assert.ok(tokens.access_token);
  assert.ok(tokens.refresh_token);

  return { clientInfo, tokens, verifier, code, redirectUri };
}

test('OAuth 2.1 discovery, DCR, PKCE, single-use code, refresh rotation, and token validation', async () => {
  const srv = await startTestServer();
  try {
    // 1. Unauthenticated /mcp returns 401 with WWW-Authenticate resource_metadata
    const unauth = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    });
    assert.equal(unauth.status, 401);
    const wwwAuth = unauth.headers.get('www-authenticate') || '';
    assert.match(wwwAuth, /resource_metadata=/);

    // 2. Protected Resource Metadata & Authorization Server Metadata
    const prmRes = await fetch(`${srv.origin}/.well-known/oauth-protected-resource/mcp`);
    assert.equal(prmRes.status, 200);
    const prm = (await prmRes.json()) as { resource: string; authorization_servers: string[] };
    assert.equal(prm.resource, srv.resourceUrl);
    assert.equal(prm.authorization_servers[0], `${srv.origin}/`);

    const asRes = await fetch(`${srv.origin}/.well-known/oauth-authorization-server`);
    assert.equal(asRes.status, 200);
    const asMeta = (await asRes.json()) as {
      registration_endpoint: string;
      code_challenge_methods_supported: string[];
    };
    assert.equal(asMeta.registration_endpoint, `${srv.origin}/register`);
    assert.deepEqual(asMeta.code_challenge_methods_supported, ['S256']);

    // 3. Complete OAuth flow
    const { clientInfo, tokens, verifier, code, redirectUri } = await runOAuthFlowForUser(
      srv.origin,
      srv.resourceUrl,
      USER_A
    );

    // 4. Replaying consumed authorization code must fail
    const replayRes = await fetch(`${srv.origin}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientInfo.client_id,
        client_secret: clientInfo.client_secret!,
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
        resource: srv.resourceUrl,
      }).toString(),
    });
    assert.equal(replayRes.status, 400);

    // 5. Refresh token rotation
    const refreshRes = await fetch(`${srv.origin}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: clientInfo.client_id,
        client_secret: clientInfo.client_secret!,
        refresh_token: tokens.refresh_token,
        resource: srv.resourceUrl,
      }).toString(),
    });
    assert.equal(refreshRes.status, 200);
    const rotated = (await refreshRes.json()) as { access_token: string; refresh_token: string };
    assert.notEqual(rotated.refresh_token, tokens.refresh_token);

    // Old refresh token must be rejected after rotation
    const oldRefreshRes = await fetch(`${srv.origin}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: clientInfo.client_id,
        client_secret: clientInfo.client_secret!,
        refresh_token: tokens.refresh_token,
      }).toString(),
    });
    assert.equal(oldRefreshRes.status, 400);

    // 6. Reject wrong audience or expired JWT
    const wrongAudToken = await new SignJWT({ client_id: clientInfo.client_id, scope: 'mcp:read' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(`${srv.origin}/`)
      .setAudience('https://evil.example/mcp')
      .setSubject(USER_A.userId)
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(srv.jwtSecret);

    const wrongAudRes = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${wrongAudToken}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'initialize' }),
    });
    assert.equal(wrongAudRes.status, 401);
  } finally {
    await srv.close();
  }
});

test('MCP Client tools (listarMovimientos, registrarGasto, registrarIngreso), isolation, idempotency, and /api/expenses', async () => {
  const srv = await startTestServer();
  try {
    const authA = await runOAuthFlowForUser(srv.origin, srv.resourceUrl, USER_A, 'mcp:read mcp:write');
    const authB = await runOAuthFlowForUser(srv.origin, srv.resourceUrl, USER_B, 'mcp:read mcp:write');
    const authAReadOnly = await runOAuthFlowForUser(srv.origin, srv.resourceUrl, USER_A, 'mcp:read');

    const transportA = new StreamableHTTPClientTransport(new URL(srv.resourceUrl), {
      requestInit: {
        headers: { Authorization: `Bearer ${authA.tokens.access_token}` },
      },
    });
    const clientA = new Client({ name: 'test-client-a', version: '1.0.0' });
    await clientA.connect(transportA);

    const toolsList = await clientA.listTools();
    const names = toolsList.tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['listarMovimientos', 'registrarGasto', 'registrarIngreso']);

    // Registrar gasto with idempotency_key
    const gasto1 = await clientA.callTool({
      name: 'registrarGasto',
      arguments: {
        description: 'Café espresso Shanghai',
        amount: 32,
        currency: 'CNY',
        category_group: 'PERSONAL',
        category_name: 'Alimentación',
        account_id: 'acc-a-alipay',
        idempotency_key: 'idem-cafe-001',
      },
    });
    assert.equal(gasto1.isError, undefined);
    const gasto1Data = gasto1.structuredContent as {
      ok: boolean;
      idempotent_replay: boolean;
      transaction: { id: string; amount_cny: number; user_id?: string };
    };
    assert.equal(gasto1Data.ok, true);
    assert.equal(gasto1Data.idempotent_replay, false);
    assert.equal(gasto1Data.transaction.amount_cny, 32);
    assert.equal(gasto1Data.transaction.user_id, undefined);

    // Retry same idempotency_key => no double insert
    const gastoReplay = await clientA.callTool({
      name: 'registrarGasto',
      arguments: {
        description: 'Café espresso Shanghai',
        amount: 32,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        idempotency_key: 'idem-cafe-001',
      },
    });
    const replayData = gastoReplay.structuredContent as {
      idempotent_replay: boolean;
      transaction: { id: string };
    };
    assert.equal(replayData.idempotent_replay, true);
    assert.equal(replayData.transaction.id, gasto1Data.transaction.id);

    // Duplicate protection without idempotency_key within 120s
    await clientA.callTool({
      name: 'registrarGasto',
      arguments: {
        description: 'Didi Metro',
        amount: 18,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
      },
    });
    const dupRes = await clientA.callTool({
      name: 'registrarGasto',
      arguments: {
        description: 'Didi Metro',
        amount: 18,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
      },
    });
    const dupData = dupRes.structuredContent as { duplicate_prevented: boolean };
    assert.equal(dupData.duplicate_prevented, true);

    // Registrar ingreso in USD
    const ingreso1 = await clientA.callTool({
      name: 'registrarIngreso',
      arguments: {
        description: 'Diseño UX Marga Studio',
        amount: 500,
        currency: 'USD',
        category_group: 'TRABAJO',
        category_name: 'Diseño UX/UI',
      },
    });
    const ingresoData = ingreso1.structuredContent as {
      ok: boolean;
      transaction: { amount_cny: number; account_id: string };
    };
    assert.equal(ingresoData.ok, true);
    assert.equal(ingresoData.transaction.amount_cny, 3620);
    assert.equal(ingresoData.transaction.account_id, 'acc-a-alipay');

    // Trying to use User B's account from User A must fail
    const crossAcc = await clientA.callTool({
      name: 'registrarGasto',
      arguments: {
        description: 'Intento cruzado',
        amount: 10,
        currency: 'CNY',
        account_id: 'acc-b-bank',
      },
    });
    assert.equal(crossAcc.isError, true);

    // List User A's movements
    const listA = await clientA.callTool({
      name: 'listarMovimientos',
      arguments: { limit: 10 },
    });
    const listAData = listA.structuredContent as {
      count: number;
      movimientos: Array<{ description: string; user_id?: string }>;
    };
    assert.equal(listAData.count, 3);
    assert.equal(listAData.movimientos[0].user_id, undefined);
    await transportA.close();

    // User B sees 0 movements (strict isolation)
    const transportB = new StreamableHTTPClientTransport(new URL(srv.resourceUrl), {
      requestInit: {
        headers: { Authorization: `Bearer ${authB.tokens.access_token}` },
      },
    });
    const clientB = new Client({ name: 'test-client-b', version: '1.0.0' });
    await clientB.connect(transportB);
    const listB = await clientB.callTool({
      name: 'listarMovimientos',
      arguments: { limit: 10 },
    });
    const listBData = listB.structuredContent as { count: number };
    assert.equal(listBData.count, 0);
    await transportB.close();

    // Read-only scope cannot call registrarGasto
    const transportReadOnly = new StreamableHTTPClientTransport(new URL(srv.resourceUrl), {
      requestInit: {
        headers: { Authorization: `Bearer ${authAReadOnly.tokens.access_token}` },
      },
    });
    const clientReadOnly = new Client({ name: 'test-client-ro', version: '1.0.0' });
    await clientReadOnly.connect(transportReadOnly);
    const deniedWrite = await clientReadOnly.callTool({
      name: 'registrarGasto',
      arguments: { description: 'Sin permiso', amount: 15, currency: 'CNY' },
    });
    assert.equal(deniedWrite.isError, true);
    await transportReadOnly.close();

    // Legacy REST route /api/expenses enforces OAuth 2.1 (no static token) and returns normalized data
    const unauthRest = await fetch(`${srv.origin}/api/expenses`);
    assert.equal(unauthRest.status, 401);

    const restGet = await fetch(`${srv.origin}/api/expenses?limit=5`, {
      headers: { Authorization: `Bearer ${authA.tokens.access_token}` },
    });
    assert.equal(restGet.status, 200);
    const restJson = (await restGet.json()) as { ok: boolean; count: number };
    assert.equal(restJson.ok, true);
    assert.equal(restJson.count, 3);
  } finally {
    await srv.close();
  }
});

test('REST /api/expenses with Supabase JWT, all 5 transaction types, IDOR isolation, idempotency 409, and lossless /api/sync/local', async () => {
  const srv = await startTestServer();
  try {
    // 1. Static shared secrets or invalid tokens are rejected
    const staticTokenRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer static-shared-secret',
      },
      body: JSON.stringify({ description: 'Intento sin auth', amount: 10 }),
    });
    assert.equal(staticTokenRes.status, 401);

    const unauthSync = await fetch(`${srv.origin}/api/sync/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accounts: [], transactions: [] }),
    });
    assert.equal(unauthSync.status, 401);

    // 2. All 5 transaction types work via /api/expenses with Supabase user JWT (no MCP required)
    const transferRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
        'Idempotency-Key': 'rest-transfer-001',
      },
      body: JSON.stringify({
        type: 'transferencia',
        description: 'Paso a fondo de ahorro',
        amount: 400,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        target_account_id: 'acc-a-savings',
      }),
    });
    assert.equal(transferRes.status, 201);
    const transferData = (await transferRes.json()) as {
      ok: boolean;
      transaction: { type: string; target_account_id: string };
    };
    assert.equal(transferData.ok, true);
    assert.equal(transferData.transaction.type, 'transferencia');
    assert.equal(transferData.transaction.target_account_id, 'acc-a-savings');

    // Replay same Idempotency-Key returns 200 idempotent_replay: true
    const transferReplay = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
        'Idempotency-Key': 'rest-transfer-001',
      },
      body: JSON.stringify({
        type: 'transferencia',
        description: 'Paso a fondo de ahorro',
        amount: 400,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        target_account_id: 'acc-a-savings',
      }),
    });
    assert.equal(transferReplay.status, 200);
    const replayBody = (await transferReplay.json()) as { idempotent_replay: boolean };
    assert.equal(replayBody.idempotent_replay, true);

    // Reusing same Idempotency-Key with modified amount returns 409 Conflict
    const conflictRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
        'Idempotency-Key': 'rest-transfer-001',
      },
      body: JSON.stringify({
        type: 'transferencia',
        description: 'Paso a fondo de ahorro',
        amount: 999,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        target_account_id: 'acc-a-savings',
      }),
    });
    assert.equal(conflictRes.status, 409);

    // pago_deuda & aporte_objetivo & ingreso with owned entities
    const debtPayRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'pago_deuda',
        description: 'Cuota matrícula',
        amount: 800,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        related_debt_id: 'debt-a-1',
      }),
    });
    assert.equal(debtPayRes.status, 201);

    const goalRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'aporte_objetivo',
        description: 'Aporte viaje',
        amount: 300,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        related_goal_id: 'goal-a-1',
      }),
    });
    assert.equal(goalRes.status, 201);

    // 3. Cross-user IDOR attempts must fail with 403
    const crossTargetRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'transferencia',
        description: 'IDOR target',
        amount: 50,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        target_account_id: 'acc-b-bank',
      }),
    });
    assert.equal(crossTargetRes.status, 403);

    const crossDebtRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'pago_deuda',
        description: 'IDOR debt',
        amount: 50,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        related_debt_id: 'debt-b-1',
      }),
    });
    assert.equal(crossDebtRes.status, 403);

    const crossGoalRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'aporte_objetivo',
        description: 'IDOR goal',
        amount: 50,
        currency: 'CNY',
        account_id: 'acc-a-alipay',
        related_goal_id: 'goal-b-1',
      }),
    });
    assert.equal(crossGoalRes.status, 403);

    const crossProjRes = await fetch(`${srv.origin}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        type: 'ingreso',
        description: 'IDOR project',
        amount: 100,
        currency: 'USD',
        account_id: 'acc-a-alipay',
        related_project_id: 'proj-b-1',
      }),
    });
    assert.equal(crossProjRes.status, 403);

    // 4. Lossless deduplicated localStorage sync + zero collision across users
    const localPayload = {
      accounts: [
        { id: 'acc-alipay', name: 'Alipay Local', type: 'digital_wallet', currency: 'CNY', balance: 500, isLiquid: true },
        { id: 'acc-caja', name: 'Caja Ahorro', type: 'savings', currency: 'CNY', balance: 1500, isLiquid: true },
      ],
      transactions: [
        {
          id: 'tx-local-1',
          description: 'Supermercado local',
          amount: 45,
          currency: 'CNY',
          type: 'gasto',
          date: '2026-03-20',
          accountId: 'acc-alipay',
        },
        {
          id: 'tx-local-2',
          description: 'Paso ahorro local',
          amount: 200,
          currency: 'CNY',
          type: 'transferencia',
          date: '2026-03-20',
          accountId: 'acc-alipay',
          targetAccountId: 'acc-caja',
        },
      ],
    };

    const syncA1 = await fetch(`${srv.origin}/api/sync/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer supa-jwt-a' },
      body: JSON.stringify(localPayload),
    });
    assert.equal(syncA1.status, 200);
    const syncA1Json = (await syncA1.json()) as {
      accounts_synced: number;
      transactions_created: number;
      transactions_already_synced: number;
    };
    assert.equal(syncA1Json.accounts_synced, 2);
    assert.equal(syncA1Json.transactions_created, 2);
    assert.equal(syncA1Json.transactions_already_synced, 0);

    // Retry identical sync -> zero duplicates
    const syncA2 = await fetch(`${srv.origin}/api/sync/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer supa-jwt-a' },
      body: JSON.stringify(localPayload),
    });
    assert.equal(syncA2.status, 200);
    const syncA2Json = (await syncA2.json()) as {
      transactions_created: number;
      transactions_already_synced: number;
    };
    assert.equal(syncA2Json.transactions_created, 0);
    assert.equal(syncA2Json.transactions_already_synced, 2);

    // User B syncing identical local IDs ('acc-alipay', 'tx-local-1') gets isolated records
    const syncB = await fetch(`${srv.origin}/api/sync/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer supa-jwt-b' },
      body: JSON.stringify({
        accounts: [localPayload.accounts[0]],
        transactions: [localPayload.transactions[0]],
      }),
    });
    assert.equal(syncB.status, 200);
    const syncBJson = (await syncB.json()) as {
      transactions_created: number;
      transactions_already_synced: number;
    };
    assert.equal(syncBJson.transactions_created, 1);
    assert.equal(syncBJson.transactions_already_synced, 0);

    // Confirm strict per-user read isolation via /api/expenses
    const getB = await fetch(`${srv.origin}/api/expenses?limit=50`, {
      headers: { Authorization: 'Bearer supa-jwt-b' },
    });
    assert.equal(getB.status, 200);
    const getBJson = (await getB.json()) as { count: number; transactions: Array<{ description: string }> };
    assert.equal(getBJson.count, 1);
    assert.equal(getBJson.transactions[0].description, 'Supermercado local');

    const getA = await fetch(`${srv.origin}/api/expenses?limit=50`, {
      headers: { Authorization: 'Bearer supa-jwt-a' },
    });
    assert.equal(getA.status, 200);
    const getAJson = (await getA.json()) as { count: number };
    assert.equal(getAJson.count, 5); // transfer + debt + goal + 2 local synced
  } finally {
    await srv.close();
  }
});

test('SupabaseFinanceRepository enforces explicit user_id filter on every service_role query', async () => {
  type RecordedOp = {
    table: string;
    op: 'select' | 'update' | 'insert';
    eqFilters: Array<[string, unknown]>;
    payload?: Record<string, unknown>;
  };

  const recorded: RecordedOp[] = [];
  let nextSingleData: unknown = null;
  let nextArrayData: unknown[] = [];

  const mockAdminClient = {
    from(table: string) {
      const entry: RecordedOp = { table, op: 'select', eqFilters: [] };
      recorded.push(entry);

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          entry.op = 'insert';
          entry.payload = payload;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          entry.op = 'update';
          entry.payload = payload;
          return builder;
        },
        eq(col: string, val: unknown) {
          entry.eqFilters.push([col, val]);
          return builder;
        },
        gte() {
          return builder;
        },
        lte() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        async maybeSingle() {
          return { data: nextSingleData, error: null };
        },
        async single() {
          if (entry.op === 'insert') {
            return { data: entry.payload, error: null };
          }
          return { data: nextSingleData, error: null };
        },
        then(resolve: (val: { data: unknown[]; error: null }) => void) {
          return Promise.resolve({ data: nextArrayData, error: null }).then(resolve);
        },
      };

      return builder;
    },
  } as unknown as SupabaseClient;

  const repo = new SupabaseFinanceRepository(mockAdminClient);

  // Reject empty userId at repository level
  await assert.rejects(() => repo.listAccounts(''), { statusCode: 401 });
  await assert.rejects(() => repo.findAccountById('', 'acc-1'), { statusCode: 401 });
  await assert.rejects(() => repo.findDebtById('', 'debt-1'), { statusCode: 401 });
  await assert.rejects(() => repo.listTransactions('', { limit: 10 }), { statusCode: 401 });

  nextArrayData = [];
  await repo.listAccounts(USER_A.userId);
  await repo.findAccountById(USER_A.userId, 'acc-a-alipay');
  nextSingleData = { id: 'debt-a-1', user_id: USER_A.userId };
  await repo.findDebtById(USER_A.userId, 'debt-a-1');
  await repo.findGoalById(USER_A.userId, 'goal-a-1');
  await repo.findProjectById(USER_A.userId, 'proj-a-1');
  await repo.listTransactions(USER_A.userId, { limit: 10 });
  await repo.findTransactionByIdempotencyKey(USER_A.userId, 'idem-1');
  await repo.findRecentDuplicate(USER_A.userId, {
    type: 'gasto',
    amount: 10,
    currency: 'CNY',
    description: 'Café',
    date: '2026-03-20',
    account_id: 'acc-a-alipay',
    sinceIso: '2026-03-20T00:00:00.000Z',
  });

  // Update existing owned account -> uses update + eq('user_id', USER_A.userId)
  nextSingleData = {
    id: 'acc-a-alipay',
    user_id: USER_A.userId,
    name: 'Alipay',
    type: 'digital_wallet',
    currency: 'CNY',
    balance: 100,
    is_liquid: true,
  };
  await repo.upsertUserAccount(nextSingleData as Parameters<typeof repo.upsertUserAccount>[0]);

  // Insert new account & new transaction -> payload explicitly binds user_id = USER_A.userId
  nextSingleData = null;
  await repo.upsertUserAccount({
    id: 'acc-a-new',
    user_id: USER_A.userId,
    name: 'Nueva cuenta',
    type: 'bank',
    currency: 'CNY',
    balance: 0,
    is_liquid: true,
  });
  await repo.insertTransaction({
    user_id: USER_A.userId,
    description: 'Café audit',
    amount: 25,
    currency: 'CNY',
    category_group: 'PERSONAL',
    category_name: 'Alimentación',
    date: '2026-03-20',
    account_id: 'acc-a-alipay',
    type: 'gasto',
    status: 'pagado',
    exchange_rate_to_cny: 1,
    amount_cny: 25,
  });

  assert.equal(recorded.length >= 12, true);
  assert.ok(recorded.some((op) => op.op === 'insert' && op.table === 'accounts'));
  assert.ok(recorded.some((op) => op.op === 'insert' && op.table === 'transactions'));
  for (const op of recorded) {
    if (op.op === 'insert') {
      assert.equal(op.payload?.user_id, USER_A.userId);
    } else {
      assert.ok(
        op.eqFilters.some(([col, val]) => col === 'user_id' && val === USER_A.userId),
        `Expected explicit user_id filter on ${op.table} (${op.op})`
      );
    }
  }
});

test('parseFinancialCommandWithGemini extracts structured expense movements and propagates errors', async () => {
  const mockGenerator: GeminiGenerator = {
    async generate() {
      return {
        functionCalls: [
          {
            name: 'registrarMovimiento',
            args: {
              type: 'gasto',
              description: 'Compra en supermercado',
              amount: 500,
              currency: 'CNY',
              category_group: 'PERSONAL',
              category_name: 'Alimentación',
              account_id: 'acc-alipay',
              date: '2026-12-12',
              status: 'pagado',
            },
          },
        ],
      };
    },
  };

  const parsed = await parseFinancialCommandWithGemini(
    {
      message: 'gaste 500 en supermercado',
      todayDate: '2026-12-12',
      accounts: [{ id: 'acc-alipay', name: 'Alipay', currency: 'CNY' }],
    },
    mockGenerator
  );

  assert.equal(parsed.movements.length, 1);
  assert.equal(parsed.movements[0].kind, 'gasto');
  assert.equal(parsed.movements[0].input.amount, 500);
  assert.equal(parsed.movements[0].input.currency, 'CNY');
  assert.equal(parsed.movements[0].input.description, 'Compra en supermercado');
  assert.equal(parsed.movements[0].input.category_group, 'PERSONAL');
  assert.equal(parsed.movements[0].input.category_name, 'Alimentación');
  assert.equal(parsed.movements[0].input.account_id, 'acc-alipay');

  await assert.rejects(
    () =>
      parseFinancialCommandWithGemini(
        { message: '   ' },
        mockGenerator
      ),
    (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 400
  );

  const failingGenerator: GeminiGenerator = {
    async generate() {
      throw Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 });
    },
  };
  await assert.rejects(
    () =>
      parseFinancialCommandWithGemini(
        { message: 'gaste 100 en cafe' },
        failingGenerator
      ),
    (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 429
  );
});

test('GET /api/public-config and POST /api/gemini/command support both local and Supabase user-scoped persistence', async () => {
  const mockGenerator: GeminiGenerator = {
    async generate() {
      return {
        functionCalls: [
          {
            name: 'registrarMovimiento',
            args: {
              type: 'gasto',
              description: 'Supermercado',
              amount: 500,
              currency: 'CNY',
              category_group: 'PERSONAL',
              category_name: 'Alimentación',
              date: '2026-12-12',
            },
          },
        ],
      };
    },
  };

  const srv = await startTestServer(mockGenerator);
  try {
    // 1. /api/public-config exposes only public fields, never server secrets
    const cfgRes = await fetch(`${srv.origin}/api/public-config`);
    assert.equal(cfgRes.status, 200);
    const cfgJson = (await cfgRes.json()) as Record<string, unknown>;
    assert.equal(cfgJson.supabaseConfigured, true);
    assert.equal(cfgJson.supabaseUrl, 'https://example.supabase.co');
    assert.equal(cfgJson.supabaseAnonKey, 'anon-key');
    assert.equal('supabaseServiceRoleKey' in cfgJson, false);
    assert.equal('oauthJwtSecret' in cfgJson, false);

    // 2. Local mode (without Authorization) returns parsedMovements without touching repo
    const localRes = await fetch(`${srv.origin}/api/gemini/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'gaste 500 en supermercado',
        todayDate: '2026-12-12',
        accounts: [{ id: 'acc-local', name: 'Alipay Local', currency: 'CNY' }],
      }),
    });
    assert.equal(localRes.status, 200);
    const localJson = (await localRes.json()) as {
      ok: boolean;
      mode: string;
      parsedMovements: Array<{ kind: string; input: { amount: number } }>;
    };
    assert.equal(localJson.ok, true);
    assert.equal(localJson.mode, 'local');
    assert.equal(localJson.parsedMovements.length, 1);
    assert.equal(localJson.parsedMovements[0].input.amount, 500);
    assert.equal(srv.financeRepo.transactions.length, 0);

    // 3. Invalid Bearer token rejected with 401
    const badAuthRes = await fetch(`${srv.origin}/api/gemini/command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid-token',
      },
      body: JSON.stringify({ message: 'gaste 500 en supermercado' }),
    });
    assert.equal(badAuthRes.status, 401);

    // 4. Valid Supabase user JWT persists directly to user's repository with idempotency
    const authRes = await fetch(`${srv.origin}/api/gemini/command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer supa-jwt-a',
      },
      body: JSON.stringify({
        message: 'gaste 500 en supermercado',
        todayDate: '2026-12-12',
        requestId: 'gem-req-001',
      }),
    });
    assert.equal(authRes.status, 201);
    const authJson = (await authRes.json()) as {
      ok: boolean;
      mode: string;
      createdTransactions: Array<{ id: string; amount: number; source: string; account_id: string }>;
    };
    assert.equal(authJson.ok, true);
    assert.equal(authJson.mode, 'supabase');
    assert.equal(authJson.createdTransactions.length, 1);
    assert.equal(authJson.createdTransactions[0].amount, 500);
    assert.equal(authJson.createdTransactions[0].source, 'gemini_assistant');
    assert.equal(authJson.createdTransactions[0].account_id, 'acc-a-alipay');
    assert.equal(srv.financeRepo.transactions.length, 1);
    assert.equal(srv.financeRepo.transactions[0].user_id, USER_A.userId);
  } finally {
    await srv.close();
  }
});
