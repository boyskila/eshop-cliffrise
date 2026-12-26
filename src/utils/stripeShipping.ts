import { getStripe } from '@services/stripe'
import {
  STRIPE_SHIPPING_RATE_FREE,
  STRIPE_SHIPPING_RATE_STANDARD,
} from 'astro:env/server'

type ShippingRateKind = 'free' | 'standard'

const shippingRateByKind: Record<ShippingRateKind, string> = {
  free: STRIPE_SHIPPING_RATE_FREE,
  standard: STRIPE_SHIPPING_RATE_STANDARD,
}

export const getStripeShippingRateId = (kind: ShippingRateKind) =>
  shippingRateByKind[kind]

export function parseShippingPrice(id: string, key: string, raw?: string) {
  const value = raw?.trim()
  const amount = Number(value)
  if (
    !value ||
    !/^\d+(?:\.\d{1,2})?$/.test(value) ||
    !Number.isSafeInteger(Math.round(amount * 100))
  ) {
    throw new Error(
      `Stripe shipping rate "${id}" metadata.${key} must be a non-negative decimal with at most two fractional digits`,
    )
  }
  return amount
}

export const getStripeShippingRate = async (kind: ShippingRateKind) => {
  const stripe = getStripe()
  const rate = await stripe.shippingRates.retrieve(
    getStripeShippingRateId(kind),
  )
  const amount = rate.fixed_amount?.amount
  const currency = rate.fixed_amount?.currency
  if (rate.active === false) {
    throw new Error(`Stripe shipping rate "${rate.id}" is inactive`)
  }
  if (
    typeof amount !== 'number' ||
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    currency !== 'eur'
  ) {
    throw new Error(
      `Stripe shipping rate "${rate.id}" must be fixed in non-negative EUR cents`,
    )
  }

  const rawBgn = rate.metadata?.bgn_price
  const bgnPrice =
    rawBgn === undefined
      ? undefined
      : parseShippingPrice(rate.id, 'bgn_price', rawBgn)
  if (kind === 'free' && (amount !== 0 || (bgnPrice ?? 0) !== 0)) {
    throw new Error(
      `Stripe shipping rate "${rate.id}" must be zero for free shipping`,
    )
  }

  return {
    id: rate.id,
    amountEur: amount / 100,
    amountBgn: bgnPrice,
    metadata: rate.metadata ?? {},
  }
}
