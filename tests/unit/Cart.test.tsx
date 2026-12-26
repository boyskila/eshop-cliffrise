import { cleanup, render, screen, waitFor } from '@solidjs/testing-library'
import { actions } from 'astro:actions'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cart as text } from '../../public/locales/en/translations.json'
import { Cart } from '../../src/components/cart/Cart'
import CartButton from '../../src/components/header/CartButton'
import { setIsCartOpen, updateCart } from '../../src/signals/cart'
import { createCartItem } from './cartHelpers'

const getCart = vi.mocked(actions.getCart)

afterEach(() => {
  cleanup()
  setIsCartOpen(false)
  updateCart([])
  getCart.mockReset()
})

const renderCart = () => {
  render(() => (
    <>
      <CartButton />
      <Cart lang="en" text={text} />
    </>
  ))
  return screen.getByRole('button', { name: /Shopping cart with/ })
}

describe('Cart controlled failures', () => {
  it.each(['action error', 'rejected request'])(
    'preserves items, count and total after a restore failure (%s)',
    async (failure) => {
      const item = createCartItem({ quantity: 2 })
      updateCart([item])
      const error = new Error('Cart restore failed')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      if (failure === 'action error') {
        getCart.mockResolvedValueOnce({ data: undefined, error })
      } else {
        getCart.mockRejectedValueOnce(error)
      }
      const button = renderCart()
      button.click()

      await waitFor(() => {
        expect(consoleError).toHaveBeenCalledWith(
          'Unable to restore the cart',
          error,
        )
      })
      expect(button.getAttribute('aria-label')).toBe(
        'Shopping cart with 2 items',
      )
      expect(screen.getByRole('link', { name: item.name })).toBeTruthy()
      expect(screen.getByText('€20.00')).toBeTruthy()
    },
  )
})
