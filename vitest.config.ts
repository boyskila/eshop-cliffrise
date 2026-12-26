import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import solid from 'vite-plugin-solid'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      'astro:actions': fileURLToPath(
        new URL('./tests/unit/mocks/astroActions.ts', import.meta.url),
      ),
    },
  },
  test: {
    clearMocks: true,
    restoreMocks: true,
    projects: [
      // Vitest tries projects in order when transforming untested files.
      // Use the Solid compiler for uncovered TSX as well as component tests.
      {
        extends: true,
        plugins: [solid()],
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/unit/**/*.test.tsx', 'tests/unit/**/*.dom.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          exclude: ['tests/unit/**/*.dom.test.ts'],
        },
      },
      {
        extends: true,
        // Transform uncovered TSX while keeping Node resolution for Stripe.
        plugins: [solid({ ssr: true })],
        resolve: {
          alias: {
            'astro:middleware': fileURLToPath(
              import.meta.resolve('astro/virtual-modules/middleware.js'),
            ),
            'astro:i18n': fileURLToPath(
              import.meta.resolve('astro/virtual-modules/i18n.js'),
            ),
            'astro:config/client': fileURLToPath(
              new URL(
                './tests/integration/astroClientConfig.ts',
                import.meta.url,
              ),
            ),
            // Use Astro's server entrypoint for both validation and ActionError.
            'astro:actions': fileURLToPath(
              import.meta
                .resolve('astro/actions/runtime/entrypoints/server.js'),
            ),
            'virtual:astro:actions/options': fileURLToPath(
              new URL(
                './tests/integration/astroActionOptions.ts',
                import.meta.url,
              ),
            ),
          },
        },
        test: {
          name: 'integration',
          environment: 'node',
          server: {
            deps: {
              inline: [
                /astro[\\/]dist[\\/]virtual-modules[\\/]i18n\.js$/,
                /astro[\\/]dist[\\/]actions[\\/]runtime[\\/]entrypoints[\\/]server\.js$/,
              ],
            },
          },
          include: ['tests/integration/**/*.test.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reportsDirectory: 'coverage/unit',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/types.ts',
        'src/data/mockProducts.ts',
        'src/services/email/FakeEmailService.ts',
        'src/pages/api/test/**',
      ],
    },
  },
})
