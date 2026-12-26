import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getFreeShippingThreshold } from '@utils/shipping'
import { getStripeShippingRate } from '@utils/stripeShipping'

const retrieve = vi.hoisted(() => vi.fn())
vi.mock('@services/stripe', () => ({
  getStripe: () => ({ shippingRates: { retrieve } }),
}))
vi.mock('astro:env/server', () => ({
  STRIPE_SHIPPING_RATE_STANDARD: 'shr_standard',
  STRIPE_SHIPPING_RATE_FREE: 'shr_free',
}))

const standard = {
  id: 'shr_standard',
  active: true,
  fixed_amount: { amount: 459, currency: 'eur' },
  metadata: { bgn_price: '8.98', shipping_free_threshold: '29.76' },
}

beforeEach(() => {
  retrieve.mockReset().mockResolvedValue(standard)
})

describe('shipping configuration', () => {
  it('reads the EUR threshold from the standard rate in major units', async () => {
    expect(await getFreeShippingThreshold()).toBe(29.76)
    expect(retrieve).toHaveBeenCalledExactlyOnceWith('shr_standard')
  })

  it('explains which setting is missing when Stripe supplies no metadata', async () => {
    retrieve.mockResolvedValue({ ...standard, metadata: undefined })
    await expect(getFreeShippingThreshold()).rejects.toThrow(
      /shr_standard.*shipping_free_threshold/,
    )
  })

  it.each([
    undefined,
    '',
    '  ',
    'NaN',
    'Infinity',
    '-1',
    '50 EUR',
    '49,99',
    '1.234',
  ])('rejects invalid shipping_free_threshold %j', async (value) => {
    retrieve.mockResolvedValue({
      ...standard,
      metadata: { shipping_free_threshold: value },
    })
    await expect(getFreeShippingThreshold()).rejects.toThrow(
      /shr_standard.*shipping_free_threshold/,
    )
  })

  it.each(['', ' ', 'NaN', '-1', '8.98 BGN', '8,98', '2.345'])(
    'rejects invalid bgn_price %j',
    async (value) => {
      retrieve.mockResolvedValue({
        ...standard,
        metadata: { bgn_price: value },
      })
      await expect(getStripeShippingRate('standard')).rejects.toThrow(
        /shr_standard.*bgn_price/,
      )
    },
  )

  it.each([null, undefined, -1, 1.5, NaN, Infinity, '459'])(
    'rejects an invalid fixed amount in cents (%s)',
    async (amount) => {
      retrieve.mockResolvedValue({
        ...standard,
        fixed_amount: { amount, currency: 'eur' },
      })
      await expect(getStripeShippingRate('standard')).rejects.toThrow(
        /shr_standard.*EUR/,
      )
    },
  )

  it.each([null, { amount: 459, currency: 'usd' }])(
    'requires a fixed rate denominated in EUR (%j)',
    async (fixed_amount) => {
      retrieve.mockResolvedValue({ ...standard, fixed_amount })
      await expect(getStripeShippingRate('standard')).rejects.toThrow(
        /shr_standard.*EUR/,
      )
    },
  )

  it('rejects an archived rate', async () => {
    retrieve.mockResolvedValue({ ...standard, active: false })
    await expect(getStripeShippingRate('standard')).rejects.toThrow(
      /shr_standard.*inactive/,
    )
  })

  it('rejects a free rate that would charge the customer', async () => {
    retrieve.mockResolvedValue({ ...standard, id: 'shr_free' })
    await expect(getStripeShippingRate('free')).rejects.toThrow(
      /shr_free.*zero/,
    )
  })

  it('rejects a nonzero BGN display price for free shipping', async () => {
    retrieve.mockResolvedValue({
      ...standard,
      id: 'shr_free',
      fixed_amount: { amount: 0, currency: 'eur' },
    })
    await expect(getStripeShippingRate('free')).rejects.toThrow(
      /shr_free.*zero/,
    )
  })

  it('propagates a Stripe outage instead of assuming free shipping', async () => {
    const error = new Error('Stripe unavailable')
    retrieve.mockRejectedValue(error)
    await expect(getFreeShippingThreshold()).rejects.toBe(error)
    await expect(getStripeShippingRate('free')).rejects.toBe(error)
  })
})

describe('shipping prices', () => {
  it('converts EUR cents and keeps the configured BGN price in leva', async () => {
    expect(await getStripeShippingRate('standard')).toMatchObject({
      id: 'shr_standard',
      amountEur: 4.59,
      amountBgn: 8.98,
    })
  })

  it.each([
    ['standard', 459, 4.59],
    ['free', 0, 0],
  ] as const)(
    'allows a EUR-only %s rate without inventing a BGN amount',
    async (kind, amount, amountEur) => {
      retrieve.mockResolvedValue({
        id: `shr_${kind}`,
        active: true,
        fixed_amount: { amount, currency: 'eur' },
        metadata: {},
      })
      expect(await getStripeShippingRate(kind)).toMatchObject({
        amountEur,
        amountBgn: undefined,
      })
    },
  )

  it('preserves explicit zero prices in both currencies', async () => {
    retrieve.mockResolvedValue({
      id: 'shr_free',
      active: true,
      fixed_amount: { amount: 0, currency: 'eur' },
      metadata: { bgn_price: '0.00' },
    })
    expect(await getStripeShippingRate('free')).toMatchObject({
      id: 'shr_free',
      amountEur: 0,
      amountBgn: 0,
    })
    expect(retrieve).toHaveBeenCalledExactlyOnceWith('shr_free')
  })
})
