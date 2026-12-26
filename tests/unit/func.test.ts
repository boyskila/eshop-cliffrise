import { describe, expect, it } from 'vitest'
import {
  escapeHtml,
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
})
