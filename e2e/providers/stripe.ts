import type Stripe from 'stripe'

type Session = {
  id: string
  client_secret: string
  return_url: string
  status: 'open' | 'complete' | 'expired'
  payment_status: 'unpaid' | 'paid' | 'no_payment_required'
  amount_subtotal: number
  amount_total: number
  metadata: Stripe.Checkout.SessionCreateParams['metadata']
  customer_details: { email: string } | null
}

export const sessions = new Map<string, Session>()

// Only resolved by the Playwright build. Keep Stripe's amounts in cents.
export default class TestStripe {
  shippingRates = {
    async retrieve(id: string) {
      if (id !== 'shr_standard' && id !== 'shr_free') {
        throw new Error('Unknown test shipping rate')
      }
      const free = id === 'shr_free'
      return {
        id,
        active: true,
        fixed_amount: { amount: free ? 0 : 450, currency: 'eur' },
        metadata: { shipping_free_threshold: '20.00' },
      }
    },
  }

  checkout = {
    sessions: {
      async create(params: Stripe.Checkout.SessionCreateParams) {
        if (!params.return_url) throw new Error('Missing return URL')
        const id = 'cs_test_' + crypto.randomUUID().replaceAll('-', '')
        const subtotal = (params.line_items ?? []).reduce(
          (sum, item) =>
            sum + (item.price_data?.unit_amount ?? 0) * (item.quantity ?? 1),
          0,
        )
        sessions.set(id, {
          id,
          client_secret: id + '_secret',
          return_url: params.return_url.replace('{CHECKOUT_SESSION_ID}', id),
          status: 'open',
          payment_status: 'unpaid',
          amount_subtotal: subtotal,
          amount_total:
            subtotal +
            Math.round(Number(params.metadata?.shipping_fee ?? 0) * 100),
          metadata: params.metadata,
          customer_details: null,
        })
        return { id }
      },
      async retrieve(id: string) {
        const session = sessions.get(id)
        if (!session) throw new Error('Unknown test session')
        return session
      },
    },
  }
}
