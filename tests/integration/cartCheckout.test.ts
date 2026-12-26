import type { APIContext } from 'astro'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cart } from '../../src/actions/cart'
import { checkout } from '../../src/actions/checkout'
import { getProducts } from '@data/products'
import { getCheckoutSuccess, prepareCheckout } from '@services/checkout'
import { createCartItem } from '../unit/cartHelpers'

const { createSession, retrieveSession, retrieveRate } = vi.hoisted(() => ({
  createSession: vi.fn(),
  retrieveSession: vi.fn(),
  retrieveRate: vi.fn(),
}))

vi.mock('@data/products', () => ({ getProducts: vi.fn() }))
vi.mock('astro:assets', () => ({ getImage: vi.fn() }))
vi.mock('astro:env/server', () => ({
  SITE_URL: 'https://shop.example.com/',
  STRIPE_SHIPPING_RATE_STANDARD: 'shr_standard',
  STRIPE_SHIPPING_RATE_FREE: 'shr_free',
}))
vi.mock('@services/stripe', () => ({
  getStripe: () => ({
    checkout: {
      sessions: { create: createSession, retrieve: retrieveSession },
    },
    shippingRates: { retrieve: retrieveRate },
  }),
}))

const chalk = { productId: '1', lang: 'en' }
const shirt = { productId: '2', lang: 'en' }
const office = { office: 'Sofia', officeId: 115 }
const sessionId = 'cs_test_checkout'

// Each shopper gets an independent store. Copy values across the session
// boundary so a mutation without a corresponding set() cannot persist.
function shopper() {
  const data = new Map<string, unknown>()
  const session = {
    get: async (key: string) => structuredClone(data.get(key)),
    set: vi.fn((key: string, value: unknown) => {
      data.set(key, structuredClone(value))
    }),
  }
  return { session: session as unknown as NonNullable<APIContext['session']> }
}

beforeEach(() => {
  createSession.mockReset().mockResolvedValue({ id: sessionId })
  retrieveSession.mockReset()
  retrieveRate.mockReset().mockImplementation(async (id: string) => ({
    id,
    fixed_amount: { amount: id === 'shr_free' ? 0 : 450, currency: 'eur' },
    metadata: {
      shipping_free_threshold: '50',
      bgn_price: id === 'shr_free' ? '0' : '8.80',
    },
  }))
  vi.mocked(getProducts)
    .mockReset()
    .mockResolvedValue([
      createCartItem(),
      createCartItem({
        id: '2',
        name: 'Shirt',
        image: '/shirt.jpg',
        kind: [
          { name: 'M', inStock: true, image: '/medium.jpg' },
          { name: 'L', inStock: true },
        ],
      }),
    ])
})

