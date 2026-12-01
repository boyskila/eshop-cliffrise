import { readdirSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

const gallery2026ImageNames = readdirSync(
  new URL('../src/assets/images/gallery/2026/', import.meta.url),
)
  .filter((name) => /^CliffriseTetevenMeetup2026_\d+\.webp$/.test(name))
  .map((name) => name.slice(0, -'.webp'.length))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

const getPanel = (page: Page, year: '2025' | '2026') =>
  page.locator(`.overflow-x-hidden > [data-year-panel="${year}"]`)

test.describe('Events Section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/bg/')
  })

  test('displays title image and description text', async ({ page }) => {
    const title = page.locator('#events-section')
    await expect(title).toBeVisible()

    const description = title.locator('..').locator('..').locator('p')
    await expect(description).not.toBeEmpty()
  })

  test('2026 gallery is visible by default with images in order', async ({
    page,
  }) => {
    const panel2026 = getPanel(page, '2026')
    await expect(panel2026).toBeVisible()

    const images = panel2026.locator('img')
    await expect(images.first()).toBeVisible()
    await expect
      .poll(() =>
        images.evaluateAll((elements) =>
          elements.map(
            (image) =>
              image.getAttribute('src')?.split('/').pop()?.split('.')[0],
          ),
        ),
      )
      .toEqual(gallery2026ImageNames)
  })

  test('2025 panel is hidden by default', async ({ page }) => {
    const panel2025 = getPanel(page, '2025')
    await expect(panel2025).toBeHidden()
  })

  test('2026 gallery displays carousel navigation', async ({ page }) => {
    const panel2026 = getPanel(page, '2026')
    const firstDot = panel2026.getByRole('button', {
      name: 'Go to slide 1',
    })

    await expect(firstDot).toBeVisible()
  })
})

test.describe('Year Toggle', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/bg/')
  })

  test('2026 button is pressed by default, 2025 is not', async ({ page }) => {
    const btn2026 = page.locator('[data-year-toggle="2026"]')
    const btn2025 = page.locator('[data-year-toggle="2025"]')

    await expect(btn2026).toHaveAttribute('aria-pressed', 'true')
    await expect(btn2025).toHaveAttribute('aria-pressed', 'false')
  })

  test('clicking 2025 shows 2025 panel and hides 2026 panel', async ({
    page,
  }) => {
    const btn2025 = page.locator('[data-year-toggle="2025"]')
    const panel2026 = getPanel(page, '2026')
    const panel2025 = getPanel(page, '2025')

    await expect(panel2025).toBeHidden()
    await expect(panel2026).toBeVisible()

    await btn2025.click()

    await expect(panel2025).toBeVisible()
    await expect(panel2026).toBeHidden()
  })

  test('clicking 2025 updates aria-pressed on both buttons', async ({
    page,
  }) => {
    const btn2026 = page.locator('[data-year-toggle="2026"]')
    const btn2025 = page.locator('[data-year-toggle="2025"]')

    await expect(btn2025).toHaveAttribute('aria-pressed', 'false')
    await expect(btn2026).toHaveAttribute('aria-pressed', 'true')

    await btn2025.click()

    await expect(btn2025).toHaveAttribute('aria-pressed', 'true')
    await expect(btn2026).toHaveAttribute('aria-pressed', 'false')
  })

  test('switching back to 2026 restores original state', async ({ page }) => {
    const btn2026 = page.locator('[data-year-toggle="2026"]')
    const btn2025 = page.locator('[data-year-toggle="2025"]')
    const panel2026 = getPanel(page, '2026')
    const panel2025 = getPanel(page, '2025')

    await btn2025.click()
    await expect(panel2025).toBeVisible()

    await btn2026.click()

    await expect(panel2026).toBeVisible()
    await expect(panel2025).toBeHidden()
    await expect(btn2026).toHaveAttribute('aria-pressed', 'true')
    await expect(btn2025).toHaveAttribute('aria-pressed', 'false')
  })

  test('clicking the already active year does nothing', async ({ page }) => {
    const btn2026 = page.locator('[data-year-toggle="2026"]')
    const panel2026 = getPanel(page, '2026')
    const panel2025 = getPanel(page, '2025')

    await btn2026.click()

    await expect(panel2026).toBeVisible()
    await expect(panel2025).toBeHidden()
    await expect(btn2026).toHaveAttribute('aria-pressed', 'true')
  })
})
