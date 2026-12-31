import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.ts',
      'apps/*/test/**/*.test.ts',
      'tests/unit/**/*.test.ts',
      'evals/**/*.test.ts',
    ],
    testTimeout: 15_000,
    restoreMocks: true,
  },
});
