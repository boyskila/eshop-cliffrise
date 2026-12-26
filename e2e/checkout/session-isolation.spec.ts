import {
  blockExternalRequests,
  expect,
  gotoAndWaitForCart,
  test,
  type Page,
} from '../fixtures'
import {
  openCartAndProceedToShipping,
  PRODUCT_URL,
  submitShipping,
} from './helpers'

const startCheckout = async (
  page: Page,
  quantity: 1 | 2,
  office: { id: number; name: string },
) => {
  await openCartAndProceedToShipping(page, quantity)
  // The local search provider has one office. Use the same selection event
  // as the map to persist distinct offices through the real shipping action.
  await page.evaluate((detail) => {
    document.dispatchEvent(
      new CustomEvent('office-selected', { detail, bubbles: true }),
    )
  }, office)
  await expect(page.locator('#speedy-office-name')).toHaveText(office.name)
  await expect(page.locator('#speedy-fee')).toContainText(
    quantity === 2 ? '€0.00' : '€4.50',
  )
  await submitShipping(page, quantity === 2)
  return new URL(page.url()).searchParams.get('session_id')
}

test('paying one checkout leaves the other shopper’s cart, office and payment intact', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newPage()
  try {
    await blockExternalRequests(other, baseURL)
    const [paidId, openId] = await Promise.all([
      startCheckout(page, 1, { id: 115, name: 'Burgas' }),
      startCheckout(other, 2, { id: 116, name: 'Sofia' }),
    ])
    expect(paidId).not.toBe(openId)
    await page.getByRole('button', { name: 'Pay test order' }).click()
    await expect(page).toHaveURL('/en/checkout/success/')
    await expect(page.getByText(/buyer@example.com/)).toBeVisible()

    await other.getByRole('button', { name: 'Cancel test payment' }).click()
    await expect(other).toHaveURL('/en/checkout/success/?session_id=' + openId)
    await other.goto('/en/checkout/success/')
    await expect(
      other.getByRole('heading', { name: /Something went wrong/ }),
    ).toBeVisible()
    await expect(other.getByText(/buyer@example.com/)).toHaveCount(0)
    await other.goto('/en/checkout/shipping/')
    await expect(other.locator('#speedy-office-name')).toHaveText('Sofia')

    await Promise.all(
      [page, other].map((shopper) => gotoAndWaitForCart(shopper, PRODUCT_URL)),
    )
    await expect(
      page.getByRole('button', { name: 'Shopping cart with 0 items' }),
    ).toBeVisible()
    await expect(
      other.getByRole('button', { name: 'Shopping cart with 2 items' }),
    ).toBeVisible()
  } finally {
    await other.close()
  }
})
