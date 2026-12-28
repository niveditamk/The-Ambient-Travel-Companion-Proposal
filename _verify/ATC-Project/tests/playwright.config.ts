import { defineConfig } from '@playwright/test';
import fs from 'node:fs';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useSystemEdge = process.platform === 'win32' && fs.existsSync(edgePath);

export default defineConfig({
  testDir: './e2e/playwright',
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    launchOptions: useSystemEdge ? { executablePath: edgePath } : undefined,
  },
  webServer: [
    {
      command: 'node node_modules/tsx/dist/cli.mjs server/src/index.ts',
      cwd: '../ATC-Backend',
      url: 'http://127.0.0.1:3000/api/health',
      reuseExistingServer: true,
      timeout: 30_000,
      env: {
        PORT: '3000',
        HOST: '127.0.0.1',
        NODE_ENV: 'test',
        DATABASE_URL: './database/atc-test.db',
        CORS_ORIGIN: 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174',
      },
    },
    {
      command: 'npm run dev',
      cwd: '../ATC-Customer-Website',
      url: 'http://localhost:5173/',
      reuseExistingServer: true,
      timeout: 25_000,
    },
    {
      command: 'npm run dev',
      cwd: '../ATC-Admin-Website',
      url: 'http://localhost:5174/login',
      reuseExistingServer: true,
      timeout: 25_000,
    },
  ],
});
