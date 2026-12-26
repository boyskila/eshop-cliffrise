import { cleanup, render, waitFor } from '@solidjs/testing-library'
import { actions } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Cart } from '../../src/components/cart/Cart'

afterEach(cleanup)

const text = {
  title: 'Shopping cart',
  empty: 'Your cart is empty',
  emptyDescBeforeProducts: 'See',
  emptyDescProductsLink: 'products',
  emptyDescAfterProducts: 'to shop',
  total: 'Total',
  checkout: 'Checkout',
  routeFunding: 'This helps fund climbing routes',
}

describe('Cart restoration', () => {
  it('logs action errors while restoring the cart', async () => {
    const actionError = new Error('Cart restore failed')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(actions.getCart).mockResolvedValue({
      data: undefined,
      error: actionError,
    })
    render(() => <Cart lang="en" text={text} />)

    await waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith(
        'Unable to restore the cart',
        actionError,
      )
    })
  })

  it('logs rejected cart restore requests', async () => {
    const requestError = new Error('Network unavailable')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(actions.getCart).mockRejectedValue(requestError)
    render(() => <Cart lang="en" text={text} />)

    await waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith(
        'Unable to restore the cart',
        requestError,
      )
    })
  })
})
