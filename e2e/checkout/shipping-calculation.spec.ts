import {
  test,
  expect,
  gotoAndWaitForCart,
  waitForActionResponse,
  waitForHydration,
  type Page,
} from '../fixtures'

const BOURGAS_OFFICE_ID = 115
const BOURGAS_OFFICE_NAME = 'БУРГАС - ИВАН БОГОРОВ'

const PRODUCT_URL = '/en/products/1/'

const addProductFromProductPage = async (page: Page) => {
  await gotoAndWaitForCart(page, PRODUCT_URL)
  const add = page.getByRole('button', { name: /add chunky chalk.*to cart/i })
  await waitForHydration(add)
  await Promise.all([waitForActionResponse(page, 'addToCart'), add.click()])

  return page.getByRole('button', {
    name: 'Shopping cart with 1 item',
    exact: true,
  })
}

const openCartAndProceedToShipping = async (page: Page) => {
  const cartButton = await addProductFromProductPage(page)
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
}

const continueToPayment = (page: Page) =>
  page.getByRole('button', { name: /continue to payment/i })

const submitShipping = async (page: Page) => {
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
  await expect(page.getByText('Shipping:')).toBeVisible()
}

const selectOffice = (page: Page, officeId: number, officeName: string) =>
  page.evaluate(
    ({ officeId, officeName }) => {
      document.dispatchEvent(
        new CustomEvent('office-selected', {
          bubbles: true,
          detail: { id: officeId, name: officeName },
        }),
      )
    },
    { officeId, officeName },
  )

test.describe('Checkout - Shipping', () => {
  test('recovers from an empty office search and completes payment with the chosen office', async ({
    page,
  }) => {
    await openCartAndProceedToShipping(page)
    const search = page.getByRole('combobox')
    await expect(page.locator('[data-office-search][data-hydrated="true"]')).toBeVisible()
    await Promise.all([
      waitForActionResponse(page, 'searchOffices'),
      search.fill('Nowhere'),
    ])
    await expect(page.getByText('No offices found')).toBeVisible()
    await continueToPayment(page).click()
    await expect(page.locator('#error-office')).toBeVisible()
    await search.fill('Burgas')
    await expect(
      page.getByRole('option', { name: /Burgas.*Ivan Bogorov St/ }),
    ).toBeVisible()
    await search.press('ArrowDown')
    await search.press('Enter')
    await expect(page.locator('#speedy-office-name')).toHaveText('Burgas')
    await expect(page.locator('#speedy-fee')).toContainText('€4.50')
    await submitShipping(page)
    await expect(
      page.locator('#checkout-shipping-summary'),
    ).toContainText(/Shipping:\s*€4\.50/)
    await page.getByRole('button', { name: 'Pay test order' }).click()
    await expect(page).toHaveURL('/en/checkout/success/')
    const confirmation = page.getByRole('heading', { name: 'Thank You!' })
    await expect(confirmation).toBeVisible()
    await page.reload()
    await expect(confirmation).toBeVisible()
    await expect(page.getByText(/buyer@example.com/)).toBeVisible()
    await gotoAndWaitForCart(page, PRODUCT_URL)
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 0 items' }),
    ).toBeVisible()
  })

  test('a cancelled payment leaves the cart available and saves no confirmation', async ({
    page,
  }) => {
    await openCartAndProceedToShipping(page)
    const search = page.getByRole('combobox')
    await expect(page.locator('[data-office-search][data-hydrated="true"]')).toBeVisible()
    await Promise.all([
      waitForActionResponse(page, 'searchOffices'),
      search.fill('Burgas'),
    ])
    await page.getByRole('option', { name: /Burgas/ }).click()
    await submitShipping(page)
    const id = new URL(page.url()).searchParams.get('session_id')
    await page.getByRole('button', { name: 'Cancel test payment' }).click()
    await expect(page).toHaveURL('/en/checkout/success/?session_id=' + id)
    const error = page.getByRole('heading', { name: /Something went wrong/ })
    await expect(error).toBeVisible()
    await page.goto('/en/checkout/success/')
    await expect(error).toBeVisible()
    await gotoAndWaitForCart(page, PRODUCT_URL)
    await expect(
      page.getByRole('button', {
        name: 'Shopping cart with 1 item',
        exact: true,
      }),
    ).toBeVisible()
  })

  test('navigates from product page through cart to shipping form', async ({
    page,
  }) => {
    await openCartAndProceedToShipping(page)
    await expect(page.locator('#shipping-form')).toBeVisible()
  })

  test('back to shop returns to checkout origin page', async ({ page }) => {
    await openCartAndProceedToShipping(page)
    await page.getByRole('link', { name: /continue shopping/i }).click()

    await expect(page).toHaveURL(new RegExp(`${PRODUCT_URL}$`))
  })

  test('back to shop falls back to products page on direct shipping visit', async ({
    page,
  }) => {
    const addResponse = await page.request.post('/_actions/addToCart/', {
      data: { productId: '1', lang: 'en', quantity: 1 },
    })
    expect(addResponse.ok()).toBeTruthy()

    await page.goto('/en/checkout/shipping/')
    await expect(page.locator('#shipping-form')).toBeVisible()

    await page.getByRole('link', { name: /continue shopping/i }).click()

    await expect(page).toHaveURL(/\/en\/products\/$/)
  })

  test('shows Stripe shipping rate after Bourgas office is selected', async ({
    page,
  }) => {
    const addResponse = await page.request.post('/_actions/addToCart/', {
      data: { productId: '1', lang: 'en', quantity: 1 },
    })
    expect(addResponse.ok()).toBeTruthy()

    await page.goto('/en/checkout/shipping/')
    await expect(page.locator('#shipping-form')).toBeVisible()

    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)

    await expect(page.locator('#speedy-fee')).toContainText(/€\d+\.\d{2}/, {
      timeout: 15000,
    })
  })
})

