import type { APIRoute } from 'astro'
import { sessions } from './stripe'

// Injected only into the local Playwright server.
export const POST: APIRoute = async ({ request }) => {
  const { clientSecret, paid } = await request.json()
  const session = sessions.get(clientSecret.split('_secret')[0])
  if (!session || session.client_secret !== clientSecret) {
    return new Response(null, { status: 404 })
  }
  if (paid) {
    session.status = 'complete'
    session.payment_status = 'paid'
    session.customer_details = { email: 'buyer@example.com' }
  }
  return Response.json({ url: session.return_url })
}
