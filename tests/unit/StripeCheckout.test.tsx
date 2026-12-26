import { cleanup, render, screen, waitFor } from '@solidjs/testing-library'
import { loadStripe } from '@stripe/stripe-js'
import type { Stripe, StripeEmbeddedCheckout } from '@stripe/stripe-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import bg from '../../public/locales/bg/translations.json'
import en from '../../public/locales/en/translations.json'
import { StripeCheckout } from '../../src/components/checkout/StripeCheckout'

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(),
}))

const mockedLoadStripe = vi.mocked(loadStripe)
const createEmbeddedCheckoutPage = vi.fn<Stripe['createEmbeddedCheckoutPage']>()
const stripe = { createEmbeddedCheckoutPage } as unknown as Stripe
const makeCheckout = () => ({
  mount: vi.fn(),
  unmount: vi.fn(),
  destroy: vi.fn(),
})

const props = {
  stripePublicKey: 'pk_test_example',
  clientSecret: 'cs_test_example_secret',
  lang: 'en' as const,
  text: en.checkout,
}

beforeEach(() => {
  mockedLoadStripe.mockReset()
  createEmbeddedCheckoutPage.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('StripeCheckout', () => {
  it('shows a retry link when Stripe cannot be loaded', async () => {
    mockedLoadStripe.mockResolvedValue(null)
    render(() => <StripeCheckout {...props} />)

    expect(await screen.findByText(props.text.error)).toBeTruthy()
    expect(
      screen.getByRole('link', { name: props.text.retry }).getAttribute('href'),
    ).toBe('/en/')
    expect(screen.queryByText(props.text.loading)).toBeNull()
  })

  it('shows an error when loading Stripe rejects', async () => {
    mockedLoadStripe.mockRejectedValue(new Error('Stripe unavailable'))
    render(() => <StripeCheckout {...props} />)

    expect(await screen.findByText(props.text.error)).toBeTruthy()
  })

  it.each([
    ['en', en.checkout, '/en/'],
    ['bg', bg.checkout, '/bg/'],
  ] as const)(
    'shows the %s retry link when embedded checkout creation rejects',
    async (lang, text, href) => {
      mockedLoadStripe.mockResolvedValue(stripe)
      createEmbeddedCheckoutPage.mockRejectedValue(
        new Error('Checkout unavailable'),
      )
      render(() => <StripeCheckout {...props} lang={lang} text={text} />)

      expect(await screen.findByText(text.error)).toBeTruthy()
      expect(createEmbeddedCheckoutPage).toHaveBeenCalledExactlyOnceWith({
        clientSecret: props.clientSecret,
      })
      expect(screen.queryByText(text.loading)).toBeNull()
      expect(
        screen.getByRole('link', { name: text.retry }).getAttribute('href'),
      ).toBe(href)
    },
  )

  it('does not create checkout if Stripe loads after unmount', async () => {
    vi.useFakeTimers()
    const loading = Promise.withResolvers<Stripe>()
    mockedLoadStripe.mockReturnValue(loading.promise)
    const { unmount } = render(() => <StripeCheckout {...props} />)

    expect(mockedLoadStripe).toHaveBeenCalledExactlyOnceWith(
      props.stripePublicKey,
    )
    expect(screen.getByText(props.text.loading)).toBeTruthy()
    unmount()
    loading.resolve(stripe)
    await vi.advanceTimersByTimeAsync(0)

    expect(createEmbeddedCheckoutPage).not.toHaveBeenCalled()
  })

  it('destroys a checkout created after unmount exactly once without mounting it', async () => {
    vi.useFakeTimers()
    const creating = Promise.withResolvers<StripeEmbeddedCheckout>()
    const checkout = makeCheckout()
    mockedLoadStripe.mockResolvedValue(stripe)
    createEmbeddedCheckoutPage.mockReturnValue(creating.promise)
    const { unmount } = render(() => <StripeCheckout {...props} />)

    await vi.advanceTimersByTimeAsync(0)
    expect(createEmbeddedCheckoutPage).toHaveBeenCalledOnce()
    expect(screen.getByText(props.text.loading)).toBeTruthy()
    unmount()
    creating.resolve(checkout)
    await vi.advanceTimersByTimeAsync(0)

    expect(checkout.mount).not.toHaveBeenCalled()
    expect(checkout.destroy).toHaveBeenCalledOnce()
  })

  it('keeps the replacement checkout active if the previous attempt rejects late', async () => {
    vi.useFakeTimers()
    const first = Promise.withResolvers<StripeEmbeddedCheckout>()
    const replacement = makeCheckout()
    mockedLoadStripe.mockResolvedValue(stripe)
    createEmbeddedCheckoutPage
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(replacement)

    const previous = render(() => <StripeCheckout {...props} />)
    await vi.advanceTimersByTimeAsync(0)
    expect(createEmbeddedCheckoutPage).toHaveBeenCalledOnce()
    previous.unmount()

    render(() => (
      <StripeCheckout {...props} clientSecret="cs_test_new_secret" />
    ))
    await vi.advanceTimersByTimeAsync(0)
    expect(replacement.mount).toHaveBeenCalledOnce()
    first.reject(new Error('Previous session expired'))
    await vi.advanceTimersByTimeAsync(0)

    expect(screen.queryByText(props.text.error)).toBeNull()
    expect(replacement.destroy).not.toHaveBeenCalled()
    expect(document.body.contains(replacement.mount.mock.calls[0][0])).toBe(
      true,
    )
  })

  it('mounts embedded checkout and destroys it on unmount', async () => {
    const checkout = makeCheckout()
    createEmbeddedCheckoutPage.mockResolvedValue(checkout)
    mockedLoadStripe.mockResolvedValue(stripe)
    const { unmount } = render(() => <StripeCheckout {...props} />)

    await waitFor(() => expect(checkout.mount).toHaveBeenCalledOnce())

    expect(checkout.mount.mock.calls[0][0]).toBeInstanceOf(HTMLDivElement)
    expect(screen.queryByText(props.text.loading)).toBeNull()
    expect(checkout.destroy).not.toHaveBeenCalled()

    unmount()

    expect(checkout.destroy).toHaveBeenCalledOnce()
  })
})
