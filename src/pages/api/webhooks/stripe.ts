import type { APIRoute } from 'astro'
import type Stripe from 'stripe'
import { getStripe } from '@services/stripe'
import { isCheckoutSettled } from '@services/checkout'
import { emailService } from '@services/email'
import { getLang, getTranslations } from '@utils/i18'
import { escapeHtml, formatPrice, isPresent, isTestMode } from '@utils/func'
import type { Locale } from '@types'
import {
  BCC_EMAIL,
  OWNER_EMAIL,
  RESEND_TEMPLATE_ID,
  STRIPE_WEBHOOK_SECRET,
} from 'astro:env/server'

type EmailLineItem = {
  name: string
  quantity: number
  amount: number
  currency: string
}

const getSessionLineItems = async (
  session: Stripe.Checkout.Session,
): Promise<EmailLineItem[]> => {
  if (session.line_items?.data?.length) {
    return session.line_items.data.map((item) => ({
      name: item.description ?? 'Product',
      quantity: item.quantity ?? 1,
      amount: item.amount_total ?? 0,
      currency: item.currency ?? session.currency ?? 'eur',
    }))
  }

  const stripe = getStripe()
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 100,
  })

  return lineItems.data.map((item) => ({
    name: item.description ?? 'Product',
    quantity: item.quantity ?? 1,
    amount: item.amount_total ?? 0,
    currency: item.currency ?? session.currency ?? 'eur',
  }))
}

const buildProductsText = (items: EmailLineItem[], lang: Locale) => {
  return items
    .map((item) => {
      const amount = formatPrice(
        item.amount / 100,
        lang,
        item.currency.toUpperCase(),
      )
      return `${escapeHtml(item.name)} x ${item.quantity} - ${amount}`
    })
    .join('\n')
}

const getMetadataProductsText = (metadata?: Stripe.Metadata | null) => {
  const productCount = Number(metadata?.product_count ?? 0)
  const products = Array.from({ length: productCount }, (_, index) => {
    return metadata?.[`product_${index + 1}`]
  }).filter((product): product is string => Boolean(product))

  return products.length > 0 ? escapeHtml(products.join('\n')) : ''
}

const getProductsText = async (
  session: Stripe.Checkout.Session,
  lang: Locale,
) => {
  const metadataProducts = getMetadataProductsText(session.metadata)
  if (metadataProducts) {
    return metadataProducts
  }

  if (session.metadata?.products) {
    return escapeHtml(session.metadata.products)
  }

  try {
    const lineItems = await getSessionLineItems(session)
    return buildProductsText(lineItems, lang)
  } catch {
    // Keep the totals-only fallback. The handler logs missing products.
    return ''
  }
}

const buildConfirmationEmail = async (session: Stripe.Checkout.Session) => {
  const lang = getLang({ lang: session.metadata?.lang }, session.locale)
  const t = getTranslations({ lang }).email
  const name = escapeHtml(session.customer_details?.name ?? 'Customer')
  const amount = ((session.amount_total ?? 0) / 100).toFixed(2)
  const currency = (session.currency ?? 'EUR').toUpperCase()
  const products = await getProductsText(session, lang)

  const shippingFeeRaw = parseFloat(session.metadata?.shipping_fee ?? '0')
  const shippingFeeDisplay =
    shippingFeeRaw > 0 ? formatPrice(shippingFeeRaw, lang) : t.freeShipping
  const discountRaw = (session.total_details?.amount_discount ?? 0) / 100
  const discountDisplay =
    discountRaw > 0 ? `-${formatPrice(discountRaw, lang, currency)}` : ''
  const productsAmount = (
    isPresent(session.amount_subtotal)
      ? (session.amount_subtotal ?? 0) / 100
      : (session.amount_total ?? 0) / 100 - shippingFeeRaw + discountRaw
  ).toFixed(2)
  const variables = {
    storeName: 'CLIFFRISE',
    orderConfirmedHeading: t.orderConfirmedHeading,
    greeting: `${t.greeting} ${name} 👋`,
    thankYou: t.thankYou.replace('{name}', name),
    orderReferenceLabel: t.orderReference,
    sessionId: `#${session.id.slice(-8).toUpperCase()}`,
    itemsHeading: t.itemsHeading,
    products,
    productsAmountLabel: t.productsAmount,
    productsAmount,
    discountLine: discountRaw > 0 ? `${t.discount} ${discountDisplay}` : '',
    totalLabel: t.total,
    amount,
    currency,
    shippingHeading: t.shippingHeading,
    courierDelivery: t.courierDelivery,
    recipientLabel: t.recipient,
    shippingName: escapeHtml(session.customer_details?.name ?? ''),
    phoneLabel: t.phone,
    shippingPhone: escapeHtml(session.customer_details?.phone ?? ''),
    officeLabel: t.office,
    shippingOffice: escapeHtml(session.metadata?.shipping_office ?? ''),
    shippingFeeLabel: t.shippingFee,
    shippingFee: shippingFeeDisplay,
    supportMessage: t.supportMessage,
    copyright: `© ${new Date().getFullYear()} CliffRise. ${t.allRightsReserved}`,
  }
  return {
    subject: t.orderConfirmedSubject,
    template: { id: RESEND_TEMPLATE_ID, variables },
  }
}

export const POST: APIRoute = async ({ request }) => {
  const body = await request.text()

  let event: Stripe.Event

  if (isTestMode) {
    try {
      event = JSON.parse(body) as Stripe.Event
    } catch {
      return new Response('Invalid JSON', { status: 400 })
    }
  } else {
    const signature = request.headers.get('stripe-signature')

    if (!signature) {
      return new Response('Missing webhook configuration', { status: 400 })
    }

    try {
      const stripe = getStripe()
      event = stripe.webhooks.constructEvent(
        body,
        signature,
        STRIPE_WEBHOOK_SECRET,
      )
    } catch {
      console.error('Webhook signature verification failed')
      return new Response('Invalid signature', { status: 400 })
    }
  }

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    let session = event.data.object as Stripe.Checkout.Session
    const sessionId = session.id
    // Provider errors can contain customer data or credentials.
    const logFailure = (category: string, message: string) => {
      console.error('Stripe webhook', {
        sessionId,
        eventId: event.id,
        category,
        message,
      })
    }

    if (!isTestMode) {
      try {
        session = await getStripe().checkout.sessions.retrieve(sessionId, {
          expand: ['line_items'],
        })
      } catch {
        logFailure('stripe_session', 'Failed to retrieve Checkout Session')
        return new Response(null, { status: 503 })
      }
    }
    const customerEmail = session.customer_details?.email
    if (customerEmail && isCheckoutSettled(session)) {
      const confirmation = await buildConfirmationEmail(session)
      if (!confirmation.template.variables.products) {
        logFailure(
          'missing_products',
          'Order confirmation email has no products',
        )
      }
      const result = await emailService.get(request).send({
        from: OWNER_EMAIL,
        to: customerEmail,
        ...(BCC_EMAIL ? { bcc: [BCC_EMAIL] } : {}),
        ...confirmation,
      })

      if (!result.success) {
        if (result.retryable) {
          logFailure('email_transient', 'Order confirmation send failed')
          return new Response(null, { status: 503 })
        }
        logFailure('email_permanent', 'Order confirmation rejected')
      }
    } else if (customerEmail) {
      logFailure(
        'payment_unsettled',
        'Order confirmation skipped: payment not settled',
      )
    } else {
      logFailure('missing_email', 'No customer email for confirmation')
    }
  }

  return new Response(null, { status: 200 })
}
