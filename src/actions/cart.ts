import { defineAction } from 'astro:actions'
import { z } from 'astro/zod'
import { SUPPORTED_LANGS } from '@constants'
import { getProducts } from '@data/products'
import type { Locale, Product } from '@types'
import { getLang } from '@utils/i18'
import { renderSizedImage } from '@utils/image'

export type CartItem = Omit<Product, 'image'> & {
  image: string
  quantity: number
  metadata?: Record<string, string>
}

async function checkAvailability(
  productId: string,
  lang: Locale,
  kind?: string,
) {
  const product = (await getProducts(lang)).find((p) => p.id === productId)
  if (!product) {
    return { fields: { productId: ['Product not found'] } }
  }
  if (product.outOfStock) {
    return { fields: { productId: ['Product is out of stock'] } }
  }
  if (product.kind.length && !kind) {
    return { fields: { kind: ['Select a kind'] } }
  }
  const selectedKind = product.kind.find((option) => option.name === kind)
  if (kind !== undefined && !selectedKind) {
    return { fields: { kind: ['Unknown kind'] } }
  }
  if (selectedKind && !selectedKind.inStock) {
    return { fields: { kind: ['Kind is out of stock'] } }
  }
  return { product, selectedKind }
}

export const cart = {
  addToCart: defineAction({
    input: z.object({
      productId: z.string(),
      lang: z.enum(SUPPORTED_LANGS),
      kind: z.string().optional(),
      quantity: z.int().positive().default(1),
    }),
    handler: async ({ productId, lang, kind, quantity }, context) => {
      const selection = await checkAvailability(productId, lang, kind)
      if (selection.fields) {
        return { fields: selection.fields }
      }
      const { product, selectedKind } = selection
      const cart = (await context.session?.get('cart')) ?? []
      const cartItemId = kind ? `${productId}:${kind}` : productId
      const existingItem = cart.find((cartItem) => cartItem.id === cartItemId)

      if (existingItem) {
        const next = cart.map((cartItem) => {
          return cartItem.id === cartItemId
            ? { ...cartItem, quantity: cartItem.quantity + quantity }
            : cartItem
        })

        context.session?.set('cart', next)
        return { cart: next, addedItem: existingItem }
      }
      const rawImage = selectedKind?.image ?? product.image
      const cartImage = (
        await renderSizedImage(rawImage, {
          width: 160,
          height: 160,
        })
      ).src
      const nextItem = {
        ...product,
        id: cartItemId,
        name: selectedKind
          ? `${product.name} (${selectedKind.name})`
          : product.name,
        image: cartImage,
        metadata: kind ? { kind, productId } : undefined,
        quantity,
      }
      const next = [...cart, nextItem]
      context.session?.set('cart', next)
      return { cart: next, addedItem: nextItem }
    },
  }),
  getCartCount: defineAction({
    handler: async (_, { session }) => {
      const cart = (await session?.get('cart')) ?? []
      return { count: cart.reduce((sum, i) => sum + i.quantity, 0) }
    },
  }),
  getCart: defineAction({
    handler: async (_, { session }) => {
      return (await session?.get('cart')) ?? []
    },
  }),
  removeFromCart: defineAction({
    input: z.object({ productId: z.string() }),
    handler: async ({ productId }, { session }) => {
      const cart = (await session?.get('cart')) ?? []
      const nextCart = cart.filter((item) => item.id !== productId)
      session?.set('cart', nextCart)
      return nextCart
    },
  }),
  updateQuantity: defineAction({
    input: z.object({ productId: z.string(), quantity: z.int() }),
    handler: async ({ productId, quantity }, { session }) => {
      const cart = (await session?.get('cart')) ?? []
      if (quantity < 1) {
        return cart
      }
      const item = cart.find((line) => line.id === productId)
      if (!item || quantity === item.quantity) {
        return cart
      }
      if (quantity > item.quantity) {
        // Variant names follow the original product URL's locale, even after a language switch.
        const lang = getLang({ lang: item.href.split('/')[1] })
        const selection = await checkAvailability(
          item.metadata?.productId ?? item.id,
          lang,
          item.metadata?.kind,
        )
        if (selection.fields) {
          return cart
        }
      }
      const nextCart = cart.map((line) =>
        line.id === productId ? { ...line, quantity } : line,
      )
      session?.set('cart', nextCart)
      return nextCart
    },
  }),
}
