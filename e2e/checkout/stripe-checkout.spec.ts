import { test, expect, gotoAndWaitForCart } from '../fixtures'

import {
  openCartAndProceedToShipping,
  chooseBurgas,
  submitShipping,
} from './helpers'

test.describe('Embedded checkout', () => {
  test.beforeEach(async ({ page }) => {
    await openCartAndProceedToShipping(page)
    await chooseBurgas(page)
    await expect(page.locator('#speedy-fee')).toContainText('€4.50')
    await submitShipping(page)
  })

  test('reload resumes the same session and mounts one set of payment controls', async ({
    page,
  }) => {
    const checkout = page.url()
    const pay = page.getByRole('button', { name: 'Pay test order' })
    await expect(pay).toBeVisible()
    await page.reload()
    await expect(page).toHaveURL(checkout)
    await expect(pay).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Cancel test payment' }),
    ).toBeVisible()
    await expect(page.getByText('Loading checkout...')).toBeHidden()
    await pay.click()
    await expect(page).toHaveURL('/en/checkout/success/')
    await expect(
      page.getByRole('heading', { name: 'Thank You!' }),
    ).toBeVisible()
  })

  test('a delayed payment shows processing until a refresh confirms settlement', async ({
    page,
  }) => {
    const id = new URL(page.url()).searchParams.get('session_id')
    const clientSecret = `${id}_secret`
    const pending = await page.request.post('/api/test/payment/', {
      data: { clientSecret, pending: true },
    })
    expect(pending.ok()).toBeTruthy()
    const { url } = await pending.json()
    await page.goto(url)
    const processing = page.getByRole('heading', {
      name: /Your payment is being processed/,
    })
    await expect(processing).toBeVisible()
    await expect(page.getByText(/buyer@example.com/)).toHaveCount(0)
    await page.reload()
    await expect(processing).toBeVisible()

    await page.goto('/en/checkout/success/')
    await expect(
      page.getByRole('heading', { name: /Something went wrong/ }),
    ).toBeVisible()
    await gotoAndWaitForCart(page, '/en/products/1/')
    await expect(
      page.getByRole('button', {
        name: 'Shopping cart with 1 item',
        exact: true,
      }),
    ).toBeVisible()

    await page.goto(url)
    await expect(processing).toBeVisible()
    const paid = await page.request.post('/api/test/payment/', {
      data: { clientSecret, paid: true },
    })
    expect(paid.ok()).toBeTruthy()
    await page.reload()
    await expect(page).toHaveURL('/en/checkout/success/')
    await expect(page.getByText(/buyer@example.com/)).toBeVisible()
    await gotoAndWaitForCart(page, '/en/products/1/')
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 0 items' }),
    ).toBeVisible()
  })

  test('a failed attempt keeps the order recoverable until a successful retry', async ({
    page,
  }) => {
    const checkout = page.url()
    await page.route(
      '**/api/test/payment/',
      (route) =>
        route.fulfill({ status: 500, json: { error: 'Stripe unavailable' } }),
      { times: 1 },
    )
    const pay = page.getByRole('button', { name: 'Pay test order' })
    await pay.click()
    await expect(page.locator('#payment-error')).toHaveText('Payment failed')
    await expect(page).toHaveURL(checkout)

    await page.goto('/en/checkout/success/')
    await expect(
      page.getByRole('heading', { name: /Something went wrong/ }),
    ).toBeVisible()
    await gotoAndWaitForCart(page, '/en/products/1/')
    await expect(
      page.getByRole('button', {
        name: 'Shopping cart with 1 item',
        exact: true,
      }),
    ).toBeVisible()

    await page.goto(checkout)
    await pay.click()
    await expect(page).toHaveURL('/en/checkout/success/')
    await expect(
      page.getByRole('heading', { name: 'Thank You!' }),
    ).toBeVisible()
    await gotoAndWaitForCart(page, '/en/products/1/')
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 0 items' }),
    ).toBeVisible()
  })
})
