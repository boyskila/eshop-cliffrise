import type { APIRoute } from 'astro'
import { inboxId, readInbox } from '@services/email/FakeEmailService'
import { isTestMode } from '@utils/func'

export const GET: APIRoute = async ({ request }) => {
  if (!isTestMode) {
    return new Response(null, { status: 404 })
  }
  const id = inboxId(request)
  if (!id) return new Response(null, { status: 400 })
  return Response.json(
    { emails: readInbox(id) },
    {
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}
