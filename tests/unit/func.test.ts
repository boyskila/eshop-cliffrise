import { describe, expect, it } from 'vitest'
import {
  escapeHtml,
  formatPriceWithBgn,
  isPresent,
  isString,
  sanitizeInput,
  sanitizeMessage,
} from '../../src/utils/func'

describe('shared utility helpers', () => {
  it('escapes HTML and sanitizes names and messages', () => {
    expect(escapeHtml('<b>name</b>')).toContain('&lt;b&gt;')
    expect(sanitizeInput('\u0000  Jane\n Doe  ')).toBe('Jane Doe')
    expect(sanitizeMessage('hello\u0000\r\nworld')).toBe('hello\nworld')
  })

  it('distinguishes present values and strings', () => {
    expect(isPresent(0)).toBe(true)
    expect(isPresent(undefined)).toBe(false)
    expect(isString('value')).toBe(true)
    expect(isString(12)).toBe(false)
  })

  it('formats the BGN alternative when a BGN amount is provided', () => {
    const formattedPrices = formatPriceWithBgn(12.99, 'en', 25.38)

    expect(formattedPrices).toHaveLength(2)
    expect(formattedPrices[0]).toContain('12.99')
    expect(formattedPrices[1]).toContain('25.38')
  })
})
