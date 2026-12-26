import type { CartItem } from '../../src/actions/cart'

export const createCartItem = (
  overrides: Partial<CartItem> = {},
): CartItem => ({
  id: '1',
  image: '/images/chunky-chalk.jpg',
  name: 'Chunky Chalk',
  description: 'Climbing chalk',
  images: [],
  price: 10,
  weight: 0.5,
  kind: [],
  href: '/en/products/1/',
  quantity: 1,
  ...overrides,
})
