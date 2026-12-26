import { cleanup, render } from '@solidjs/testing-library'
import { afterEach, describe, expect, it } from 'vitest'
import { Price } from '../../src/components/ui/Price'

afterEach(cleanup)

describe('Price', () => {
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
