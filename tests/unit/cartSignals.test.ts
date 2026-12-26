import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addCartNotification,
  cartNotifications,
  setCartNotifications,
} from '../../src/signals/cart'
import { createCartItem } from './cartHelpers'

describe('cart notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setCartNotifications([])
  })

  afterEach(() => {
    setCartNotifications([])
    vi.useRealTimers()
  })

  it('keeps one notification per product and removes it after the timeout', async () => {
    const item = createCartItem()

    addCartNotification(item)
    addCartNotification({ ...item, name: 'Duplicate product' })

    expect(cartNotifications()).toEqual([item])

    await vi.advanceTimersByTimeAsync(3000)

    expect(cartNotifications()).toEqual([])
  })
})
