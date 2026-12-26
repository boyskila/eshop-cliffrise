import type { APIContext } from 'astro'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mode } = vi.hoisted(() => ({
  mode: { test: true },
}))

vi.mock('@utils/func', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@utils/func')>()),
  get isTestMode() {
    return mode.test
  },
}))

import { fakeEmailService, deleteInbox } from '@services/email/FakeEmailService'
import { GET as getSentEmails } from '../../src/pages/api/test/sent-emails'
import { GET as clearSentEmailsRoute } from '../../src/pages/api/test/delete-emails'

const context = (id?: string) =>
  ({
    request: new Request('http://localhost/', {
      headers: id === undefined ? {} : { 'x-test-inbox': id },
    }),
  }) as APIContext

describe('Fake email routes restricted to test mode', () => {
  beforeEach(() => {
    mode.test = true
  })

  it.each([undefined, '', 'not-a-uuid'])(
    'rejects reads and deletes with invalid inbox %s',
    async (id) => {
      expect((await getSentEmails(context(id))).status).toBe(400)
      expect((await clearSentEmailsRoute(context(id))).status).toBe(400)
    },
  )

  it('only exposes and removes stored messages in test mode', async ({
    onTestFinished,
  }) => {
    const id = crypto.randomUUID()
    onTestFinished(() => {
      deleteInbox(id)
    })
    const ctx = context(id)
    const message = {
      from: 'test@example.com',
      to: 'recipient@example.com',
      subject: 'Test email',
      html: '<p>Hello</p>',
    }
    await fakeEmailService(ctx.request).send(message)

    mode.test = false
    expect((await getSentEmails(ctx)).status).toBe(404)
    expect((await clearSentEmailsRoute(ctx)).status).toBe(404)

    mode.test = true
    const response = await getSentEmails(ctx)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ emails: [message] })
    expect((await clearSentEmailsRoute(ctx)).status).toBe(200)
    expect(await (await getSentEmails(ctx)).json()).toEqual({ emails: [] })
  })
})
