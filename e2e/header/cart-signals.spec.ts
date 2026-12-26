import {
  expect,
  gotoAndWaitForCart,
  test,
  waitForActionResponse,
  waitForHydration,
  type Page,
} from '../fixtures'

const openProduct = async (page: Page, id: string) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
  await gotoAndWaitForCart(page, `/en/products/${id}/`)
  const addButton = page.locator('[data-add-to-cart-button]')
  await waitForHydration(addButton)
  // Keep assertion polling from advancing the three-second expiry.
  await page.clock.pauseAt(new Date('2026-01-01T10:01:00Z'))
  return () =>
    Promise.all([waitForActionResponse(page, 'addToCart'), addButton.click()])
}

test('adding the same product again does not restart its notification expiry', async ({
  page,
}) => {
  const add = await openProduct(page, '1')
  const notification = page.getByRole('heading', {
    name: 'Chunky Chalk',
    exact: true,
  })

  await add()
  await expect(notification).toBeVisible()
  await page.clock.fastForward(1000)

  await add()
  await expect(
    page.getByRole('button', { name: 'Shopping cart with 2 items' }),
  ).toBeVisible()
  await page.clock.fastForward(1999)
  await expect(notification).toBeVisible()
  await page.clock.fastForward(1)
  await expect(notification).toBeHidden()

  await add()
  await expect(notification).toBeVisible()
  await page.clock.fastForward(3000)
  await expect(notification).toBeHidden()
})

test('staggered notifications expire independently on the same page', async ({
  page,
}) => {
  const add = await openProduct(page, '4')
  const first = page.getByRole('heading', { name: 'T‑Shirt with a Cause (M)' })
  const second = page.getByRole('heading', { name: 'T‑Shirt with a Cause (L)' })
  await page.getByRole('button', { name: 'M', exact: true }).click()
  await add()
  await expect(first).toBeVisible()
  await page.clock.fastForward(1000)
  await page.getByRole('button', { name: 'L', exact: true }).click()
  await add()
  await expect(second).toBeVisible()
  await expect(first).toBeVisible()
  await page.clock.fastForward(2000)
  await expect(first).toBeHidden()
  await expect(second).toBeVisible()
  await page.clock.fastForward(1000)
  await expect(second).toBeHidden()
})
