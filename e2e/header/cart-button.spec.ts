import {
  test,
  expect,
  gotoAndWaitForCart,
  waitForActionResponse,
  waitForHydration,
  type Page,
} from '../fixtures'

const addProductToCart = async (
  page: Page,
  productId: string,
  quantity = 1,
) => {
  const ok = await page.evaluate(
    async ({ productId, quantity }) => {
      const response = await fetch('/_actions/addToCart/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, lang: 'en', quantity }),
      })

      return response.ok
    },
    { productId, quantity },
  )

  expect(ok).toBeTruthy()
  await gotoAndWaitForCart(page, '/en/')
}

const openCartPanel = async (page: Page) => {
  const cartBtn = page
    .locator('header')
    .getByRole('button', { name: /shopping cart/i })
  const cartDrawer = page.getByRole('dialog', { name: /shopping cart/i })

  await expect(cartBtn).toHaveAttribute('aria-expanded', 'false')
  await cartBtn.click()
  await expect(cartDrawer).toBeVisible()
  await expect(cartBtn).toHaveAttribute('aria-expanded', 'true')

  return { cartBtn, cartDrawer }
}

test.describe('Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await gotoAndWaitForCart(page, '/bg/')
  })
  test('cart button is visible and has expected accessibility attributes', async ({
    page,
  }) => {
    const cartBtn = page
      .locator('header')
      .getByRole('button', { name: /shopping cart with 0 items/i })
    await expect(cartBtn).toBeVisible()
    await expect(cartBtn).toHaveAttribute('aria-expanded', 'false')

    const cartDrawer = page.getByRole('dialog', {
      name: /shopping cart/i,
    })
    await expect(cartDrawer).toBeHidden()
  })

  test('clicking the cart button opens the cart panel and sets aria-expanded', async ({
    page,
  }) => {
    await openCartPanel(page)
  })

  test('empty cart products text links to the products page', async ({
    page,
  }) => {
    const { cartDrawer } = await openCartPanel(page)
    const productsLink = cartDrawer.getByRole('link')

    await expect(productsLink).toHaveAttribute('href', '/bg/products/')
    await productsLink.click()

    await expect(page).toHaveURL(/\/bg\/products\/$/)
    await expect(cartDrawer).toBeHidden()
  })

  test('cart panel can be closed via clicking on the backdrop and aria-expanded is reset', async ({
    page,
  }) => {
    const cartBtn = page
      .locator('header')
      .getByRole('button', { name: /shopping cart with 0 items/i })
    const cartDrawer = page.getByRole('dialog', { name: /shopping cart/i })
    const backdrop = page.locator('div[aria-label="Close shopping cart"]')

    await openCartPanel(page)
    await expect(backdrop).toBeVisible()

    await backdrop.click()
    await expect(cartDrawer).toBeHidden()
    await expect(cartBtn).toHaveAttribute('aria-expanded', 'false')
  })

  test('reopening the cart does not restore it again', async ({ page }) => {
    let getCartRequests = 0
    page.on('response', (response) => {
      if (new URL(response.url()).pathname === '/_actions/getCart/') {
        getCartRequests++
      }
    })

    await openCartPanel(page)
    await page.getByRole('button', { name: 'Close shopping cart' }).click()
    await openCartPanel(page)

    expect(getCartRequests).toBe(0)
  })
})

