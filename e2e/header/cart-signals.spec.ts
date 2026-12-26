import {
  expect,
  test,
  waitForActionResponse,
  waitForHydration,
} from '../fixtures'

test('adding the same product again does not restart its notification expiry', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/en/products/1/')
  const addButton = page.locator('[data-add-to-cart-button]')
  await waitForHydration(addButton)
  const notification = page.getByRole('heading', {
    name: 'Chunky Chalk',
    exact: true,
  })

  await Promise.all([
    waitForActionResponse(page, 'addToCart'),
    addButton.click(),
  ])
  await expect(notification).toBeVisible()
  await page.clock.fastForward(1000)

  await Promise.all([
    waitForActionResponse(page, 'addToCart'),
    addButton.click(),
  ])
  await page.clock.fastForward(2000)
  await expect(notification).toBeHidden()

  await Promise.all([
    waitForActionResponse(page, 'addToCart'),
    addButton.click(),
  ])
  await expect(notification).toBeVisible()
  await page.clock.fastForward(3000)
  await expect(notification).toBeHidden()
})
