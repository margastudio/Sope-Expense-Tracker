import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { loadServerConfig } from './server/config.js';
import { createMcpApp } from './server/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliArg(names: string[]): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    for (const name of names) {
      if (arg === name && i + 1 < args.length) {
        return args[i + 1];
      }
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1);
      }
    }
  }
  return undefined;
}

function getAllowedHosts(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1', '.run.app']);
  const extraHosts = (process.env.NG_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  for (const h of extraHosts) {
    hosts.add(h);
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      hosts.add(new URL(appUrl).hostname);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return Array.from(hosts);
}

async function startServer() {
  const cliPort = parseCliArg(['--port', '-p']);
  const parsedCliPort = cliPort ? Number(cliPort) : NaN;
  const envPort = Number(process.env.PORT);
  const port =
    Number.isInteger(parsedCliPort) && parsedCliPort > 0
      ? parsedCliPort
      : Number.isInteger(envPort) && envPort > 0
      ? envPort
      : 3000;
  const host = parseCliArg(['--host']) || process.env.HOST || '0.0.0.0';

  const config = loadServerConfig();
  const issuerUrl = new URL(config.oauthIssuerUrl || `http://localhost:${port}`);

  const { app: apiApp } = createMcpApp({
    issuerUrl,
    config,
  });

  const serverApp = express();
  serverApp.set('trust proxy', 1);
  serverApp.disable('x-powered-by');
  serverApp.use(apiApp);

  let viteServer: Awaited<ReturnType<typeof createViteServer>> | null = null;
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: getAllowedHosts(),
        hmr: !disableHmr,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    serverApp.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    serverApp.use(express.static(distDir));
    serverApp.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = serverApp.listen(port, host, () => {
    console.log(`Sope server listening on http://${host}:${port}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteServer) {
        void viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Sope server:', err);
  process.exit(1);
});
