import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.e2e.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/env.ts'],
    // End-to-end files share one test database.
    fileParallelism: false,
    testTimeout: 15_000,
    // Starting the whole app is slow on a small computer.
    hookTimeout: 60_000,
  },
});
