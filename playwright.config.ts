import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  webServer: {
    command: 'E2E_TEST_MODE=1 pnpm run dev',
    url: 'http://localhost:3000',
    timeout: 120_000,
    reuseExistingServer: true
  },
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry'
  }
});