test.describe('Functionallity', () => {
  test.beforeEach(async ({ page }) => {
    await gotoAndWaitForCart(page, '/en/')
  })

  test('restores mixed cart lines while closed and shows their count and total', async ({
    page,
  }) => {
    await addProductToCart(page, '1', 2)
    await addProductToCart(page, '2')

    await expect(
      page.getByRole('button', { name: 'Shopping cart with 3 items' }),
    ).toBeVisible()
    await openCartPanel(page)

    const cartDrawer = page.getByRole('dialog', { name: /shopping cart/i })
    await expect(
      cartDrawer.getByRole('link', { name: 'Chunky Chalk', exact: true }),
    ).toHaveAttribute('href', '/en/products/1/')
    await expect(
      cartDrawer.getByRole('link', { name: 'Moist Chunky Chalk' }),
    ).toHaveAttribute('href', '/en/products/2/')
    await expect(cartDrawer.getByText('€12.99')).toBeVisible()
    await expect(cartDrawer.getByText('€13.99')).toBeVisible()
    await expect(
      cartDrawer.getByText('2', { exact: true }).first(),
    ).toBeVisible()
    await expect(cartDrawer.getByText('Total').locator('..')).toContainText(
      '€39.97',
    )
  })

  test('staggered notifications expire independently', async ({ page }) => {
    await page.goto('/en/products/1/')
    const firstAdd = page.locator('[data-add-to-cart-button]')
    await waitForHydration(firstAdd)
    await Promise.all([
      waitForActionResponse(page, 'addToCart'),
      firstAdd.click(),
    ])
    await expect(
      page.getByRole('heading', { name: 'Chunky Chalk', exact: true }),
    ).toBeVisible()

    await page.goto('/en/products/2/')
    const secondAdd = page.locator('[data-add-to-cart-button]')
    await waitForHydration(secondAdd)
    await Promise.all([
      waitForActionResponse(page, 'addToCart'),
      secondAdd.click(),
    ])

    await expect(
      page.getByRole('heading', { name: 'Moist Chunky Chalk', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Chunky Chalk', exact: true }),
    ).toBeHidden({ timeout: 5000 })
    await expect(
      page.getByRole('heading', { name: 'Moist Chunky Chalk', exact: true }),
    ).toBeVisible()
  })

  test('cart product link opens the product detail page', async ({ page }) => {
    const header = page.locator('header')

    await addProductToCart(page, '1')
    await header.getByLabel(/1 item/).click()

    const shoppingCartDialog = page.getByRole('dialog', {
      name: /shopping cart/i,
    })
    const productLink = shoppingCartDialog.getByRole('link', {
      name: 'Chunky Chalk',
    })

    await expect(productLink).toHaveAttribute('href', '/en/products/1/')
    await Promise.all([
      waitForActionResponse(page, 'getCart'),
      productLink.click(),
    ])

    await expect(page).toHaveURL(/\/en\/products\/1\/$/)
    await expect(
      page.getByRole('heading', { name: /Chunky Chalk/ }).first(),
    ).toBeVisible()
  })

  test('cart button updates cart count when items are added to cart', async ({
    page,
  }) => {
    const emptyCart = page.getByRole('button', {
      name: 'Shopping cart with 0 items',
    })
    await expect(emptyCart).toBeVisible()
    const badge = emptyCart.locator('span').filter({ hasText: /^[1-9]\d*$/ })
    await expect(badge).toHaveCount(0)

    await addProductToCart(page, '1')
    const cartAfterFirstAdd = page.getByLabel('Shopping cart with 1 item')
    await expect(cartAfterFirstAdd).toBeVisible()
    await expect(
      cartAfterFirstAdd.locator('span', { hasText: '1' }),
    ).toBeVisible()

    await addProductToCart(page, '2')
    const cartAfterSecondAdd = page.getByLabel('Shopping cart with 2 items')
    await expect(cartAfterSecondAdd).toBeVisible()
    await expect(
      cartAfterSecondAdd.locator('span', { hasText: '2' }),
    ).toBeVisible()

    await addProductToCart(page, '3')
    const cartAfterThirdAdd = page.getByLabel('Shopping cart with 3 items')
    await expect(cartAfterThirdAdd).toBeVisible()
    await expect(
      cartAfterThirdAdd.locator('span', { hasText: '3' }),
    ).toBeVisible()
  })

  test('cart button updates cart count when items are removed from the cart', async ({
    page,
  }) => {
    const header = page.locator('header')

    await addProductToCart(page, '1')
    await addProductToCart(page, '2')
    await addProductToCart(page, '3')
    const cartBtn = header.getByLabel(/3 items/i)

    await cartBtn.click()

    const removeButtons = page
      .getByRole('dialog', { name: /shopping cart/i })
      .getByRole('button', { name: /remove/i })

    await Promise.all([
      waitForActionResponse(page, 'removeFromCart'),
      removeButtons.nth(2).click(),
    ])
    await expect(header.getByLabel(/2 items/i)).toBeVisible()

    await Promise.all([
      waitForActionResponse(page, 'removeFromCart'),
      removeButtons.nth(1).click(),
    ])
    await expect(header.getByLabel(/1 item/i)).toBeVisible()

    await Promise.all([
      waitForActionResponse(page, 'removeFromCart'),
      removeButtons.nth(0).click(),
    ])
    const cartBtnAfterRemovals = header.getByLabel(/0 items/i)
    await expect(cartBtnAfterRemovals).toBeVisible()
    await expect(removeButtons).toHaveCount(0)

    const badge = cartBtnAfterRemovals
      .locator('span')
      .filter({ hasText: /^[1-9]\d*$/ })
    await expect(badge).toHaveCount(0)
  })

  test('cart button updates cart count when increased/decreased items from the cart(should not go below 1)', async ({
    page,
  }) => {
    const header = page.locator('header')

    await addProductToCart(page, '1')
    await header.getByLabel(/1 item/).click()
    const shoppingCartDialog = page.getByRole('dialog', {
      name: /shopping cart/i,
    })
    const increaseButton = shoppingCartDialog.getByRole('button', {
      name: /increase/i,
    })
    const decreaseButton = shoppingCartDialog.getByRole('button', {
      name: /decrease/i,
    })

    await Promise.all([
      waitForActionResponse(page, 'updateQuantity'),
      increaseButton.click(),
    ])
    await expect(header.getByLabel(/2 items/i)).toBeVisible()

    await Promise.all([
      waitForActionResponse(page, 'updateQuantity'),
      decreaseButton.click(),
    ])
    await expect(header.getByLabel(/1 item/i)).toBeVisible()

    await Promise.all([
      waitForActionResponse(page, 'updateQuantity'),
      decreaseButton.click(),
    ])
    await expect(header.getByLabel(/1 item/i)).toBeVisible()

    const badge = header.getByLabel(/1 item/i).locator('span', { hasText: '1' })
    await expect(badge).toHaveCount(1)
  })

  test('cart total updates when item quantity changes', async ({ page }) => {
    const header = page.locator('header')

    await addProductToCart(page, '1')
    await header.getByLabel(/1 item/).click()

    const shoppingCartDialog = page.getByRole('dialog', {
      name: /shopping cart/i,
    })
    const increaseButton = shoppingCartDialog.getByRole('button', {
      name: /increase/i,
    })
    const decreaseButton = shoppingCartDialog.getByRole('button', {
      name: /decrease/i,
    })

    const total = shoppingCartDialog
      .getByText('Total', { exact: true })
      .locator('..')
    await expect(total).toContainText('€12.99')

    await Promise.all([
      waitForActionResponse(page, 'updateQuantity'),
      increaseButton.click(),
    ])
    await expect(total).toContainText('€25.98')

    await Promise.all([
      waitForActionResponse(page, 'updateQuantity'),
      decreaseButton.click(),
    ])
    await expect(total).toContainText('€12.99')
  })

  test('cart quantity and total update only after the action response resolves', async ({
    page,
  }) => {
    await addProductToCart(page, '1', 2)
    const header = page.locator('header')
    await header.getByLabel(/2 items/).click()

    const cartDialog = page.getByRole('dialog', { name: /shopping cart/i })
    const increaseButton = cartDialog.getByRole('button', {
      name: /increase quantity/i,
    })
    const total = cartDialog.getByText('Total', { exact: true }).locator('..')
    const actionStarted = Promise.withResolvers<void>()
    const releaseAction = Promise.withResolvers<void>()

    await page.route('**/_actions/updateQuantity/**', async (route) => {
      const response = await route.fetch()
      actionStarted.resolve()
      await releaseAction.promise
      await route.fulfill({ response })
    })

    const actionResponse = waitForActionResponse(page, 'updateQuantity')
    try {
      await increaseButton.click()
      await actionStarted.promise
      await expect(header.getByLabel(/2 items/)).toBeVisible()
      await expect(cartDialog.getByText('2', { exact: true })).toBeVisible()
      await expect(total).toContainText('€25.98')
    } finally {
      releaseAction.resolve()
    }

    await actionResponse
    await expect(header.getByLabel(/3 items/)).toBeVisible()
    await expect(cartDialog.getByText('3', { exact: true })).toBeVisible()
    await expect(total).toContainText('€38.97')
  })
})
