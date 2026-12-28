import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActionError } from 'astro:actions'
import { contact } from '../../src/actions/contactForm'
import { emailService } from '@services/email'
import { ResendEmailService } from '@services/email/ResendEmailService'
import type { EmailData } from '@types'

const { providerSend, config } = vi.hoisted(() => ({
  providerSend:
    vi.fn<
      (
        email: EmailData,
      ) => Promise<
        | { data: { id: string }; error: null }
        | { data: null; error: { message: string; statusCode?: number } }
      >
    >(),
  config: { bcc: 'copy@example.com' as string | undefined },
}))

vi.mock('astro:env/server', () => ({
  OWNER_EMAIL: 'owner@example.com',
  RESEND_API_KEY: 're_local_fixture',
  get BCC_EMAIL() {
    return config.bcc
  },
}))
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: providerSend }
  },
}))

const valid = {
  name: 'Alex Lee',
  email: 'alex@example.com',
  message: 'Where can I find the climbing guide?',
}

function submit(fields: Partial<typeof valid> = {}) {
  const form = new FormData()
  for (const [key, value] of Object.entries({ ...valid, ...fields })) {
    if (value !== undefined) form.set(key, value)
  }
  return contact.orThrow.call({}, form)
}

beforeEach(() => {
  config.bcc = 'copy@example.com'
  providerSend
    .mockReset()
    .mockResolvedValue({ data: { id: 'email_local' }, error: null })
  emailService.set(new ResendEmailService('re_local_fixture'))
})

afterEach(() => emailService.reset())

describe('contact form validation', () => {
  // Keep the address syntactically valid on both sides of the 254-character limit.
  const address = (lastLabel: number) =>
    `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(lastLabel)}.com`

  it.each([
    ['name', undefined],
    ['name', ' \t\u0007 '],
    ['name', '  A\n '],
    ['name', 'N'.repeat(101)],
    ['email', undefined],
    ['email', '  '],
    ['email', 'alex@'],
    ['email', 'alex@example.com\r\nBcc: other@example.com'],
    ['email', address(58)],
    ['message', undefined],
    ['message', '   \r\n   '],
    ['message', '12345\u00006789'],
    ['message', 'M'.repeat(5001)],
  ] as const)(
    'rejects invalid %s before attempting delivery (case %#)',
    async (field, value) => {
      await expect(submit({ [field]: value })).rejects.toMatchObject({
        type: 'AstroActionInputError',
        status: 400,
        fields: { [field]: expect.any(Array) },
      })
      expect(providerSend).not.toHaveBeenCalled()
    },
  )

  it('accepts minimum lengths after trimming and normalizing', async () => {
    await expect(
      submit({ name: '  Jo ', message: ' 1234567890\r\n' }),
    ).resolves.toEqual({ success: true })
    expect(providerSend).toHaveBeenCalledOnce()
  })

  it('preserves the full message and address at the maximum lengths', async () => {
    const name = 'N'.repeat(100)
    const email = address(57)
    const message = 'M'.repeat(5000)
    expect(email).toHaveLength(254)
    await expect(submit({ name, email, message })).resolves.toEqual({
      success: true,
    })
    expect(providerSend.mock.calls[0][0]).toMatchObject({
      replyTo: email,
      subject: `[CliffRise] New message from ${name}`,
      html: expect.stringContaining(message),
    })
  })
})

describe('contact email content', () => {
  it('normalizes the subject and escapes HTML while preserving paragraph breaks and Unicode', async () => {
    const result = await submit({
      name: '  Мая\r\n\t<Lee>\u0007  ',
      email: "  o'neil+shop@example.com  ",
      message: '  Здравейте & <b>hello</b>\u0007\r\n\r\nLine 2\nLine 3  ',
    })
    expect(result).toEqual({ success: true })
    expect(providerSend).toHaveBeenCalledExactlyOnceWith({
      from: 'owner@example.com',
      to: 'owner@example.com',
      bcc: ['copy@example.com'],
      replyTo: "o'neil+shop@example.com",
      subject: '[CliffRise] New message from Мая &lt;Lee&gt;',
      html: expect.any(String),
    })
    const { html } = providerSend.mock.calls[0][0]
    expect(html).toContain('<strong>Name:</strong> Мая &lt;Lee&gt;')
    expect(html).toContain(
      '<strong>Email:</strong> o&#x27;neil+shop@example.com',
    )
    expect(html).toContain(
      'Здравейте &amp; &lt;b&gt;hello&lt;&#x2F;b&gt;<br><br>Line 2<br>Line 3',
    )
    expect(html).not.toContain('<b>hello</b>')
  })

  it('omits BCC when the owner has no copy address configured', async () => {
    config.bcc = undefined
    await submit()
    expect(providerSend.mock.calls[0][0]).not.toHaveProperty('bcc')
  })
})

describe('contact delivery failures', () => {
  const publicError = {
    code: 'INTERNAL_SERVER_ERROR',
    status: 500,
    message: 'Failed to send message.',
  }

  it.each([
    ['provider error', 'Mailbox unavailable for alex@example.com'],
    ['network failure', 'Request timed out with re_local_fixture'],
    ['non-Error rejection', 'Unknown error'],
  ])(
    'reports a generic action error for a %s and allows a retry',
    async (kind, detail) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      if (kind === 'provider error') {
        providerSend.mockResolvedValueOnce({
          data: null,
          error: { message: detail },
        })
      } else {
        providerSend.mockRejectedValueOnce(
          kind === 'network failure'
            ? new Error(detail)
            : 'unrecognized response',
        )
      }

      await expect(submit()).rejects.toMatchObject(publicError)
      expect(providerSend).toHaveBeenCalledOnce()
      expect(log).toHaveBeenCalledExactlyOnceWith('Contact email send error:', {
        category: 'email_transient',
        messageLength: valid.message.length,
      })
      await expect(submit()).resolves.toEqual({ success: true })
      expect(providerSend).toHaveBeenCalledTimes(2)
    },
  )

  it('logs a permanent rejection without the provider message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    providerSend.mockResolvedValueOnce({
      data: null,
      error: { statusCode: 422, message: 'Invalid address alex@example.com' },
    })

    await expect(submit()).rejects.toMatchObject(publicError)
    expect(log).toHaveBeenCalledExactlyOnceWith('Contact email send error:', {
      category: 'email_permanent',
      messageLength: valid.message.length,
    })
  })

  it('turns an unexpected service rejection into an Astro error without exposing details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Private provider details')
    const send = vi.fn().mockRejectedValue(error)
    emailService.set({ send })
    const attempt = submit()
    await expect(attempt).rejects.toBeInstanceOf(ActionError)
    await expect(attempt).rejects.toMatchObject(publicError)
    expect(log).toHaveBeenCalledExactlyOnceWith('Contact email send error:', {
      category: 'unexpected',
      messageLength: valid.message.length,
    })
    expect(send).toHaveBeenCalledOnce()
  })
})
