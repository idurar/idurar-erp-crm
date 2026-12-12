import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Proxy settings only apply to the dev server, which runs in "development" mode.
process.env = { ...process.env, ...loadEnv('development', process.cwd()) };

const proxy_url =
  process.env.VITE_DEV_REMOTE === 'remote'
    ? process.env.VITE_BACKEND_SERVER
    : 'http://localhost:8888/';

// Must stay an inline defineConfig({...}) default export so tooling such as Wrangler can read it.
export default defineConfig({
  base: '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: proxy_url,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
