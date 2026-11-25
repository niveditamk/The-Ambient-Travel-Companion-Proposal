import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: false,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'tests/e2e/playwright/**',
      'apps/ml-service/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: './coverage',
      include: ['packages/*/src/**/*.ts', 'apps/server/src/**/*.ts', 'apps/dashboard/src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.d.ts',
        '**/dist/**',
        '**/__tests__/**',
        'packages/integrations/src/duffel-test-adapter.ts',
        'packages/notifications/src/notification-workflow.ts',
        'packages/agents/src/index.ts',
      ],
    },
  },
});
