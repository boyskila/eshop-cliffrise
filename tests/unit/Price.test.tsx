import { cleanup, render } from '@solidjs/testing-library'
import { afterEach, describe, expect, it } from 'vitest'
import { Price } from '../../src/components/ui/Price'

afterEach(cleanup)

describe('Price', () => {
  it.each([
    ['en', 0, '€0.00'],
    ['bg', 0, '0,00 €'],
    ['en', 0.01, '€0.01'],
    ['bg', 0.01, '0,01 €'],
  ] as const)('formats %s prices of %s EUR', (lang, amount, price) => {
    const { container } = render(() => <Price amount={amount} lang={lang} />)

    expect(container.textContent?.replace(/\s/g, ' ')).toBe(price)
  })
})
