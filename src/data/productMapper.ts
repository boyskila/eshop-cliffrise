import { getRelativeLocaleUrl } from 'astro:i18n'
import type Stripe from 'stripe'
import type { Locale, Product } from '@types'
import { isString } from '@utils/func'
import {
  parseProductCatalogMetadata,
  parseProductLocaleMetadata,
} from './productMetadata'
import { resolveProductImage } from './productImages'

const getStripeProductPrice = (
  defaultPrice: string | Stripe.Price | Stripe.DeletedPrice | null | undefined,
  productId: string,
) => {
  if (
    !defaultPrice ||
    isString(defaultPrice) ||
    defaultPrice.deleted ||
    defaultPrice.unit_amount == null
  ) {
    throw new Error(`Missing expanded Stripe price for product "${productId}"`)
  }
  const { currency, unit_amount: cents } = defaultPrice
  if (currency !== 'eur' || !Number.isSafeInteger(cents) || cents < 0) {
    throw new Error(
      `Expected non-negative EUR cents for product "${productId}"`,
    )
  }
  return cents / 100
}

export const mapStripeProductToProduct = (
  stripeProduct: Stripe.Product,
  lang: Locale,
): Product => {
  const localizedMetadata = parseProductLocaleMetadata(
    stripeProduct.metadata,
    lang,
  )
  const catalogMetadata = parseProductCatalogMetadata(stripeProduct.metadata)

  return {
    id: stripeProduct.id,
    href: getRelativeLocaleUrl(lang, `products/${catalogMetadata.slug}`),
    slug: catalogMetadata.slug,
    name: localizedMetadata.name,
    description: localizedMetadata.description ?? '',
    kind: localizedMetadata.kind.map((kind) => ({
      name: kind.name,
      image: kind.image
        ? resolveProductImage(
            `${catalogMetadata.imageFolder}${kind.image}`,
            lang,
          )
        : undefined,
      inStock: kind.inStock ?? true,
    })),
    price: getStripeProductPrice(stripeProduct.default_price, stripeProduct.id),
    weight: catalogMetadata.weight,
    image: resolveProductImage(
      `${catalogMetadata.imageFolder}${catalogMetadata.mainImage}`,
      lang,
    ),
    hoverImage: resolveProductImage(
      `${catalogMetadata.imageFolder}hover.webp`,
      lang,
    ),
    images: catalogMetadata.images.map((image) =>
      resolveProductImage(`${catalogMetadata.imageFolder}${image}`, lang),
    ),
    kindTitle: localizedMetadata.kindTitle,
    productPageTitle: localizedMetadata.productPageTitle,
    carouselOrder: catalogMetadata.carouselOrder,
    outOfStock: catalogMetadata.outOfStock,
    priceBgn: catalogMetadata.bgnPrice,
  }
}
