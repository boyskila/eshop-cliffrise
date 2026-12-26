import { cleanup, render } from '@solidjs/testing-library'
import { afterEach, describe, expect, it } from 'vitest'
import { Price } from '../../src/components/ui/Price'

afterEach(cleanup)

describe('Price', () => {
  it.each([
    ['en', '€0.00'],
    ['bg', '0,00 €'],
  ] as const)('formats zero prices in %s', (lang, price) => {
    const { container } = render(() => <Price amount={0} lang={lang} />)

    expect(container.textContent?.replace(/\s/g, ' ')).toBe(price)
  })
})
