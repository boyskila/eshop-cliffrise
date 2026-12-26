import { describe, expect, it } from 'vitest'
import { createCartItem } from './cartHelpers'
import { getCartCount, getTotalPrice } from '../../src/utils/cart'

describe('cart calculations', () => {
  it('counts item quantities and defaults to an empty cart', () => {
    expect(getCartCount()).toBe(0)
    expect(
      getCartCount([
        createCartItem({ quantity: 2 }),
        createCartItem({ id: '2', quantity: 3 }),
      ]),
    ).toBe(5)
  })

  it('totals EUR prices for multiple quantities and mixed products', () => {
    expect(getTotalPrice([])).toBe(0)
    expect(
      getTotalPrice([
        createCartItem({ price: 12.99, quantity: 3 }),
        createCartItem({ id: '2', price: 4.95, quantity: 2 }),
      ]),
    ).toBeCloseTo(48.87, 2)
  })
})
