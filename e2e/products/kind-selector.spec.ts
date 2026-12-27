import {
  test,
  expect,
  waitForActionResponse,
  waitForHydration,
} from '../fixtures'

const TSHIRT_URL = '/en/products/4/'
const BEANIE_URL = '/en/products/5/'
const OUT_OF_STOCK_WITH_KIND_URL = '/en/products/6/'

test.describe('Kind Selector', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(TSHIRT_URL)
  })

  test('no kind option is selected by default', async ({ page }) => {
    const kindOptions = page.locator('[data-kind-option]')
    await expect(kindOptions).toHaveText(['S', 'M', 'L', 'XL'])
    const count = await kindOptions.count()

    for (let i = 0; i < count; i++) {
      await expect(kindOptions.nth(i)).toHaveAttribute('aria-pressed', 'false')
    }
  })

  test('add to cart button is disabled by default for products with kind', async ({
    page,
  }) => {
    const addToCart = page.locator('[data-add-to-cart-button]')
    await expect(addToCart).toBeDisabled()
  })

  test('clicking a kind option selects it and deselects others', async ({
    page,
  }) => {
    const kindOptions = page.locator('[data-kind-option]')

    await kindOptions.first().click()
    await expect(kindOptions.first()).toHaveAttribute('aria-pressed', 'true')

    await kindOptions.last().click()
    await expect(kindOptions.last()).toHaveAttribute('aria-pressed', 'true')
    await expect(kindOptions.first()).toHaveAttribute('aria-pressed', 'false')
  })

  test('clicking a kind option enables add to cart button', async ({
    page,
  }) => {
    const kindOptions = page.locator('[data-kind-option]')
    const addToCart = page.locator('[data-add-to-cart-button]')

    await expect(addToCart).toBeDisabled()
    await kindOptions.first().click()
    await expect(addToCart).toBeEnabled()
  })

  test(
    'adds the selected variant and shows its notification',
    { tag: '@mobile-smoke' },
    async ({ page }) => {
      const kindOptions = page.locator('[data-kind-option]')
      const addToCart = page.locator('[data-add-to-cart-button]')
      await waitForHydration(addToCart)

      await kindOptions.nth(1).click()
      await Promise.all([
        waitForActionResponse(page, 'addToCart'),
        addToCart.click(),
      ])

      await expect(
        page.getByRole('button', { name: 'Shopping cart with 1 item' }),
      ).toBeVisible()
      await expect(
        page.getByRole('heading', { name: 'T‑Shirt with a Cause (M)' }),
      ).toBeVisible()
    },
  )

  for (const failure of [
    'action error',
    'network failure',
    'unavailable size',
  ]) {
    test(`retains size and quantity for retry when adding to cart fails (${failure})`, async ({
      page,
    }) => {
      const release = Promise.withResolvers<void>()
      await page.route(
        '**/_actions/addToCart/',
        async (route) => {
          await release.promise
          if (failure === 'network failure') return route.abort('failed')
          if (failure === 'unavailable size') {
            // Simulate a stale selection against the real catalog and action.
            const response = await route.fetch({
              postData: { ...route.request().postDataJSON(), kind: 'XXL' },
            })
            expect(response.ok()).toBe(true)
            expect(await response.text()).toContain('fields')
            return route.fulfill({ response })
          }
          await route.fulfill({
            status: 400,
            json: {
              type: 'AstroActionError',
              code: 'BAD_REQUEST',
              message: 'Unavailable',
            },
          })
        },
        { times: 1 },
      )

      const add = page.locator('[data-add-to-cart-button]')
      const increase = page.getByRole('button', { name: /increase quantity/i })
      const size = page.getByRole('button', { name: 'L', exact: true })
      const notification = page.getByRole('heading', {
        name: 'T‑Shirt with a Cause (L)',
      })
      await waitForHydration(add)
      await increase.scrollIntoViewIfNeeded()
      await waitForHydration(increase)
      await size.click()
      await increase.click()
      try {
        await Promise.all([
          page.waitForRequest('**/_actions/addToCart/'),
          add.click(),
        ])
        await expect(add).toBeDisabled()
      } finally {
        release.resolve()
      }

      await expect(add).toBeEnabled()
      await expect(size).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('output')).toHaveText('2')
      await expect(notification).toBeHidden()
      await expect(page.getByText('Added', { exact: true })).toBeHidden()
      await expect(
        page.getByRole('button', { name: 'Shopping cart with 0 items' }),
      ).toBeVisible()

      await Promise.all([waitForActionResponse(page, 'addToCart'), add.click()])
      await expect(notification).toBeVisible()
      await expect(page.locator('output')).toHaveText('1')
      await expect(
        page.getByRole('button', { name: 'Shopping cart with 2 items' }),
      ).toBeVisible()
    })
  }

  test('clicking a kind option keeps buttons disabled when product is out of stock', async ({
    page,
  }) => {
    await page.goto(OUT_OF_STOCK_WITH_KIND_URL)

    const kindOptions = page.locator('[data-kind-option]')
    const addToCart = page.locator('[data-add-to-cart-button]')

    await expect(addToCart).toBeDisabled()
    await expect(kindOptions.first()).toBeDisabled()
    await kindOptions.first().click({ force: true })

    await expect(addToCart).toBeDisabled()
  })

  test('kind options are disabled when product is out of stock', async ({
    page,
  }) => {
    await page.goto(OUT_OF_STOCK_WITH_KIND_URL)

    const kindOptions = page.locator('[data-kind-option]')
    const count = await kindOptions.count()

    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < count; i++) {
      await expect(kindOptions.nth(i)).toBeDisabled()
      await expect(kindOptions.nth(i)).toHaveAttribute('aria-pressed', 'false')
    }

    await kindOptions.first().click({ force: true })
    await expect(kindOptions.first()).toHaveAttribute('aria-pressed', 'false')
  })

  test('switching kind options updates the selection', async ({ page }) => {
    const kindOptions = page.locator('[data-kind-option]')

    await kindOptions.first().click()
    await expect(kindOptions.first()).toHaveAttribute('aria-pressed', 'true')

    await kindOptions.nth(2).click()
    await expect(kindOptions.nth(2)).toHaveAttribute('aria-pressed', 'true')
    await expect(kindOptions.first()).toHaveAttribute('aria-pressed', 'false')
  })

  test('selecting a kind with an image updates the product image', async ({
    page,
  }) => {
    await page.goto(BEANIE_URL)

    const black = page.getByRole('button', { name: /^black$/i })
    const productImage = page.locator('[data-product-image]')

    const expectedImage = await black.getAttribute('data-kind-image')
    expect(expectedImage).toMatch(/\S/)
    await expect(productImage).toHaveAttribute('src', /\S/)
    expect(await productImage.getAttribute('src')).not.toBe(expectedImage)
    await black.click()
    await expect(productImage).toHaveAttribute('src', expectedImage!)
  })

  test('each kind option can be selected individually', async ({ page }) => {
    const kindOptions = page.locator('[data-kind-option]')
    await expect(kindOptions).toHaveText(['S', 'M', 'L', 'XL'])
    const count = await kindOptions.count()

    for (let i = 0; i < count; i++) {
      await kindOptions.nth(i).click()
      await expect(kindOptions.nth(i)).toHaveAttribute('aria-pressed', 'true')

      for (let j = 0; j < count; j++) {
        if (j !== i) {
          await expect(kindOptions.nth(j)).toHaveAttribute(
            'aria-pressed',
            'false',
          )
        }
      }
    }
  })
})

test.describe('Kind Selector - Page navigation', () => {
  test('listeners work correctly after navigation', async ({ page }) => {
    await page.goto(TSHIRT_URL)

    const kindOptions = page.locator('[data-kind-option]')
    await kindOptions.nth(1).click()
    await expect(kindOptions.nth(1)).toHaveAttribute('aria-pressed', 'true')

    // Navigate away and back
    await page.goto('/bg/')
    await expect(page).toHaveURL('/bg/')
    await page.goto(TSHIRT_URL)

    const kindOptions2 = page.locator('[data-kind-option]')
    const addToCart = page.locator('[data-add-to-cart-button]')

    await waitForHydration(addToCart)
    await expect(kindOptions2).toHaveText(['S', 'M', 'L', 'XL'])
    const count = await kindOptions2.count()
    for (let i = 0; i < count; i++) {
      await expect(kindOptions2.nth(i)).toHaveAttribute('aria-pressed', 'false')
    }
    await expect(addToCart).toBeDisabled()

    await kindOptions2.first().click()
    await expect(kindOptions2.first()).toHaveAttribute('aria-pressed', 'true')
    await expect(addToCart).toBeEnabled()
  })
})
