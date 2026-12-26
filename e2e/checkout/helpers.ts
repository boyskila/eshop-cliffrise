import {
  expect,
  gotoAndWaitForCart,
  waitForActionResponse,
  waitForHydration,
  type Page,
} from '../fixtures'

export const PRODUCT_URL = '/en/products/1/'

const addProductFromProductPage = async (page: Page, quantity: 1 | 2) => {
  await gotoAndWaitForCart(page, PRODUCT_URL)
  const add = page.getByRole('button', { name: /add chunky chalk.*to cart/i })
  await waitForHydration(add)
  if (quantity === 2) {
    const increase = page.getByRole('button', { name: /increase quantity/i })
    await increase.scrollIntoViewIfNeeded()
    await waitForHydration(increase)
    await increase.click()
  }
  await Promise.all([waitForActionResponse(page, 'addToCart'), add.click()])

  return page.getByRole('button', {
    name:
      quantity === 1
        ? 'Shopping cart with 1 item'
        : 'Shopping cart with 2 items',
    exact: true,
  })
}

export const openCartAndProceedToShipping = async (
  page: Page,
  quantity: 1 | 2 = 1,
) => {
  const cartButton = await addProductFromProductPage(page, quantity)
  await expect(cartButton).toBeVisible()
  await cartButton.click()

  const cartDialog = page.getByRole('dialog', { name: /shopping cart/i })
  await expect(cartDialog).toBeVisible()

  const checkoutButton = cartDialog.getByRole('button', {
    name: /proceed to checkout/i,
  })
  await expect(checkoutButton).toBeVisible()
  await expect(checkoutButton).toBeEnabled()
  await checkoutButton.click()
  await expect(page).toHaveURL('/en/checkout/shipping/')
  await expect(
    page.locator('[data-office-search][data-hydrated="true"]'),
  ).toBeVisible()
}

export const continueToPayment = (page: Page) =>
  page.getByRole('button', { name: /continue to payment/i })

export const submitShipping = async (page: Page, free = false) => {
  await Promise.all([
    waitForActionResponse(page, 'saveShipping'),
    continueToPayment(page).click(),
  ])
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === '/en/checkout/' &&
      /^cs_test_[a-zA-Z0-9]+$/.test(url.searchParams.get('session_id') ?? ''),
    { timeout: 15000 },
  )
  await expect(
    page.getByText(free ? 'Free shipping' : 'Shipping:'),
  ).toBeVisible()
}

export const chooseBurgas = async (page: Page) => {
  const search = page.getByRole('combobox')
  await Promise.all([
    waitForActionResponse(page, 'searchOffices'),
    search.fill('Burgas'),
  ])
  await page.getByRole('option', { name: /Burgas/ }).click()
}