describe('cart sessions', () => {
  it('handles remove and update requests before the first add', async () => {
    const remove = shopper()
    const update = shopper()
    expect(
      await cart.removeFromCart.orThrow.call(remove, { productId: '1' }),
    ).toEqual([])
    expect(
      await cart.updateQuantity.orThrow.call(update, {
        productId: '1',
        quantity: 2,
      }),
    ).toEqual([])
    expect(await cart.getCart.orThrow.call(update)).toEqual([])
  })

  it('starts empty and counts quantities independently for each shopper', async () => {
    const first = shopper()
    const second = shopper()
    expect(await cart.getCart.orThrow.call(first)).toEqual([])
    expect(await cart.getCartCount.orThrow.call(first)).toEqual({ count: 0 })

    await cart.addToCart.orThrow.call(first, { ...chalk, quantity: 3 })
    await cart.addToCart.orThrow.call(second, chalk)
    await cart.addToCart.orThrow.call(first, { ...shirt, kind: 'M' })
    expect(await cart.getCartCount.orThrow.call(first)).toEqual({ count: 4 })
    expect(await cart.getCart.orThrow.call(second)).toEqual([createCartItem()])
    expect(await cart.getCartCount.orThrow.call(second)).toEqual({ count: 1 })
  })

  it('persists the selected image, merges matching variants and keeps other sizes separate', async () => {
    const ctx = shopper()
    const result = await cart.addToCart.orThrow.call(ctx, {
      ...shirt,
      kind: 'M',
    })
    expect(getProducts).toHaveBeenCalledWith('en')
    expect(result.addedItem).toMatchObject({
      id: '2:M',
      name: 'Shirt (M)',
      image: '/medium.jpg',
      quantity: 1,
      metadata: { productId: '2', kind: 'M' },
    })
    await cart.addToCart.orThrow.call(ctx, { ...shirt, kind: 'L' })
    const { cart: updated } = await cart.addToCart.orThrow.call(ctx, {
      ...shirt,
      kind: 'M',
      quantity: 2,
    })
    expect(updated).toMatchObject([
      { id: '2:M', quantity: 3 },
      { id: '2:L', quantity: 1, image: '/shirt.jpg' },
    ])
    expect(await cart.getCart.orThrow.call(ctx)).toEqual(updated)
  })

  it('changes and removes only the requested line and ignores missing IDs', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await cart.addToCart.orThrow.call(ctx, { ...shirt, kind: 'M' })
    const changed = await cart.updateQuantity.orThrow.call(ctx, {
      productId: '2:M',
      quantity: 4,
    })
    expect(changed).toMatchObject([
      { id: '1', quantity: 1 },
      { id: '2:M', quantity: 4 },
    ])
    expect(
      await cart.updateQuantity.orThrow.call(ctx, {
        productId: 'missing',
        quantity: 7,
      }),
    ).toEqual(changed)
    expect(
      await cart.removeFromCart.orThrow.call(ctx, { productId: 'missing' }),
    ).toEqual(changed)
    expect(
      await cart.removeFromCart.orThrow.call(ctx, { productId: '2:M' }),
    ).toEqual([createCartItem()])
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
    await cart.removeFromCart.orThrow.call(ctx, { productId: '1' })
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([])
  })

  it('preserves the cart on an unknown product or failed catalog lookup', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    expect(
      await cart.addToCart.orThrow.call(ctx, {
        ...chalk,
        productId: 'missing',
      }),
    ).toEqual({})
    vi.mocked(getProducts).mockRejectedValueOnce(
      new Error('Catalog unavailable'),
    )
    await expect(
      cart.addToCart.orThrow.call(ctx, { ...shirt, kind: 'L' }),
    ).rejects.toThrow('Catalog unavailable')
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
  })

  it.each([0, -1])(
    'keeps the minimum of one when decreasing to %s',
    async (quantity) => {
      const ctx = shopper()
      await cart.addToCart.orThrow.call(ctx, chalk)
      expect(
        await cart.updateQuantity.orThrow.call(ctx, {
          productId: '1',
          quantity,
        }),
      ).toEqual([createCartItem()])
      expect(ctx.session.set).toHaveBeenCalledOnce()
    },
  )

  it.each([0, -1, 1.5])(
    'rejects adding %s units to a new or existing line',
    async (quantity) => {
      const ctx = shopper()
      const add = () => cart.addToCart.orThrow.call(ctx, { ...chalk, quantity })
      await expect(add()).rejects.toMatchObject({
        fields: { quantity: expect.any(Array) },
      })
      await cart.addToCart.orThrow.call(ctx, chalk)
      await expect(add()).rejects.toMatchObject({
        fields: { quantity: expect.any(Array) },
      })
      expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
    },
  )

  it('rejects fractional quantity changes without overwriting the session', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await expect(
      cart.updateQuantity.orThrow.call(ctx, { productId: '1', quantity: 1.5 }),
    ).rejects.toMatchObject({
      fields: { quantity: expect.any(Array) },
    })
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
  })
})

