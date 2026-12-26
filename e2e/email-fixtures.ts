import { randomUUID } from 'node:crypto'
import { expect, test as base, type APIRequestContext } from '@playwright/test'

export { expect }

// Playwright applies this option to both page requests and the request fixture.
// Each attempt, including repeats and retries, gets its own unpredictable ID.
export const test = base.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders, baseURL }, use) => {
    const headers = { ...extraHTTPHeaders, 'x-test-inbox': randomUUID() }
    try {
      await use(headers)
    } finally {
      // The request fixture has already been disposed at this point.
      const response = await fetch(
        new URL('/api/test/delete-emails/', baseURL),
        {
          headers,
        },
      )
      expect(response.status).toBe(200)
    }
  },
})

export const readInbox = async (client: APIRequestContext) => {
  const response = await client.get('/api/test/sent-emails/')
  expect(response.status()).toBe(200)
  return (await response.json()).emails
}

// Both senders await delivery before responding.
export const singleEmail = async (client: APIRequestContext) => {
  const emails = await readInbox(client)
  expect(emails).toHaveLength(1)
  return emails[0]
}
