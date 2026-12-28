import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
    setupFiles: ['../tests/setup/ensure-test-db.ts'],
    include: ['packages/*/tests/**/*.test.ts', 'server/tests/**/*.test.ts', '../tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '../tests/e2e/playwright/**', 'ml-service/**'],
  },
});
