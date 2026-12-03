import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 40_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: 'http://127.0.0.1:47321',
    channel: 'chrome',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:47321',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
