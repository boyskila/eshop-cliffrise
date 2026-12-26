import type { APIRoute } from 'astro'
import { deleteInbox, inboxId } from '@services/email/FakeEmailService'
import { isTestMode } from '@utils/func'

export const GET: APIRoute = async ({ request }) => {
  if (!isTestMode) {
    return new Response(null, { status: 404 })
  }
  const id = inboxId(request)
  if (!id) return new Response(null, { status: 400 })
  deleteInbox(id)
  return new Response(null, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  })
}
