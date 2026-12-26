import type { APIContext } from 'astro'
import { describe, expect, it, vi } from 'vitest'
import { onRequest } from '../../src/middleware'

const origin = 'https://shop.example.com'

async function route(path: string, method = 'GET', country?: string) {
  const url = new URL(path, origin)
  const request = new Request(url, {
    method,
    headers: country === undefined ? {} : { 'CF-IPCountry': country },
  })
  const next = vi.fn(async () => new Response(null, { status: 204 }))
  const redirect = vi.fn(
    (location: string, status: number) =>
      new Response(null, { status, headers: { Location: location } }),
  )
  const response = await onRequest(
    { url, request, redirect } as unknown as APIContext,
    next,
  )
  return { next, redirect, response, url }
}

describe('locale middleware', () => {
  it.each([
    ['GET', '/', undefined, '/en/'],
    ['GET', '/', 'BG', '/bg/'],
    [
      'HEAD',
      '/products/tape?ref=a%20b&ref=c',
      ' bg ',
      '/bg/products/tape/?ref=a%20b&ref=c',
    ],
    ['GET', '/products/chalk.v2/', 'US', '/en/products/chalk.v2/'],
    ['GET', '/english/', 'XX', '/en/english/'],
    ['GET', '/apiary/', 'BG', '/bg/apiary/'],
  ] as const)(
    'redirects %s %s for country %s once without caching',
    async (method, path, country, target) => {
      const { response, next, redirect, url } = await route(
        path,
        method,
        country,
      )
      expect(redirect).toHaveBeenCalledExactlyOnceWith(origin + target, 307)
      expect(response?.status).toBe(307)
      expect(response?.headers.get('location')).toBe(origin + target)
      expect(response?.headers.get('cache-control')).toBe('no-store')
      expect(response?.headers.get('vary')).toBe('CF-IPCountry')
      expect(next).not.toHaveBeenCalled()
      expect(url.href).toBe(origin + path)
    },
  )

  it.each([
    ['GET', '/en'],
    ['GET', '/en/products/'],
    ['HEAD', '/bg/'],
    ['GET', '/404'],
    ['GET', '/404/'],
    ['GET', '/api'],
    ['GET', '/api/offices/'],
    ['GET', '/_astro/app.js'],
    ['GET', '/_actions/getCart/'],
    ['GET', '/robots.txt'],
    ['HEAD', '/sitemap-index.xml'],
    ['GET', '/photos/chalk.WEBP?width=320'],
    ['POST', '/contact/'],
    ['PUT', '/products/'],
    ['OPTIONS', '/'],
  ])('passes %s %s through unchanged', async (method, path) => {
    const { next, redirect, response } = await route(path, method, 'BG')
    expect(next).toHaveBeenCalledOnce()
    expect(redirect).not.toHaveBeenCalled()
    expect(response?.status).toBe(204)
    expect(response?.headers.has('vary')).toBe(false)
  })
})
