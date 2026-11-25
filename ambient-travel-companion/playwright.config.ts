import { defineConfig } from '@playwright/test';
import fs from 'node:fs';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useSystemEdge = process.platform === 'win32' && fs.existsSync(edgePath);

export default defineConfig({
  testDir: './tests/e2e/playwright',
  timeout: 45_000,
  retries: 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3115',
    headless: true,
    launchOptions: useSystemEdge ? { executablePath: edgePath } : undefined,
  },
  webServer: {
    command: 'node apps/server/dist/index.js',
    url: 'http://127.0.0.1:3115/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 25_000,
    env: {
      PORT: '3115',
      HOST: '127.0.0.1',
      NODE_ENV: 'test',
      DATABASE_URL: './apps/server/data/atc.db',
      DASHBOARD_DIST_DIR: './apps/dashboard/dist',
    },
  },
});
