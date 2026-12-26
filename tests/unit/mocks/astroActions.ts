import { vi } from 'vitest'

export class ActionError extends Error {
  type = 'AstroActionError'
  code: string
  status: number

  constructor({
    message,
    code,
  }: {
    message?: string
    code: string
    stack?: string
  }) {
    super(message)
    this.code = code
    this.status = 500
  }
}

export const actions = {
  addToCart: vi.fn(),
  getCart: vi.fn(),
  updateQuantity: vi.fn(),
  removeFromCart: vi.fn(),
}
