import { describe, expect, it, vi } from 'vitest'
import { getImage } from 'astro:assets'
import { PRODUCT_CARD_IMAGE_SIZES, PRODUCT_IMAGE_SIZES } from '@constants'
import {
  prepareProductCards,
  prepareProductGalleryImages,
  prepareProductKinds,
  prepareProductMainImage,
} from '@utils/image'
import { createCartItem } from './cartHelpers'

vi.mock('astro:assets', () => ({
  getImage: vi.fn(async ({ width }: { width?: number }) => ({
    src: width ? '/thumbnail.webp' : '/responsive.webp',
    srcSet: { attribute: '/small.webp 400w, /large.webp 800w' },
  })),
}))

const localImage = {
  src: '/original.webp',
  width: 1200,
  height: 900,
  format: 'webp',
} as const

describe('product image preparation', () => {
  it('preserves gallery order and uses separate thumbnails for imported images', async () => {
    const url = 'https://images.example.com/product.webp'
    const gallery = await prepareProductGalleryImages([localImage, url])
    expect(getImage).toHaveBeenCalledTimes(2)
    expect(getImage).toHaveBeenCalledWith({
      src: localImage,
      width: 56,
      height: 56,
      format: 'webp',
      quality: 80,
    })
    expect(gallery).toEqual([
      {
        thumbnail: { src: '/thumbnail.webp' },
        full: {
          src: '/responsive.webp',
          srcSet: '/small.webp 400w, /large.webp 800w',
          sizes: PRODUCT_IMAGE_SIZES,
        },
      },
      {
        thumbnail: { src: url },
        full: { src: url, sizes: PRODUCT_IMAGE_SIZES },
      },
    ])
    expect(await prepareProductMainImage(localImage)).toEqual(gallery[0].full)
  })

  it('orders ranked cards first and keeps optional hover images with their products', async () => {
    const cards = await prepareProductCards([
      createCartItem({ id: 'unranked' }),
      createCartItem({ id: 'second', carouselOrder: 2 }),
      createCartItem({
        id: 'first',
        carouselOrder: 0,
        hoverImage: '/hover.webp',
      }),
      createCartItem({ id: 'last' }),
    ])
    expect(cards.map(({ id }) => id)).toEqual([
      'first',
      'second',
      'unranked',
      'last',
    ])
    expect(cards[0].hoverImage).toEqual({
      src: '/hover.webp',
      sizes: PRODUCT_CARD_IMAGE_SIZES,
    })
    expect(cards[1].hoverImage).toBeUndefined()
    expect(getImage).not.toHaveBeenCalled()
  })

  it('retains the stock state and name of variants with and without images', async () => {
    const variants = await prepareProductKinds([
      { name: 'S', inStock: false, image: '/small.webp' },
      { name: 'M', inStock: true },
    ])
    expect(variants).toEqual([
      {
        name: 'S',
        inStock: false,
        image: { src: '/small.webp', sizes: PRODUCT_IMAGE_SIZES },
      },
      { name: 'M', inStock: true, image: undefined },
    ])
  })
})
