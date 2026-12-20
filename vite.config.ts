import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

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

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      allowedHosts: getAllowedHosts(),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: !disableHmr,
      ws: disableHmr ? (false as const) : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: disableHmr ? null : {},
    },
  };
});
