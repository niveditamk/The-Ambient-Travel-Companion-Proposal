import { defineConfig } from '@playwright/test';
import fs from 'node:fs';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useSystemEdge = process.platform === 'win32' && fs.existsSync(edgePath);

export default defineConfig({
  testDir: './tests/e2e/playwright',
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    launchOptions: useSystemEdge ? { executablePath: edgePath } : undefined,
  },
  webServer: [
    {
      command: 'node apps/server/dist/index.js',
      url: 'http://127.0.0.1:3000/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 25_000,
      env: {
        PORT: '3000',
        HOST: '127.0.0.1',
        NODE_ENV: 'test',
        DATABASE_URL: './apps/server/data/atc.db',
        CORS_ORIGIN: 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174',
      },
    },
    {
      command: 'npm run dev --workspace=@atc/customer-portal -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173/',
      reuseExistingServer: !process.env.CI,
      timeout: 25_000,
      env: {
        VITE_BACKEND_URL: 'http://127.0.0.1:3000',
      },
    },
    {
      command: 'npm run dev --workspace=@atc/admin-portal -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5174/login',
      reuseExistingServer: !process.env.CI,
      timeout: 25_000,
      env: {
        VITE_BACKEND_URL: 'http://127.0.0.1:3000',
      },
    },
  ],
});
