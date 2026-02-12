import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/vitest/integration/**/*.test.ts'],
    globals: true,
    testTimeout: 120000,
    passWithNoTests: true
  }
});
