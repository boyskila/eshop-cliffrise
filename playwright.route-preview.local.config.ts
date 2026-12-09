import config from './playwright.config'

export default {
  ...config,
  webServer: {
    command:
      'node --env-file-if-exists=.env --env-file-if-exists=.env.test ./node_modules/astro/bin/astro.mjs preview --mode test --host 127.0.0.1 --port 4321',
    url: 'http://127.0.0.1:4321',
    timeout: 90000,
    env: { PLAYWRIGHT_TEST: 'true' },
  },
}
