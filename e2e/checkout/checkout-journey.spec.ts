import {
  test,
  expect,
  gotoAndWaitForCart,
  waitForActionResponse,
} from '../fixtures'
import {
  PRODUCT_URL,
  openCartAndProceedToShipping,
  chooseBurgas,
  submitShipping,
} from './helpers'

test.describe('Checkout journey', () => {
  test(
    'full journey from product to empty cart on refresh',
    { tag: '@mobile-smoke' },
    async ({ page }) => {
      await openCartAndProceedToShipping(page)
      await page.getByRole('button', { name: 'Accept', exact: true }).click()

      await chooseBurgas(page)
      await expect(page.locator('#speedy-fee')).toContainText(/€4\.50/, {
        timeout: 15000,
      })

      await submitShipping(page)

      await expect(
        page.getByRole('button', { name: 'Pay test order' }),
      ).toBeVisible()
      await page.getByRole('button', { name: 'Pay test order' }).click()

      await expect(page).toHaveURL('/en/checkout/success/')
      await expect(
        page.getByRole('heading', { name: 'Thank You!' }),
      ).toBeVisible()
      await expect(page.getByText(/buyer@example.com/)).toBeVisible()

      await page.reload()
      await expect(
        page.getByRole('heading', { name: 'Thank You!' }),
      ).toBeVisible()
      await expect(page.getByText(/buyer@example.com/)).toBeVisible()

      await gotoAndWaitForCart(page, PRODUCT_URL)
      await expect(
        page.getByRole('button', { name: 'Shopping cart with 0 items' }),
      ).toBeVisible()
    },
  )

  test('unavailable office search shows error but cart stays intact', async ({
    page,
  }) => {
    await openCartAndProceedToShipping(page)

    await Promise.all([
      waitForActionResponse(page, 'searchOffices'),
      page.getByRole('combobox').fill('Nowhere'),
    ])
    await expect(page.getByText('No offices found')).toBeVisible()

    await page.getByRole('button', { name: /continue to payment/i }).click()
    await expect(page.locator('#error-office')).toBeVisible()

    await chooseBurgas(page)
    await expect(page.locator('#speedy-fee')).toContainText(/€4\.50/, {
      timeout: 15000,
    })

    await submitShipping(page)
    await page.getByRole('button', { name: 'Pay test order' }).click()
    await expect(page).toHaveURL('/en/checkout/success/')
  })

  test('unsuccessful payment shows error, no false confirmation, cart recoverable', async ({
    page,
  }) => {
    await openCartAndProceedToShipping(page)

    await chooseBurgas(page)
    await expect(page.locator('#speedy-fee')).toContainText(/€4\.50/, {
      timeout: 15000,
    })

    await submitShipping(page)
    const checkoutUrl = page.url()

    await page.route(
      '**/api/test/payment/',
      (route) =>
        route.fulfill({ status: 500, json: { error: 'Stripe unavailable' } }),
      { times: 1 },
    )

    await page.getByRole('button', { name: 'Pay test order' }).click()
    await expect(page.locator('#payment-error')).toHaveText('Payment failed')

    await expect(page).not.toHaveURL('/en/checkout/success/')
    await expect(page.getByRole('heading', { name: 'Thank You!' })).toBeHidden()

    await gotoAndWaitForCart(page, PRODUCT_URL)
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 1 item' }),
    ).toBeVisible()

    await page.goto(checkoutUrl)
    await page.getByRole('button', { name: 'Pay test order' }).click()
    await expect(page).toHaveURL('/en/checkout/success/')
    await expect(
      page.getByRole('heading', { name: 'Thank You!' }),
    ).toBeVisible()

    await gotoAndWaitForCart(page, PRODUCT_URL)
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 0 items' }),
    ).toBeVisible()
  })
})
