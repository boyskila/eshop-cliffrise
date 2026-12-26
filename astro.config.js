import { defineConfig, envField, sessionDrivers } from 'astro/config'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import node from '@astrojs/node'
import { DEFAULT_LANG, SUPPORTED_LANGS } from './src/constants'
import solidJs from '@astrojs/solid-js'
import sitemap from '@astrojs/sitemap'
import { loadEnv } from 'vite'
import istanbul from 'vite-plugin-istanbul'
import { getCanonicalSiteUrl, normalizeSiteUrl } from './src/utils/siteUrls'

const modeFlagIndex = process.argv.indexOf('--mode')
const mode =
  modeFlagIndex >= 0 ? process.argv[modeFlagIndex + 1] : process.env.NODE_ENV
const isPlaywrightTest =
  mode === 'test' && process.env.PLAYWRIGHT_TEST === 'true'
const isCoverageBuild = isPlaywrightTest && process.env.VITE_COVERAGE === 'true'
const resolvedMode = isPlaywrightTest ? 'test' : (mode ?? 'production')
const isTestMode = resolvedMode === 'test'
const outputDirectory = isTestMode ? './dist-playwright' : './dist'
const env = loadEnv(resolvedMode, process.cwd(), '')
const getEnv = (name) => process.env[name] ?? env[name]
const configuredSiteUrl = getEnv('SITE_URL')

if (!configuredSiteUrl && !isTestMode) {
  throw new Error('SITE_URL is required outside test mode')
}

const runtimeSiteUrl = normalizeSiteUrl(
  configuredSiteUrl ?? 'http://localhost:4321',
)
const canonicalSiteUrl = getCanonicalSiteUrl()
const sessionTtlSeconds = 60 * 60 * 24 * 30
const sitemapLocales = Object.fromEntries(
  SUPPORTED_LANGS.map((lang) => [lang, lang]),
)

const shouldIncludeSitemapPage = (page) => {
  const { pathname } = new URL(page)

  return (
    pathname !== '/' &&
    !pathname.includes('/checkout/') &&
    !pathname.includes('/api/') &&
    !pathname.startsWith('/_actions/') &&
    !pathname.includes('[') &&
    !pathname.includes(']')
  )
}

export default defineConfig({
  site: canonicalSiteUrl.href,
  outDir: outputDirectory,
  trailingSlash: 'always',
  compressHTML: true,
  env: {
    schema: {
      STRIPE_PUBLIC_KEY: envField.string({
        context: 'client',
        access: 'public',
        min: 1,
      }),
      PUBLIC_TURNSTILE_SITE_KEY: envField.string({
        context: 'client',
        access: 'public',
        min: 1,
      }),
      PUBLIC_GOOGLE_ANALYTICS_ID: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
        min: 1,
      }),
      STRIPE_SECRET_KEY: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      STRIPE_WEBHOOK_SECRET: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      STRIPE_SHIPPING_RATE_FREE: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      STRIPE_SHIPPING_RATE_STANDARD: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      RESEND_API_KEY: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      RESEND_TEMPLATE_ID: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      OWNER_EMAIL: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      BCC_EMAIL: envField.string({
        context: 'server',
        access: 'secret',
        optional: true,
        min: 1,
      }),
      SPEEDY_USERNAME: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      SPEEDY_PASSWORD: envField.string({
        context: 'server',
        access: 'secret',
        min: 1,
      }),
      SITE_URL: envField.string({
        context: 'server',
        access: 'secret',
        url: true,
      }),
    },
    validateSecrets: true,
  },
  vite: {
    resolve: isPlaywrightTest
      ? {
          alias: {
            stripe: fileURLToPath(
              new URL('./e2e/providers/stripe.ts', import.meta.url),
            ),
            '@stripe/stripe-js': fileURLToPath(
              new URL('./e2e/providers/embedded.ts', import.meta.url),
            ),
          },
        }
      : {},
    plugins: [
      ...(isCoverageBuild
        ? [
            istanbul({
              include: ['src/**/*'],
              extension: ['.js', '.ts', '.tsx', '.astro'],
              forceBuildInstrument: true,
            }),
          ]
        : []),
      tailwindcss(),
    ],
    build: isCoverageBuild ? { sourcemap: true } : {},
    server: {
      host: true,
      allowedHosts: ['rise.cliffrise.com'],
    },
  },
  i18n: {
    defaultLocale: DEFAULT_LANG,
    locales: [...SUPPORTED_LANGS],
    routing: {
      prefixDefaultLocale: true,
    },
  },
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  session: {
    // WebKit won't return a Secure cookie to the HTTP loopback preview.
    ...(isPlaywrightTest && runtimeSiteUrl.origin === 'http://127.0.0.1:4321'
      ? { cookie: { secure: false } }
      : {}),
    driver: sessionDrivers.redis({
      url: getEnv('REDIS_URL') || 'redis://localhost:6379',
      base: 'cliffrise:sessions',
      ttl: sessionTtlSeconds,
      connectTimeout: 1000,
      maxRetriesPerRequest: 1,
    }),
    ttl: sessionTtlSeconds,
  },
  integrations: [
    ...(isPlaywrightTest
      ? [
          {
            name: 'playwright-payments',
            hooks: {
              'astro:config:setup': ({ injectRoute }) =>
                injectRoute({
                  pattern: '/api/test/payment',
                  entrypoint: './e2e/providers/payment.ts',
                }),
            },
          },
        ]
      : []),
    solidJs(),
    sitemap({
      filter: shouldIncludeSitemapPage,
      i18n: {
        defaultLocale: DEFAULT_LANG,
        locales: sitemapLocales,
      },
    }),
  ],
  security: {
    allowedDomains: [
      { protocol: 'http', hostname: 'localhost', port: '4321' },
      { protocol: 'http', hostname: '127.0.0.1', port: '4321' },
      {
        protocol: runtimeSiteUrl.protocol.replace(':', ''),
        hostname: runtimeSiteUrl.hostname,
        port: runtimeSiteUrl.port || undefined,
      },
      {
        protocol: 'https',
        hostname: 'cliffrise.com',
      },
      {
        protocol: 'https',
        hostname: 'www.cliffrise.com',
      },
    ],
  },
})
