import type { APIContext } from 'astro'
import { getRelativeLocaleUrl } from 'astro:i18n'
import { SITE_URL } from 'astro:env/server'
import type { Locale, ShippingInfo } from '@types'
import { formatPriceWithBgn } from '@utils/func'
import { getShippingEligibility } from '@utils/shipping'
import { normalizeSiteUrl } from '@utils/siteUrls'
import { getStripeShippingRate } from '@utils/stripeShipping'
import { getStripe } from './stripe'

type Session = APIContext['session']

export async function prepareCheckout(
  session: Session,
  lang: Locale,
  sessionId: string | null,
) {
  const cart = (await session?.get('cart')) ?? []
  if (!cart.length) return { redirect: getRelativeLocaleUrl(lang) }

  const shipping = await session?.get<ShippingInfo>('shipping')
  if (!shipping) {
    return { redirect: getRelativeLocaleUrl(lang, 'checkout/shipping') }
  }

  const { standardRate, freeShippingThreshold, isFreeShipping } =
    await getShippingEligibility(cart)
  const shippingRate = isFreeShipping
    ? await getStripeShippingRate('free')
    : standardRate
  const sessions = getStripe().checkout.sessions
  if (sessionId) {
    const { client_secret: clientSecret } = await sessions.retrieve(sessionId)
    if (!clientSecret) return { redirect: getRelativeLocaleUrl(lang) }
    return { clientSecret, shippingRate, isFreeShipping, freeShippingThreshold }
  }

  const siteUrl = normalizeSiteUrl(SITE_URL).origin
  const products = cart.map((item) => {
    const price = formatPriceWithBgn(
      item.price * item.quantity,
      lang,
      item.priceBgn ? item.priceBgn * item.quantity : undefined,
    )
    return `${item.name} x ${item.quantity} - ${price}`
  })
  const created = await sessions.create({
    mode: 'payment',
    ui_mode: 'embedded_page',
    allow_promotion_codes: true,
    line_items: cart.map((item) => ({
      price_data: {
        currency: 'eur',
        product_data: {
          name: item.name,
          images: item.image ? [`${siteUrl}${item.image}`] : [],
        },
        unit_amount: Math.round(item.price * 100),
      },
      quantity: item.quantity,
    })),
    billing_address_collection: 'required',
    phone_number_collection: { enabled: true },
    shipping_options: [{ shipping_rate: shippingRate.id }],
    return_url: `${siteUrl}${getRelativeLocaleUrl(lang, 'checkout/success')}?session_id={CHECKOUT_SESSION_ID}`,
    customer_creation: 'always',
    metadata: {
      shipping_office: shipping.office,
      shipping_fee: shippingRate.amountEur.toFixed(2),
      ...(shippingRate.amountBgn !== undefined
        ? { shipping_fee_bgn: shippingRate.amountBgn.toFixed(2) }
        : {}),
      product_count: String(cart.length),
      ...Object.fromEntries(
        products
          .slice(0, 20)
          .map((text, index) => [`product_${index + 1}`, text.slice(0, 500)]),
      ),
      products: products.join('\n').slice(0, 500),
    },
    locale: lang,
  })
  return {
    redirect: `${getRelativeLocaleUrl(lang, 'checkout')}?session_id=${created.id}`,
  }
}

export async function getCheckoutStatus(sessionId: string, session: Session) {
  const checkout = await getStripe().checkout.sessions.retrieve(sessionId)
  if (checkout.status === 'complete') {
    session?.set('cart', [])
  }
  return {
    status: checkout.status,
    customerEmail: checkout.customer_details?.email ?? null,
  }
}

export async function getCheckoutSuccess(
  sessionId: string | null,
  session: Session,
) {
  if (!sessionId) {
    const email = await session?.get<string | null>('orderEmail')
    // A completed checkout without an email stores null. An absent key
    // means this shopper has no recorded confirmation.
    return {
      status: email === undefined ? null : 'complete',
      customerEmail: email ?? null,
    }
  }

  try {
    const result = await getCheckoutStatus(sessionId, session)
    if (result.status === 'complete') {
      session?.set('orderEmail', result.customerEmail)
    }
    return result
  } catch {
    return { status: 'error', customerEmail: null }
  }
}
