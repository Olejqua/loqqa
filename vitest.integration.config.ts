import { defineConfig } from 'vitest/config';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(rootDir, 'src')
    }
  },
  test: {
    environment: 'node',
    include: ['tests/vitest/integration/**/*.test.ts'],
    globals: true,
    testTimeout: 120000,
    passWithNoTests: true
  }
});
