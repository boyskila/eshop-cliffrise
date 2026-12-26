import { randomUUID } from 'node:crypto'
import { test, expect, type APIRequestContext } from '@playwright/test'
import { readInbox } from '../email-fixtures'
import { submitContactAction } from './helpers'

test('concurrent senders can only read and clear their own inbox', async ({
  playwright,
  request,
}) => {
  const clients = await Promise.all(
    ['Alice', 'Bob'].map(async (name) => ({
      name,
      client: await playwright.request.newContext({
        extraHTTPHeaders: { 'x-test-inbox': randomUUID() },
      }),
    })),
  )
  const [alice, bob] = clients
  const clear = async (client: APIRequestContext) => {
    const response = await client.get('/api/test/delete-emails/')
    expect(response.status()).toBe(200)
  }
  try {
    await Promise.all(
      clients.map(async ({ name, client }) => {
        const response = await submitContactAction(client, {
          name,
          email: 'same@example.com',
          message: 'A question about climbing chalk',
        })
        expect(response.status()).toBe(200)
      }),
    )
    for (const { name, client } of clients) {
      expect(await readInbox(client)).toMatchObject([
        { subject: `[CliffRise] New message from ${name}` },
      ])
    }
    expect((await request.get('/api/test/sent-emails/')).status()).toBe(400)
    expect((await request.get('/api/test/delete-emails/')).status()).toBe(400)
    const retained = await readInbox(bob.client)
    expect(retained).toHaveLength(1)
    await clear(alice.client)
    expect(await readInbox(alice.client)).toEqual([])
    expect(await readInbox(bob.client)).toEqual(retained)
  } finally {
    await Promise.all(
      clients.map(async ({ client }) => {
        try {
          await clear(client)
        } finally {
          await client.dispose()
        }
      }),
    )
  }
})
