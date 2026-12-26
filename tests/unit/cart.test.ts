import { describe, expect, it } from 'vitest'
import { createCartItem } from './cartHelpers'
import {
  getCartCount,
  getTotalPrice,
  getTotalPriceBgn,
  getTotalWeight,
} from '../../src/utils/cart'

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

  it('returns a BGN total only when every item has a BGN price', () => {
    expect(
      getTotalPriceBgn([
        createCartItem({ priceBgn: 20, quantity: 2 }),
        createCartItem({ id: '2', priceBgn: 5, quantity: 3 }),
      ]),
    ).toBe(55)

    expect(
      getTotalPriceBgn([
        createCartItem({ priceBgn: 20 }),
        createCartItem({ id: '2' }),
      ]),
    ).toBeUndefined()
    expect(getTotalPriceBgn([])).toBe(0)
  })

  it('treats a missing or zero weight as zero in the total', () => {
    expect(
      getTotalWeight([
        createCartItem({ weight: 0, quantity: 5 }),
        createCartItem({ id: '2', weight: 0.25, quantity: 2 }),
      ]),
    ).toBe(0.5)
  })
})
