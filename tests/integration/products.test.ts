import type Stripe from 'stripe'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PRODUCT_IMAGES, resolveProductImage } from '@data/productImages'
import { mapStripeProductToProduct } from '@data/productMapper'
import {
  parseProductCatalogMetadata,
  parseProductLocaleMetadata,
} from '@data/productMetadata'
import { loadBuildProducts, loadProducts } from '@data/products'

const { list, mode } = vi.hoisted(() => ({
  list: vi.fn(),
  mode: { test: false },
}))
vi.mock('@services/stripe', () => ({
  getStripe: () => ({ products: { list } }),
}))
vi.mock('@utils/func', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@utils/func')>()),
  get isTestMode() {
    return mode.test
  },
}))

const metadata = {
  en: JSON.stringify({
    name: 'Chalk',
    description: 'Climbing chalk',
    productPageTitle: 'Climbing chalk | CliffRise',
    kindTitle: 'Size',
    kind: [
      { name: 'Small', image: 'irl1' },
      { name: 'Large', inStock: false },
    ],
  }),
  bg: JSON.stringify({ name: 'Магнезий', description: null }),
  slug: 'chalk',
  weight: '0.25',
  bgn_price: '25.40',
  'image-folder': 'dry-chalk/',
  'main-image': 'irl1',
  images: JSON.stringify(['irl1.webp', 'irl2']),
  'carousel-order': '2',
  'out-of-stock': 'true',
}

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: 'prod_chalk',
    metadata,
    default_price: { currency: 'eur', unit_amount: 1299 },
    ...overrides,
  } as unknown as Stripe.Product
}

const image = (path: string) =>
  PRODUCT_IMAGES[`/src/assets/images/products/dry-chalk/${path}.webp`].default

beforeEach(() => {
  mode.test = false
  list.mockReset()
})

describe('Stripe product mapping', () => {
  it('reports the requested asset and locale when neither image exists', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    expect(resolveProductImage('missing/hover', 'en')).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(
      'Image not found: missing/hover (locale: en)',
    )
  })

  it('maps prices, variant availability, localized URLs and image fallbacks', () => {
    const mapped = mapStripeProductToProduct(product(), 'en')
    expect(mapped).toMatchObject({
      id: 'prod_chalk',
      href: '/en/products/chalk/',
      slug: 'chalk',
      name: 'Chalk',
      description: 'Climbing chalk',
      productPageTitle: 'Climbing chalk | CliffRise',
      kindTitle: 'Size',
      price: 12.99,
      priceBgn: 25.4,
      weight: 0.25,
      carouselOrder: 2,
      outOfStock: true,
      image: image('en/irl1'),
      hoverImage: image('en/hover'),
      images: [image('en/irl1'), image('irl2')],
      kind: [
        { name: 'Small', image: image('en/irl1'), inStock: true },
        { name: 'Large', image: undefined, inStock: false },
      ],
    })
  })

  it('defaults missing localized descriptions and variants without changing the catalog', () => {
    const mapped = mapStripeProductToProduct(product(), 'bg')
    expect(mapped).toMatchObject({
      name: 'Магнезий',
      description: '',
      kind: [],
      href: '/bg/products/chalk/',
      image: image('irl1'),
      hoverImage: image('hover'),
      price: 12.99,
    })
    expect(
      resolveProductImage('/src/assets/images/products/dry-chalk/irl1.webp'),
    ).toBe(image('irl1'))
  })

  it.each([
    undefined,
    null,
    'price_unexpanded',
    { deleted: true },
    { unit_amount: null },
  ])(
    'reports the product ID for a missing or unexpanded price (%j)',
    (default_price) => {
      expect(() =>
        mapStripeProductToProduct(product({ default_price }), 'en'),
      ).toThrow(/Missing expanded Stripe price.*prod_chalk/)
    },
  )

  it.each([
    { currency: 'eur', unit_amount: undefined },
    { currency: 'eur', unit_amount: -1 },
    { currency: 'eur', unit_amount: 123.5 },
    { currency: 'usd', unit_amount: 1299 },
  ])('does not publish an invalid price as euros (%j)', (default_price) => {
    expect(() =>
      mapStripeProductToProduct(product({ default_price }), 'en'),
    ).toThrow(/prod_chalk/)
  })

  it('allows a zero-price product', () => {
    const free = product({ default_price: { currency: 'eur', unit_amount: 0 } })
    expect(mapStripeProductToProduct(free, 'en').price).toBe(0)
  })
})

