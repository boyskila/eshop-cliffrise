import { cleanup, render } from '@solidjs/testing-library'
import { afterEach, describe, expect, it } from 'vitest'
import { Price } from '../../src/components/ui/Price'

afterEach(cleanup)

describe('Price', () => {
  it.each([
    ['en', '€0.00/ BGN 0.00'],
    ['bg', '0,00 €/ 0,00 лв.'],
  ] as const)('preserves both explicit zeros in %s', (lang, zero) => {
    const { container } = render(() => (
      <Price amount={0} amountBgn={0} lang={lang} />
    ))

    expect(container.textContent?.replace(/\s/g, ' ')).toBe(zero)
  })

  it('renders the BGN alternative with its supplied class', () => {
    const { container } = render(() => (
      <Price
        amount={12.99}
        amountBgn={25.38}
        lang="en"
        class="main-price"
        bgnClass="bgn-price"
      />
    ))

    const alternatePrice = container.querySelector('.bgn-price')

    expect(alternatePrice?.textContent).toContain('25.38')
    expect(container.textContent).toContain('/')
  })
})
