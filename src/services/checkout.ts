import type { APIContext } from 'astro'
import { getRelativeLocaleUrl } from 'astro:i18n'
import { SITE_URL } from 'astro:env/server'
import type Stripe from 'stripe'
import type { Locale, ShippingInfo } from '@types'
import { formatPrice } from '@utils/func'
import { getShippingEligibility } from '@utils/shipping'
import { normalizeSiteUrl } from '@utils/siteUrls'
import { getStripeShippingRate } from '@utils/stripeShipping'
import { getStripe } from './stripe'

type Session = APIContext['session']
const cartSnapshotKey = (sessionId: string) => `cartSnapshot:${sessionId}`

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
    const price = formatPrice(item.price * item.quantity, lang)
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
      lang,
      shipping_office: shipping.office,
      shipping_fee: shippingRate.amountEur.toFixed(2),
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
  // Delayed payments can settle after another checkout starts in the same cart.
  session?.set(
    cartSnapshotKey(created.id),
    new Map(cart.map(({ id, quantity }) => [id, quantity])),
  )
  session?.delete('orderEmail')
  return {
    redirect: `${getRelativeLocaleUrl(lang, 'checkout')}?session_id=${created.id}`,
  }
}

export const isCheckoutSettled = (
  session: Pick<
    Stripe.Checkout.Session,
    'status' | 'payment_status' | 'amount_total'
  >,
): boolean =>
  session.status === 'complete' &&
  (session.payment_status === 'paid' ||
    (session.payment_status === 'no_payment_required' &&
      session.amount_total === 0))

export async function getCheckoutStatus(sessionId: string, session: Session) {
  const checkout = await getStripe().checkout.sessions.retrieve(sessionId)
  const isSettled = isCheckoutSettled(checkout)
  const key = cartSnapshotKey(sessionId)
  if (isSettled && session) {
    const purchased = await session.get<Map<string, number>>(key)
    if (purchased) {
      const cart = (await session.get('cart')) ?? []
      const remaining = cart.flatMap((item) => {
        const quantity = item.quantity - (purchased.get(item.id) ?? 0)
        return quantity > 0 ? [{ ...item, quantity }] : []
      })
      session.set('cart', remaining)
      session.delete(key)
    }
  } else if (checkout.status === 'expired') {
    session?.delete(key)
  }
  return {
    status: checkout.status,
    paymentStatus: checkout.payment_status,
    isSettled,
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
    const finalStatus =
      result.status === 'complete'
        ? result.isSettled
          ? 'complete'
          : 'pending'
        : result.status
    if (result.isSettled) {
      session?.set('orderEmail', result.customerEmail)
    } else {
      // Another checkout may have settled since this one was created.
      session?.delete('orderEmail')
    }
    return {
      status: finalStatus,
      paymentStatus: result.paymentStatus,
      customerEmail: result.isSettled ? result.customerEmail : null,
    }
  } catch {
    return { status: 'error', customerEmail: null }
  }
}
