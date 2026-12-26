import type { EmailData, EmailResult, EmailService } from '@types'

const inboxes = new Map<string, FakeEmailService>()

export const inboxId = (request: Request) => {
  const id = request.headers.get('x-test-inbox')
  return id && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
    ? id
    : null
}

export const readInbox = (id: string) => inboxes.get(id)?.messages ?? []
export const deleteInbox = (id: string) => inboxes.delete(id)

export const fakeEmailService = (request: Request) => {
  const id = inboxId(request)
  // Unscoped requests (e.g. local development) never share a default inbox.
  if (!id) return new FakeEmailService()
  const service = inboxes.get(id) ?? new FakeEmailService()
  inboxes.set(id, service)
  return service
}

class FakeEmailService implements EmailService {
  readonly messages: (EmailData & { html?: string })[] = []

  async send(data: EmailData): Promise<EmailResult> {
    // Synthesize html from template variables so tests can assert on content
    if (
      'template' in data &&
      data.template?.variables &&
      !('html' in data && data.html)
    ) {
      const vars = data.template.variables
      const html = Object.values(vars).join(' ')
      this.messages.push({ ...data, html } as unknown as EmailData & {
        html: string
      })
    } else {
      this.messages.push(data)
    }
    return { success: true }
  }
}