describe('checkout preparation', () => {
  it.each([
    [0, 1, 'shr_standard'],
    [29.75, 1, 'shr_standard'],
    [29.76, 1, 'shr_free'],
    [9.92, 3, 'shr_free'],
    [29.77, 1, 'shr_free'],
  ] as const)(
    'picks the right shipping rate for €%s × %s at a €29.76 threshold',
    async (price, quantity, id) => {
      const ctx = shopper()
      ctx.session.set('cart', [createCartItem({ price, quantity })])
      await checkout.saveShipping.orThrow.call(ctx, office)
      retrieveRate.mockResolvedValueOnce({
        id: 'shr_standard',
        fixed_amount: { amount: 450, currency: 'eur' },
        metadata: { shipping_free_threshold: '29.76' },
      })
      await prepareCheckout(ctx.session, 'en', null)
      expect(createSession.mock.calls[0][0].shipping_options).toEqual([
        { shipping_rate: id },
      ])
      expect(retrieveRate).toHaveBeenCalledTimes(id === 'shr_standard' ? 1 : 2)
    },
  )

  it('stops checkout before creating a payment if the threshold is invalid', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await checkout.saveShipping.orThrow.call(ctx, office)
    retrieveRate.mockResolvedValue({
      id: 'shr_standard',
      fixed_amount: { amount: 450, currency: 'eur' },
      metadata: { shipping_free_threshold: '10 EUR' },
    })
    await expect(prepareCheckout(ctx.session, 'en', null)).rejects.toThrow(
      /shipping_free_threshold/,
    )
    expect(createSession).not.toHaveBeenCalled()
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
  })

  it('redirects empty carts and missing shipping details before contacting Stripe', async () => {
    const ctx = shopper()
    expect(await prepareCheckout(ctx.session, 'bg', null)).toEqual({
      redirect: '/bg/',
    })
    await cart.addToCart.orThrow.call(ctx, chalk)
    expect(await prepareCheckout(ctx.session, 'en', sessionId)).toEqual({
      redirect: '/en/checkout/shipping/',
    })
    expect(retrieveRate).not.toHaveBeenCalled()
    expect(createSession).not.toHaveBeenCalled()
    expect(retrieveSession).not.toHaveBeenCalled()
  })

  it('sends final quantities, per-unit cents and the selected office to Stripe', async () => {
    const ctx = shopper()
    vi.mocked(getProducts).mockResolvedValueOnce([
      createCartItem({ price: 12.99 }),
    ])
    await cart.addToCart.orThrow.call(ctx, chalk)
    await cart.addToCart.orThrow.call(ctx, chalk)
    await cart.addToCart.orThrow.call(ctx, { ...shirt, kind: 'L' })
    await checkout.saveShipping.orThrow.call(ctx, office)
    expect(await prepareCheckout(ctx.session, 'en', null)).toEqual({
      redirect: '/en/checkout/?session_id=cs_test_checkout',
    })
    expect(createSession).toHaveBeenCalledOnce()
    expect(createSession.mock.calls[0][0]).toMatchObject({
      mode: 'payment',
      locale: 'en',
      allow_promotion_codes: true,
      line_items: [
        {
          quantity: 2,
          price_data: {
            currency: 'eur',
            unit_amount: 1299,
            product_data: {
              name: 'Chunky Chalk',
              images: ['https://shop.example.com/images/chunky-chalk.jpg'],
            },
          },
        },
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: 1000,
            product_data: { name: 'Shirt (L)' },
          },
        },
      ],
      shipping_options: [{ shipping_rate: 'shr_standard' }],
      return_url:
        'https://shop.example.com/en/checkout/success/?session_id={CHECKOUT_SESSION_ID}',
      metadata: {
        shipping_office: 'Sofia',
        shipping_fee: '4.50',
        shipping_fee_bgn: '8.80',
        product_count: '2',
        product_1: 'Chunky Chalk x 2 - €25.98',
        product_2: 'Shirt (L) x 1 - €10.00',
        products: 'Chunky Chalk x 2 - €25.98\nShirt (L) x 1 - €10.00',
      },
    })
    expect(await cart.getCartCount.orThrow.call(ctx)).toEqual({ count: 3 })
  })

  it('applies free shipping at the threshold and limits product metadata without losing line items', async () => {
    const ctx = shopper()
    const items = Array.from({ length: 25 }, (_, index) =>
      createCartItem({
        id: String(index),
        price: 2,
        priceBgn: 4,
        name: 'A'.repeat(510),
        image: '',
      }),
    )
    ctx.session.set('cart', items)
    await checkout.saveShipping.orThrow.call(ctx, office)
    await prepareCheckout(ctx.session, 'bg', null)
    const payload = createSession.mock.calls[0][0]
    expect(payload.line_items).toHaveLength(25)
    expect(payload.line_items[0].price_data.product_data.images).toEqual([])
    expect(payload.shipping_options).toEqual([{ shipping_rate: 'shr_free' }])
    expect(payload.metadata.shipping_fee).toBe('0.00')
    expect(payload.metadata.shipping_fee_bgn).toBe('0.00')
    expect(payload.metadata.product_count).toBe('25')
    expect(payload.metadata.product_20).toHaveLength(500)
    expect(payload.metadata).not.toHaveProperty('product_21')
    expect(payload.metadata.products).toHaveLength(500)
  })

  it('resumes checkout without duplicating a session and redirects if the secret is missing', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await checkout.saveShipping.orThrow.call(ctx, office)
    retrieveSession
      .mockResolvedValueOnce({ client_secret: 'cs_test_secret' })
      .mockResolvedValueOnce({ client_secret: null })
    expect(await prepareCheckout(ctx.session, 'en', sessionId)).toMatchObject({
      clientSecret: 'cs_test_secret',
      isFreeShipping: false,
      freeShippingThreshold: 50,
    })
    expect(retrieveSession).toHaveBeenCalledExactlyOnceWith(sessionId)
    expect(await prepareCheckout(ctx.session, 'en', sessionId)).toEqual({
      redirect: '/en/',
    })
    expect(createSession).not.toHaveBeenCalled()
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
  })

  it('preserves the cart and shipping details if session creation fails', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await checkout.saveShipping.orThrow.call(ctx, office)
    createSession.mockRejectedValue(new Error('Checkout unavailable'))
    await expect(prepareCheckout(ctx.session, 'en', null)).rejects.toThrow(
      'Checkout unavailable',
    )
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
    expect(await ctx.session.get('shipping')).toEqual(office)
  })
})

