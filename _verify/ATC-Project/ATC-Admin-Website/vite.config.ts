import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

function normalizeBackendBase(url: string): string {
  let cleaned = url.trim();
  while (cleaned.endsWith('/')) cleaned = cleaned.slice(0, -1);
  if (cleaned.endsWith('/api')) cleaned = cleaned.slice(0, -4);
  return cleaned || 'http://localhost:3000';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawBase = normalizeBackendBase(env.VITE_API_BASE_URL || process.env.VITE_BACKEND_URL || 'http://localhost:3000');

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      host: true,
      port: 5174,
      strictPort: true,
      proxy: {
        '/api': {
          target: rawBase,
          changeOrigin: true,
        },
        '/sse': {
          target: rawBase,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: true,
      port: 5174,
      strictPort: true,
    },
  };
});
