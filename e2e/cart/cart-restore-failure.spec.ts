import {
  test,
  expect,
  waitForHydration,
  waitForActionResponse,
} from '../fixtures'

for (const failure of ['action error', 'network failure']) {
  test(`preserves items added during a pending restore on ${failure}`, async ({
    page,
  }) => {
    // Restoration runs once on mount. Hold that request while the shopper
    // adds items, so a failed restore would overwrite a non-empty cart.
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/_actions/getCart/',
      async (route) => {
        await release.promise
        if (failure === 'network failure') return route.abort('failed')
        await route.fulfill({
          status: 500,
          json: {
            type: 'AstroActionError',
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Cart restore failed',
          },
        })
      },
      { times: 1 },
    )

    const cart = page.getByRole('button', {
      name: 'Shopping cart with 2 items',
    })
    try {
      await Promise.all([
        page.waitForRequest('**/_actions/getCart/'),
        page.goto('/en/products/1/'),
      ])
      const add = page.getByRole('button', {
        name: /add chunky chalk.*to cart/i,
      })
      await waitForHydration(add)
      const increase = page.getByRole('button', { name: /increase quantity/i })
      await increase.scrollIntoViewIfNeeded()
      await waitForHydration(increase)
      await increase.click()
      await Promise.all([waitForActionResponse(page, 'addToCart'), add.click()])
      await expect(cart).toBeVisible()
    } finally {
      release.resolve()
    }

    await page.waitForEvent(
      'console',
      (message) =>
        message.type() === 'error' &&
        message.text().includes('Unable to restore the cart'),
    )
    await expect(cart).toHaveAttribute('aria-expanded', 'false')
    await cart.click()
    const drawer = page.getByRole('dialog', { name: /shopping cart/i })
    await expect(cart).toHaveAttribute('aria-expanded', 'true')
    await expect(
      drawer.getByRole('link', { name: 'Chunky Chalk', exact: true }),
    ).toBeVisible()
    await expect(drawer.getByText('2', { exact: true })).toBeVisible()
    await expect(drawer.getByText('Total').locator('..')).toContainText(
      '€25.98',
    )
  })
}
