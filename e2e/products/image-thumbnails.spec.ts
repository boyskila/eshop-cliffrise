import { test, expect, type Page } from '../fixtures'

const PRODUCT_URL = '/en/products/1/'

const getGallery = async (page: Page) => {
  const mainImage = page.locator('#product-main-image')
  const thumbnails = page.locator('button[data-product-thumbnail]')
  await expect(thumbnails).toHaveCount(2)
  const sources = await thumbnails.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('data-image-src') ?? ''),
  )
  expect(sources).toEqual([
    expect.stringMatching(/\S/),
    expect.stringMatching(/\S/),
  ])
  expect(sources[0]).not.toBe(sources[1])
  await expect(mainImage).toHaveAttribute('src', sources[0])
  return { mainImage, thumbnails, sources }
}

test.describe('Image Thumbnails', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PRODUCT_URL)
  })

  test('clicking a thumbnail updates the main product image', async ({
    page,
  }) => {
    const { mainImage, thumbnails, sources } = await getGallery(page)
    await thumbnails.nth(1).click()
    await expect(mainImage).toHaveAttribute('src', sources[1])
  })

  test('clicking the same thumbnail keeps the image unchanged', async ({
    page,
  }) => {
    const { mainImage, thumbnails, sources } = await getGallery(page)
    await thumbnails.last().click()
    await expect(mainImage).toHaveAttribute('src', sources[1])
    await thumbnails.last().click()
    await expect(mainImage).toHaveAttribute('src', sources[1])
  })

  test('each thumbnail click updates the main image to match', async ({
    page,
  }) => {
    const { mainImage, thumbnails, sources } = await getGallery(page)
    // Start on the second thumbnail so each click must change the image.
    for (const i of [1, 0]) {
      await thumbnails.nth(i).click()
      await expect(mainImage).toHaveAttribute('src', sources[i])
    }
  })
})

test.describe('Image Thumbnails - Page navigation', () => {
  test('listeners work correctly after navigating away and back', async ({
    page,
  }) => {
    await page.goto(PRODUCT_URL)

    const before = await getGallery(page)
    await before.thumbnails.last().click()
    await expect(before.mainImage).toHaveAttribute('src', before.sources[1])

    // Navigate away and back
    await page.goto('/bg/')
    await expect(page).toHaveURL('/bg/')
    await page.goto(PRODUCT_URL)

    const after = await getGallery(page)
    await after.thumbnails.last().click()
    await expect(after.mainImage).toHaveAttribute('src', after.sources[1])
  })
})

test.describe('Localized product images', () => {
  test('uses English images when available and falls back per image', async ({
    page,
  }) => {
    await page.goto('/en/products/1/')
    const { sources: englishImages } = await getGallery(page)

    await page.goto('/bg/products/1/')
    const { sources: bulgarianImages } = await getGallery(page)

    expect(englishImages[0]).not.toBe(bulgarianImages[0])
    expect(englishImages[1]).toBe(bulgarianImages[1])
  })
})