describe('catalog metadata validation', () => {
  it('treats a blank carousel order as unranked and retains an explicit zero', () => {
    expect(
      parseProductCatalogMetadata({ ...metadata, 'carousel-order': ' ' })
        .carouselOrder,
    ).toBeUndefined()
    expect(
      parseProductCatalogMetadata({ ...metadata, 'carousel-order': '0' })
        .carouselOrder,
    ).toBe(0)
  })

  it.each([
    [{}, /Missing localized product metadata for "en"/],
    [{ en: '{' }, /not valid JSON/],
    [{ en: '{"name":""}' }, /invalid shape/],
    [
      { en: '{"name":"Tape","kind":[{"name":"S","inStock":"false"}]}' },
      /invalid shape/,
    ],
  ] as const)(
    'rejects missing or malformed localized fields (case %#)',
    (fields, reason) => {
      expect(() => parseProductLocaleMetadata(fields, 'en')).toThrow(reason)
    },
  )

  it.each([
    { weight: '0' },
    { weight: 'heavy' },
    { slug: '' },
    { 'main-image': '' },
    { bgn_price: '-5' },
    { 'carousel-order': 'first' },
  ])('rejects invalid catalog values %j', (fields) => {
    expect(() =>
      parseProductCatalogMetadata({ ...metadata, ...fields }),
    ).toThrow(/Product catalog metadata is invalid/)
  })

  it.each([
    ['[bad', /not valid JSON/],
    ['[""]', /invalid shape/],
    ['{}', /invalid shape/],
  ] as const)('rejects malformed image lists %s', (images, reason) => {
    expect(() => parseProductCatalogMetadata({ ...metadata, images })).toThrow(
      reason,
    )
  })

  it('defaults optional stock, order and BGN fields for a minimal catalog record', () => {
    expect(
      parseProductCatalogMetadata({
        slug: 'tape',
        'main-image': 'front',
        'image-folder': 'tape/',
        images: '[]',
        weight: '0.1',
      }),
    ).toMatchObject({
      images: [],
      outOfStock: false,
      bgnPrice: undefined,
      carouselOrder: undefined,
    })
  })
})

describe('catalog loading', () => {
  it('shares one paginated build request across locales and refreshes the runtime catalog', async () => {
    list.mockImplementation(async function* () {
      yield product()
      yield product({
        id: 'prod_second',
        metadata: { ...metadata, slug: 'second' },
      })
    })
    const [en, bg] = await Promise.all([
      loadBuildProducts('en'),
      loadBuildProducts('bg'),
    ])
    expect(list).toHaveBeenCalledExactlyOnceWith({
      active: true,
      limit: 100,
      expand: ['data.default_price'],
    })
    expect(en.map(({ href }) => href)).toEqual([
      '/en/products/chalk/',
      '/en/products/second/',
    ])
    expect(bg[0].name).toBe('Магнезий')
    expect(bg[1].href).toBe('/bg/products/second/')
    list.mockReturnValueOnce([])
    expect(await loadProducts('en')).toEqual([])
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('propagates a catalog outage instead of returning an empty shop', async () => {
    list.mockImplementation(async function* () {
      yield product()
      throw new Error('Stripe unavailable')
    })
    await expect(loadProducts('en')).rejects.toThrow('Stripe unavailable')
  })

  it('uses the localized test catalog without contacting Stripe in test mode', async () => {
    mode.test = true
    expect((await loadBuildProducts('bg'))[0].name).toBe(
      'Сух магнезий на бучка',
    )
    expect((await loadProducts('en'))[0].name).toBe('Chunky Chalk')
    expect(list).not.toHaveBeenCalled()
  })
})