describe('checkout sessions', () => {
  it('quotes the standard fee in both currencies without modifying the session', async () => {
    const ctx = shopper()
    expect(
      await checkout.getShippingRate.orThrow.call(ctx, { officeId: '115' }),
    ).toEqual({ fee: 4.5, feeBgn: 8.8 })
    expect(retrieveRate).toHaveBeenCalledExactlyOnceWith('shr_standard')
    expect(ctx.session.set).not.toHaveBeenCalled()
  })

  it('persists the selected office only for this shopper and preserves it on invalid input', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    expect(
      await checkout.saveShipping.orThrow.call(ctx, {
        ...office,
        officeId: '115',
      }),
    ).toEqual({ success: true })
    await expect(
      checkout.saveShipping.orThrow.call(ctx, { ...office, office: '' }),
    ).rejects.toMatchObject({ fields: { office: expect.any(Array) } })
    await expect(
      checkout.saveShipping.orThrow.call(ctx, {
        ...office,
        officeId: 'invalid',
      }),
    ).rejects.toMatchObject({ fields: { officeId: expect.any(Array) } })
    expect(await ctx.session.get('shipping')).toEqual(office)
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
    expect(await shopper().session.get('shipping')).toBeUndefined()
  })

  it.each(['open', 'expired', null])(
    'preserves cart and shipping when Stripe returns %s',
    async (status) => {
      const ctx = shopper()
      await cart.addToCart.orThrow.call(ctx, chalk)
      await checkout.saveShipping.orThrow.call(ctx, office)
      retrieveSession.mockResolvedValue({ status, customer_details: null })
      expect(
        await checkout.getCheckoutStatus.orThrow.call(ctx, { sessionId }),
      ).toEqual({ status, customerEmail: null })
      expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
      expect(await ctx.session.get('shipping')).toEqual(office)
    },
  )

  it('clears only the purchasing cart after completion and returns the Stripe email', async () => {
    const ctx = shopper()
    const other = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    await cart.addToCart.orThrow.call(other, chalk)
    await checkout.saveShipping.orThrow.call(ctx, office)
    retrieveSession.mockResolvedValue({
      status: 'complete',
      payment_status: 'paid',
      customer_details: { email: 'buyer@example.com' },
    })
    expect(
      await checkout.getCheckoutStatus.orThrow.call(ctx, { sessionId }),
    ).toEqual({
      status: 'complete',
      customerEmail: 'buyer@example.com',
    })
    expect(retrieveSession).toHaveBeenCalledExactlyOnceWith(sessionId)
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([])
    expect(await cart.getCartCount.orThrow.call(ctx)).toEqual({ count: 0 })
    expect(await ctx.session.get('shipping')).toEqual(office)
    expect(await cart.getCart.orThrow.call(other)).toEqual([createCartItem()])
  })

  it('keeps the cart intact when Stripe retrieval fails', async () => {
    const ctx = shopper()
    await cart.addToCart.orThrow.call(ctx, chalk)
    retrieveSession.mockRejectedValue(new Error('Stripe unavailable'))
    await expect(
      checkout.getCheckoutStatus.orThrow.call(ctx, { sessionId }),
    ).rejects.toThrow('Stripe unavailable')
    expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
  })
})

describe('checkout success page', () => {
  it.each(['buyer@example.com', null])(
    'restores a completed order after redirect with email %s',
    async (email) => {
      const ctx = shopper()
      await cart.addToCart.orThrow.call(ctx, chalk)
      retrieveSession.mockResolvedValue({
        status: 'complete',
        payment_status: 'paid',
        customer_details: email ? { email } : null,
      })
      const expected = { status: 'complete', customerEmail: email }
      expect(await getCheckoutSuccess(sessionId, ctx.session)).toEqual(expected)
      expect(await cart.getCart.orThrow.call(ctx)).toEqual([])
      expect(await ctx.session.get('orderEmail')).toBe(email)

      // The clean URL can be refreshed without another Stripe lookup or
      // clearing items added since the purchase.
      await cart.addToCart.orThrow.call(ctx, chalk)
      expect(await getCheckoutSuccess(null, ctx.session)).toEqual(expected)
      expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
      expect(retrieveSession).toHaveBeenCalledOnce()
      expect(await getCheckoutSuccess(null, shopper().session)).toEqual({
        status: null,
        customerEmail: null,
      })
    },
  )

  it.each(['open', 'expired', 'error'])(
    'does not save a confirmation for %s',
    async (status) => {
      const ctx = shopper()
      await cart.addToCart.orThrow.call(ctx, chalk)
      if (status === 'error') {
        retrieveSession.mockRejectedValue(new Error('Stripe unavailable'))
      } else {
        retrieveSession.mockResolvedValue({ status })
      }
      expect(await getCheckoutSuccess(sessionId, ctx.session)).toEqual({
        status,
        customerEmail: null,
      })
      expect(await ctx.session.get('orderEmail')).toBeUndefined()
      expect(await cart.getCart.orThrow.call(ctx)).toEqual([createCartItem()])
    },
  )
})