test.describe('Checkout - Shipping form', () => {
  test.beforeEach(async ({ page }) => {
    const addResponse = await page.request.post('/_actions/addToCart/', {
      data: { productId: '1', lang: 'en', quantity: 1 },
    })
    expect(addResponse.ok()).toBe(true)
    await page.goto('/en/checkout/shipping/')
    await expect(page.locator('#shipping-form')).toBeVisible()
  })

  test('shows validation error when submitting without selecting an office', async ({
    page,
  }) => {
    await continueToPayment(page).click()

    await expect(page.locator('#error-office')).toBeVisible()
  })

  test('office selection hides search and shows selected panel', async ({
    page,
  }) => {
    await expect(page.locator('[data-office-search]')).toBeVisible()
    await expect(page.locator('#office-selected-state')).toBeHidden()

    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)

    await expect(page.locator('[data-office-search]')).toBeHidden()
    await expect(page.locator('#office-selected-state')).toBeVisible()
    await expect(page.locator('#speedy-office-name')).toHaveText(
      BOURGAS_OFFICE_NAME,
    )
  })

  test('persists selected office in the checkout session after continuing', async ({
    page,
  }) => {
    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)
    await submitShipping(page)

    await page.goto('/en/checkout/shipping/', {
      waitUntil: 'domcontentloaded',
    })

    await expect(page.locator('#office-selected-state')).toBeVisible()
    await expect(page.locator('#speedy-office-name')).toHaveText(
      BOURGAS_OFFICE_NAME,
    )
  })

  test('change office button resets selection and shows search again', async ({
    page,
  }) => {
    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)
    await expect(page.locator('#office-selected-state')).toBeVisible()

    await page.getByRole('button', { name: 'Change', exact: true }).click()

    await expect(page.locator('[data-office-search]')).toBeVisible()
    await expect(page.locator('#office-selected-state')).toBeHidden()
  })

  test('selecting an office clears the office validation error', async ({
    page,
  }) => {
    await continueToPayment(page).click()
    await expect(page.locator('#error-office')).toBeVisible()

    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)

    await expect(page.locator('#error-office')).toBeHidden()
  })

  test('redirects to /checkout/ after selecting an office and submitting', async ({
    page,
  }) => {
    await selectOffice(page, BOURGAS_OFFICE_ID, BOURGAS_OFFICE_NAME)

    await submitShipping(page)
  })
})
