import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 2,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    // Keep host explicit and consistent with preview to avoid origin mismatches for actions.
    baseURL: `http://127.0.0.1:4321`,
    trace: 'on-first-retry',
    actionTimeout: 15000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      grep: /@mobile-smoke/,
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'mobile-webkit',
      grep: /@mobile-smoke/,
      use: { ...devices['iPhone 14'] },
    },
  ],
  webServer: {
    timeout: 180_000,
    env: {
      PLAYWRIGHT_TEST: 'true',
      PUBLIC_GOOGLE_ANALYTICS_ID: 'G-TEST',
      PUBLIC_TURNSTILE_SITE_KEY: 'playwright',
      SITE_URL: 'http://127.0.0.1:4321',
      STRIPE_SECRET_KEY: 'sk_test_local',
      STRIPE_PUBLIC_KEY: 'pk_test_local',
      STRIPE_WEBHOOK_SECRET: 'whsec_local',
      STRIPE_SHIPPING_RATE_STANDARD: 'shr_standard',
      STRIPE_SHIPPING_RATE_FREE: 'shr_free',
      SPEEDY_USERNAME: 'playwright',
      SPEEDY_PASSWORD: 'playwright',
      RESEND_API_KEY: 're_local',
      RESEND_TEMPLATE_ID: 'order-confirmation',
      OWNER_EMAIL: 'CliffRise <hello@cliffrise.com>',
      BCC_EMAIL: 'rise@cliffrise.com',
    },
    command:
      "node -e \"require('node:fs').rmSync('dist-playwright', { recursive: true, force: true })\" && node ./node_modules/astro/bin/astro.mjs build --mode test --force && node --import ./e2e/providers/speedy.ts ./node_modules/astro/bin/astro.mjs preview --mode test --host 127.0.0.1 --port 4321",
    url: `http://127.0.0.1:4321`,
    reuseExistingServer: process.env.VITE_COVERAGE !== 'true',
  },
})
