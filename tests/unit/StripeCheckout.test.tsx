import { cleanup, render, screen, waitFor } from '@solidjs/testing-library'
import { loadStripe } from '@stripe/stripe-js'
import type { Stripe } from '@stripe/stripe-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StripeCheckout } from '../../src/components/checkout/StripeCheckout'

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(),
}))

const mockedLoadStripe = vi.mocked(loadStripe)

const props = {
  stripePublicKey: 'pk_test_example',
  clientSecret: 'cs_test_example_secret',
  lang: 'en' as const,
  text: {
    loading: 'Loading payment form',
    error: 'Payment form unavailable',
    retry: 'Try again',
  },
}

beforeEach(() => {
  mockedLoadStripe.mockReset()
})

afterEach(cleanup)

describe('StripeCheckout', () => {
  it('shows a retry link when Stripe cannot be loaded', async () => {
    mockedLoadStripe.mockResolvedValue(null)
    render(() => <StripeCheckout {...props} />)

    expect(await screen.findByText('Payment form unavailable')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Try again' }).getAttribute('href'),
    ).toBe('/en/')
    expect(screen.queryByText('Loading payment form')).toBeNull()
  })

  it('shows an error when loading Stripe rejects', async () => {
    mockedLoadStripe.mockRejectedValue(new Error('Stripe unavailable'))
    render(() => <StripeCheckout {...props} />)

    expect(await screen.findByText('Payment form unavailable')).toBeTruthy()
  })

  it('mounts embedded checkout and destroys it on unmount', async () => {
    const checkout = {
      mount: vi.fn(),
      destroy: vi.fn(),
    }
    const createEmbeddedCheckoutPage = vi.fn().mockResolvedValue(checkout)
    const stripe = {
      createEmbeddedCheckoutPage,
    } as unknown as Stripe
    mockedLoadStripe.mockResolvedValue(stripe)
    const { unmount } = render(() => <StripeCheckout {...props} />)

    await waitFor(() => expect(checkout.mount).toHaveBeenCalledOnce())

    expect(checkout.mount.mock.calls[0][0]).toBeInstanceOf(HTMLDivElement)
    expect(screen.queryByText('Loading payment form')).toBeNull()

    unmount()

    expect(checkout.destroy).toHaveBeenCalledOnce()
  })
})
