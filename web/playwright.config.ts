import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 45000,
  use: {
    baseURL: process.env.E2E_URL ?? 'http://127.0.0.1:3001',
    channel: process.env.E2E_CHROME === '1' ? 'chrome' : undefined,
  },
});
