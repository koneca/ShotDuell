import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:8792',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : {},
  },
  webServer: {
    command: 'node --experimental-strip-types apps/backend/src/server.ts',
    url: 'http://127.0.0.1:8792/api/v1/health',
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      DATA_DIR: process.env.E2E_DATA_DIR ?? resolve('e2e-data'),
      PORT: '8792',
      ADMIN_INITIAL_PASSWORD: 'Testpasswort-fuer-E2E',
      BAR_INITIAL_PIN: '123456',
      NODE_ENV: 'production',
    },
  },
});
