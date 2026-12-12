import 'dotenv/config';
import { loadServerConfig } from './config.js';
import { createMcpApp } from './app.js';

const port = Number(process.env.MCP_PORT || 3001);
const config = loadServerConfig();
const issuerUrl = new URL(config.oauthIssuerUrl || `http://localhost:${port}`);

const { app, resourceServerUrl } = createMcpApp({
  issuerUrl,
  config,
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Sope MCP Server escuchando en ${issuerUrl.origin}`);
  console.log(`Endpoint MCP Streamable HTTP: ${resourceServerUrl.href}`);
  console.log(`Metadata OAuth 2.1: ${issuerUrl.origin}/.well-known/oauth-authorization-server`);
});
