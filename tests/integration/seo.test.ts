import type { APIContext } from 'astro'
import { createContext } from 'astro/middleware'
import { DEFAULT_LANG } from '@constants'
import { describe, expect, it } from 'vitest'
import { onRequest } from '../../src/middleware'
import { getCanonicalUrl, getLocalizedAlternates } from '@utils/siteUrls'
import {
  buildBaseSchemaGraph,
  buildSchemaDocument,
  ensureTrailingSlash,
  getProductId,
  getWebPageId,
  normalizeSchemaNodes,
} from '@utils/schema'
import { GET as robots } from '../../src/pages/robots.txt'

const origin = 'https://cliffrise.com'

describe('localized SEO destinations', () => {
  it.each([
    ['BG', 'bg'],
    ['US', 'en'],
  ] as const)(
    'keeps the redirect on the request origin and resolves the advertised %s alternate',
    async (country, lang) => {
      const request = new Request(
        'https://preview.example.com/products/chalk.v2/?ref=shop',
        {
          headers: { 'CF-IPCountry': country },
        },
      )
      const context = createContext({ request, defaultLocale: DEFAULT_LANG })
      const next = async () => new Response('product page')
      const response = await onRequest(context, next)
      expect(response?.status).toBe(307)
      const target = new URL(response?.headers.get('location') ?? '')
      expect(target.origin).toBe(context.url.origin)
      expect(target.search).toBe('?ref=shop')
      const links = getLocalizedAlternates(context.url.pathname)
      const alternate = links.find((link) => link.lang === lang)
      expect(getCanonicalUrl(target).href).toBe(alternate?.href.href)

      // A visitor following an explicit alternate must not be sent back
      // to the country-selected language.
      for (const link of links) {
        const direct = createContext({
          defaultLocale: DEFAULT_LANG,
          request: new Request(link.href, { headers: request.headers }),
        })
        const page = await onRequest(direct, next)
        expect(await page?.text()).toBe('product page')
      }
    },
  )

  it.each(['robots.txt', 'sitemap-index.xml', 'sitemap-0.xml'])(
    'preserves cache headers on %s for crawlers',
    async (path) => {
      const request = new Request(origin + '/' + path, { method: 'HEAD' })
      const cached = new Response(null, {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      })
      const response = await onRequest(
        createContext({ request, defaultLocale: DEFAULT_LANG }),
        async () => cached,
      )
      expect(response).toBe(cached)
      expect(response?.headers.get('cache-control')).toBe(
        'public, max-age=3600',
      )
      expect(response?.headers.has('vary')).toBe(false)
    },
  )
})

describe('structured data', () => {
  it('generates stable page and product IDs and keeps fragments after the slash', () => {
    const url = new URL('/en/products/chalk', origin)
    expect(getWebPageId(url)).toBe(origin + '/en/products/chalk/')
    expect(getProductId(url)).toBe(origin + '/en/products/chalk/#product')
    expect(ensureTrailingSlash(origin + '/en#contact-us')).toBe(
      origin + '/en/#contact-us',
    )
    expect(ensureTrailingSlash(origin + '/en/#contact-us')).toBe(
      origin + '/en/#contact-us',
    )
  })

  it('flattens nested graphs and removes duplicate contexts without changing the source', () => {
    const product = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Chalk',
    }
    const event = { '@type': 'Event', name: 'Meetup' }
    const nodes = normalizeSchemaNodes({
      '@graph': [null, 42, [], product, { '@graph': [event] }],
    })
    expect(buildSchemaDocument(nodes)).toEqual({
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'Product', name: 'Chalk' }, event],
    })
    expect(product['@context']).toBe('https://schema.org')
    expect(normalizeSchemaNodes(undefined)).toEqual([])
  })

  it.each([
    ['en', 'en-US'],
    ['bg', 'bg-BG'],
  ] as const)(
    'builds linked organization, site and page data for %s',
    (lang, inLanguage) => {
      const home = `${origin}/${lang}/`
      const canonicalURL = home + 'products/'
      const [organization, website, page] = buildBaseSchemaGraph({
        baseUrl: new URL('/', origin),
        lang,
        canonicalURL,
        pageTitle: 'Shop',
        pageDescription: 'Climbing equipment',
        websiteDescription: 'CliffRise shop',
        image: lang === 'en' ? { src: '/chalk.webp', alt: 'Chalk' } : undefined,
      })
      expect(organization).toMatchObject({
        '@type': 'Organization',
        '@id': origin + '/',
        logo: { '@id': origin + '/logos/cliffrise.svg' },
        image: { '@id': origin + '/logos/cliffrise.svg' },
        contactPoint: { url: home + '#contact-us' },
        founder: [
          { url: home + 'people/boyko-lalov/' },
          { url: home + 'people/alex-ianev/' },
        ],
      })
      expect(website).toMatchObject({
        '@type': 'WebSite',
        inLanguage,
        description: 'CliffRise shop',
        publisher: { url: organization['@id'] },
      })
      expect(page).toMatchObject({
        '@type': 'WebPage',
        '@id': canonicalURL,
        url: canonicalURL,
        inLanguage,
        name: 'Shop',
        description: 'Climbing equipment',
        about: { '@id': home + '#about-us' },
        isPartOf: { url: website.url },
        publisher: website.publisher,
      })
      if (lang === 'en') {
        expect(page.primaryImageOfPage).toEqual({
          '@type': 'ImageObject',
          url: origin + '/chalk.webp',
          caption: 'Chalk',
        })
      } else {
        expect(page).not.toHaveProperty('primaryImageOfPage')
      }
    },
  )
})

it('publishes the canonical sitemap and excludes checkout and cart paths from crawling', async () => {
  const response = await robots({} as APIContext)
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('text/plain')
  const lines = (await response.text()).split('\n')
  expect(lines).toContain('Sitemap: https://cliffrise.com/sitemap-index.xml')
  for (const prefix of ['', '/en', '/bg']) {
    expect(lines).toContain(`Disallow: ${prefix}/checkout/`)
    expect(lines).toContain(`Disallow: ${prefix}/cart/`)
  }
})
