import type { APIRoute } from 'astro'
import { sessions } from './stripe'

// Injected only into the local Playwright server.
export const POST: APIRoute = async ({ request, session: shopper }) => {
  const { clientSecret, paid, pending, action } = await request.json()
  const manual = process.env.MANUAL_CHECKOUT === 'true'
  if (manual && action === 'reset') {
    shopper?.destroy()
    return new Response(null, { status: 204 })
  }
  if (typeof clientSecret !== 'string')
    return new Response(null, { status: 400 })
  const session = sessions.get(clientSecret.split('_secret')[0])
  if (!session || session.client_secret !== clientSecret) {
    return new Response(null, { status: 404 })
  }
  if (manual && action) {
    const delayed =
      session.status === 'complete' && session.payment_status === 'unpaid'
    const allowed = delayed
      ? ['paid', 'failed']
      : ['paid', 'pending', 'expired', 'free']
    if ((!delayed && session.status !== 'open') || !allowed.includes(action)) {
      return new Response(null, { status: 409 })
    }
    session.status = action === 'expired' ? 'expired' : 'complete'
    session.customer_details = { email: 'buyer@example.com' }
    if (action === 'paid') session.payment_status = 'paid'
    if (action === 'free') {
      session.payment_status = 'no_payment_required'
      session.amount_total = 0
      session.metadata = { ...session.metadata, shipping_fee: '0' }
    }
    const event = delayed
      ? action === 'paid'
        ? 'async_payment_succeeded'
        : 'async_payment_failed'
      : action === 'expired'
        ? 'expired'
        : 'completed'
    return Response.json({
      url: session.return_url,
      type: `checkout.session.${event}`,
      data: {
        object: {
          id: session.id,
          status: session.status,
          payment_status: session.payment_status,
          customer_details: session.customer_details,
          amount_total: session.amount_total,
          amount_subtotal: session.amount_subtotal,
          currency: 'eur',
          metadata: session.metadata,
          total_details: {
            amount_discount: action === 'free' ? session.amount_subtotal : 0,
          },
        },
      },
    })
  }
  if (paid || pending) {
    session.status = 'complete'
    session.payment_status = paid ? 'paid' : 'unpaid'
    session.customer_details = { email: 'buyer@example.com' }
  }
  return Response.json({ url: session.return_url })
}
