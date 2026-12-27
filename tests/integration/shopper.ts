import type { APIContext } from 'astro'
import { vi } from 'vitest'

// Each shopper gets an independent store. Copy values across the session
// boundary so a mutation without a corresponding set() cannot persist.
export function shopper() {
  const data = new Map<string, unknown>()
  const session = {
    get: async (key: string) => structuredClone(data.get(key)),
    delete: (key: string) => data.delete(key),
    set: vi.fn((key: string, value: unknown) => {
      data.set(key, structuredClone(value))
    }),
  }
  return { session: session as unknown as NonNullable<APIContext['session']> }
}
