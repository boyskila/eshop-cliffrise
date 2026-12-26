import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  expect,
  mergeTests,
  test as base,
  type Locator,
  type Page,
} from '@playwright/test'
import { test as emailTest } from './email-fixtures'

declare global {
  interface Window {
    __coverage__?: Record<string, unknown>
  }
}

const isCoverageEnabled = process.env.VITE_COVERAGE === 'true'

const readPageCoverage = async (page: Page) => {
  while (!page.isClosed()) {
    await page.waitForLoadState('domcontentloaded')

    try {
      return await page.evaluate(() => window.__coverage__ ?? null)
    } catch (error) {
      if (!(error instanceof Error)) {
        throw error
      }

      if (!error.message.includes('Execution context was destroyed')) {
        throw error
      }
    }
  }

  return null
}

export { expect }
export type { APIRequestContext, Locator, Page } from '@playwright/test'

// Astro removes the ssr attribute once the island's event handlers are ready.
export const waitForHydration = async (control: Locator) => {
  const island = control.page().locator('astro-island:not([ssr])')
  await expect(island.filter({ has: control })).toHaveCount(1)
}

export const waitForActionResponse = async (page: Page, actionName: string) => {
  const response = await page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === `/_actions/${actionName}/`,
  )
  expect(response.ok(), actionName).toBe(true)
}

export const gotoAndWaitForCart = async (page: Page, url: string) => {
  await Promise.all([waitForActionResponse(page, 'getCart'), page.goto(url)])
  await waitForHydration(
    page.getByRole('button', { name: /^shopping cart with/i }),
  )
}

export const blockExternalRequests = (
  page: Page,
  baseURL: string | undefined,
) =>
  page.context().route(
    (url) => url.origin !== baseURL,
    (route) => route.abort('blockedbyclient'),
  )

export const test = base.extend({
  page: async ({ page, baseURL }, use, testInfo) => {
    // Page-level Turnstile and Analytics stubs take precedence.
    await blockExternalRequests(page, baseURL)
    if (isCoverageEnabled) {
      await page.addInitScript(() => {
        const storageKey = '__playwright_coverage__'
        const savedCoverage = window.sessionStorage.getItem(storageKey)

        if (savedCoverage) {
          Object.defineProperty(window, '__coverage__', {
            value: JSON.parse(savedCoverage),
            configurable: true,
            writable: true,
          })
        }

        window.addEventListener('pagehide', () => {
          if (window.__coverage__) {
            window.sessionStorage.setItem(
              storageKey,
              JSON.stringify(window.__coverage__),
            )
          }
        })
      })
    }

    await use(page)

    if (!isCoverageEnabled) {
      return
    }

    if (page.isClosed()) {
      return
    }

    const coverage = await readPageCoverage(page)

    if (!coverage) {
      return
    }

    const reportableCoverage = Object.fromEntries(
      Object.entries(coverage).filter(
        ([sourcePath]) => !sourcePath.includes('.astro?astro'),
      ),
    )

    if (Object.keys(reportableCoverage).length === 0) {
      return
    }

    const coverageDirectory = path.resolve('.nyc_output')
    await mkdir(coverageDirectory, { recursive: true })
    await writeFile(
      path.join(
        coverageDirectory,
        `${testInfo.testId}-${testInfo.repeatEachIndex}-${testInfo.retry}.json`,
      ),
      JSON.stringify(reportableCoverage),
    )
  },
})

export const contactTest = mergeTests(test, emailTest)
