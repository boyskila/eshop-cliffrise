import { describe, expect, it } from 'vitest'
import {
  getCanonicalSiteUrl,
  getCanonicalUrl,
  getLocalizedAlternates,
  getLocalizedPathname,
  normalizeSiteUrl,
} from '@utils/siteUrls'

const origin = 'https://cliffrise.com'

describe('site and canonical URLs', () => {
  it('normalizes the public domain but preserves a local callback origin', () => {
    const url = new URL('http://www.cliffrise.com/products/?ref=ad#top')
    expect(normalizeSiteUrl(url).href).toBe(origin + '/')
    expect(url.href).toBe('http://www.cliffrise.com/products/?ref=ad#top')
    expect(normalizeSiteUrl('http://localhost:4321/path?q=1').href).toBe(
      'http://localhost:4321/',
    )
    expect(getCanonicalSiteUrl().href).toBe(origin + '/')
  })

  it.each([
    ['/', '/'],
    ['/bg', '/bg/'],
    ['/en/products/chalk.v2', '/en/products/chalk.v2/'],
    ['en/products/guide', '/en/products/guide/'],
    ['http://localhost:4321/en/products/?ref=menu#items', '/en/products/'],
    [
      'https://www.cliffrise.com/bg/products/chalk.v2/',
      '/bg/products/chalk.v2/',
    ],
    ['/logos/cliffrise.svg?version=1', '/logos/cliffrise.svg'],
    ['/sitemap-index.xml', '/sitemap-index.xml'],
  ])('canonicalizes %s and stays stable on a second pass', (input, path) => {
    const url = getCanonicalUrl(input)
    expect(url.href).toBe(origin + path)
    expect(getCanonicalUrl(url).href).toBe(url.href)
  })
})

describe('localized SEO links', () => {
  it.each([
    ['/en/', '/bg/'],
    ['/en/products/guide', '/bg/products/guide/'],
    ['/products//guide/', '/bg/products/guide/'],
    ['/english/products/', '/bg/english/products/'],
    ['/en/files/guide.pdf', '/bg/files/guide.pdf'],
  ])('replaces only an exact locale prefix in %s', (path, expected) => {
    expect(getLocalizedPathname(path, 'bg')).toBe(expected)
  })

  it('keeps canonical and alternate links reciprocal for dotted product slugs', () => {
    const en = origin + '/en/products/chalk.v2/'
    const bg = origin + '/bg/products/chalk.v2/'
    for (const path of ['/en/products/chalk.v2/', '/bg/products/chalk.v2/']) {
      const links = getLocalizedAlternates(path)
      expect(links.map(({ lang, href }) => [lang, href.href])).toEqual([
        ['en', en],
        ['bg', bg],
        ['x-default', en],
      ])
    }
  })

  it('uses the root for homepage x-default and an available language for other pages', () => {
    expect(
      getLocalizedAlternates('/bg/').map(({ href }) => href.pathname),
    ).toEqual(['/en/', '/bg/', '/'])
    expect(
      getLocalizedAlternates('/privacy/', ['bg']).map(({ lang, href }) => [
        lang,
        href.pathname,
      ]),
    ).toEqual([
      ['bg', '/bg/privacy/'],
      ['x-default', '/bg/privacy/'],
    ])
    expect(getLocalizedAlternates('/privacy/', [])).toEqual([])
  })
})
