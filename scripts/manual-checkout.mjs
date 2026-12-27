import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import config from '../playwright.config.ts'

// Use the same local-only Stripe, Speedy and email providers as the browser tests.
const env = {
  ...process.env,
  ...config.webServer.env,
  PUBLIC_GOOGLE_ANALYTICS_ID: '',
  MANUAL_CHECKOUT: 'true',
  VITE_COVERAGE: 'false',
}
const astro = './node_modules/astro/bin/astro.mjs'
const run = (...args) => {
  const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run(astro, 'build', '--mode', 'test', '--force')
copyFileSync('e2e/manual/checkout.html', 'dist-playwright/client/checkout.html')
console.log(`\nOpen ${env.SITE_URL}/checkout.html for manual checkout tests.\n`)
run(
  '--import',
  './e2e/providers/speedy.ts',
  astro,
  'preview',
  '--mode',
  'test',
  '--host',
  '127.0.0.1',
  '--port',
  '4321',
)
