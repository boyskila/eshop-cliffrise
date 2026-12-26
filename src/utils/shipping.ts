import type { CartItem } from '@actions'
import { getTotalPriceCents } from '@utils/cart'
import {
  getStripeShippingRate,
  parseShippingPrice,
} from '@utils/stripeShipping'

const getStandardShipping = async () => {
  const standardRate = await getStripeShippingRate('standard')
  const freeShippingThreshold = parseShippingPrice(
    standardRate.id,
    'shipping_free_threshold',
    standardRate.metadata.shipping_free_threshold,
  )
  return { standardRate, freeShippingThreshold }
}

export const getFreeShippingThreshold = async () =>
  (await getStandardShipping()).freeShippingThreshold

export const getShippingEligibility = async (cart: CartItem[]) => {
  const { standardRate, freeShippingThreshold } = await getStandardShipping()
  const isFreeShipping =
    getTotalPriceCents(cart) >= Math.round(freeShippingThreshold * 100)
  return { standardRate, freeShippingThreshold, isFreeShipping }
}
