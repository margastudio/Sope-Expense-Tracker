import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { loadServerConfig, resolveBaseUrlFromHeaders } from '../server/config.js';
import { createMcpApp } from '../server/app.js';

const appCache = new Map<string, Express>();

function getAppForRequest(req: IncomingMessage): Express {
  const config = loadServerConfig();
  const issuerUrl = resolveBaseUrlFromHeaders(req.headers, config.oauthIssuerUrl);
  const key = issuerUrl.origin;

  let app = appCache.get(key);
  if (!app) {
    app = createMcpApp({ issuerUrl, config }).app;
    appCache.set(key, app);
  }
  return app;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const app = getAppForRequest(req);
  return app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
}
