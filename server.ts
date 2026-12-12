import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { loadServerConfig } from './server/config.js';
import { createMcpApp } from './server/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const port = Number(process.env.PORT || 3000);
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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    serverApp.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    serverApp.use(express.static(distDir));
    serverApp.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  serverApp.listen(port, '0.0.0.0', () => {
    console.log(`Sope server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sope server:', err);
  process.exit(1);
});
