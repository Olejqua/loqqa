import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/vitest/unit/**/*.test.ts'],
    globals: true
  }
});
