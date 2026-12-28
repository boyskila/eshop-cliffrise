import type { APIContext } from 'astro'
import Stripe from 'stripe'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STRIPE_WEBHOOK_SECRET } from 'astro:env/server'
import { POST } from '../../src/pages/api/webhooks/stripe'
import { prepareCheckout } from '@services/checkout'
import { emailService } from '@services/email'
import { deleteInbox, readInbox } from '@services/email/FakeEmailService'
import { createCartItem } from '../unit/cartHelpers'
import { shopper } from './shopper'

const { createSession, retrieve, listLineItems, send, mode } = vi.hoisted(
  () => ({
    createSession: vi.fn(),
    retrieve: vi.fn(),
    listLineItems: vi.fn(),
    send: vi.fn(),
    mode: { test: false, bcc: 'owner@example.com' },
  }),
)

vi.mock('astro:env/server', () => ({
  SITE_URL: 'https://shop.example.com/',
  STRIPE_WEBHOOK_SECRET: 'whsec_local_fixture',
  RESEND_API_KEY: 're_local_fixture',
  OWNER_EMAIL: 'orders@example.com',
  STRIPE_SHIPPING_RATE_STANDARD: 'shr_standard',
  STRIPE_SHIPPING_RATE_FREE: 'shr_free',
  get BCC_EMAIL() {
    return mode.bcc
  },
  RESEND_TEMPLATE_ID: 'order-confirmation',
}))
vi.mock('@utils/func', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@utils/func')>()),
  get isTestMode() {
    return mode.test
  },
}))

// Keep the SDK's signature verifier and the real email adapter. Only replace
// the external Stripe and Resend calls.
vi.mock('@services/stripe', () => ({
  getStripe: () => ({
    webhooks: Stripe.webhooks,
    checkout: { sessions: { create: createSession, retrieve, listLineItems } },
    shippingRates: {
      retrieve: async (id: string) => ({
        id,
        fixed_amount: { amount: 500, currency: 'eur' },
        metadata: { shipping_free_threshold: '50' },
      }),
    },
  }),
}))
vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  },
}))

const session = {
  id: 'cs_test_abcd1234',
  status: 'complete',
  payment_status: 'paid',
  customer_details: {
    email: 'customer@example.com',
    name: 'Alex <Lee>',
    phone: '123 & 456',
  },
  metadata: { lang: 'en', shipping_fee: '5.00', shipping_office: 'A & B' },
  currency: 'eur',
  amount_subtotal: 2499,
  amount_total: 2799,
  total_details: { amount_discount: 200 },
  line_items: {
    data: [
      {
        description: 'Chalk <XL>',
        quantity: 2,
        amount_total: 2299,
        currency: 'eur',
      },
    ],
  },
}

// By default only the ID is signed, forcing the handler to retrieve the order.
const eventBody = (
  type = 'checkout.session.completed',
  object: { id: string } = { id: session.id },
) =>
  JSON.stringify(
    {
      id: 'evt_local',
      object: 'event',
      type,
      data: { object },
    },
    null,
    2,
  )

const sign = (payload: string, timestamp?: number) =>
  Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: STRIPE_WEBHOOK_SECRET,
    timestamp,
  })

const post = (
  body = eventBody(),
  signature: string | null = sign(body),
  inbox?: string,
) => {
  const request = new Request('https://example.com/api/webhooks/stripe/', {
    method: 'POST',
    headers: {
      ...(signature && { 'stripe-signature': signature }),
      ...(inbox && { 'x-test-inbox': inbox }),
    },
    body,
  })
  return POST({ request } as APIContext)
}

beforeEach(() => {
  mode.test = false
  mode.bcc = 'owner@example.com'
  emailService.reset()
  createSession.mockReset().mockResolvedValue({ id: session.id })
  retrieve.mockReset().mockResolvedValue(session)
  listLineItems.mockReset().mockResolvedValue({ data: [] })
  send
    .mockReset()
    .mockResolvedValue({ data: { id: 'email_local' }, error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('Stripe webhook verification', () => {
  it.each([
    ['missing signature', eventBody(), null],
    ['malformed signature', eventBody(), 'invalid'],
    ['modified body', eventBody() + ' ', sign(eventBody())],
    ['expired signature', eventBody(), sign(eventBody(), 1)],
    ['signed invalid JSON', '{', sign('{')],
  ] as const)(
    'rejects %s before processing the order',
    async (_, body, header) => {
      const response = await post(body, header)
      expect(response.status).toBe(400)
      expect(retrieve).not.toHaveBeenCalled()
      expect(listLineItems).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
      if (header) {
        expect(console.error).toHaveBeenCalledExactlyOnceWith(
          'Webhook signature verification failed',
        )
      }
    },
  )

  it('rejects malformed JSON even in unsigned Playwright mode', async () => {
    mode.test = true
    const response = await post('{', null)
    expect(response.status).toBe(400)
    expect(await response.text()).toBe('Invalid JSON')
    expect(send).not.toHaveBeenCalled()
  })

  it('uses the supplied session and fake inbox in unsigned Playwright mode', async ({
    onTestFinished,
  }) => {
    mode.test = true
    const inbox = crypto.randomUUID()
    onTestFinished(() => {
      deleteInbox(inbox)
    })
    const body = JSON.stringify({
      type: 'checkout.session.completed',
      data: { object: session },
    })
    expect((await post(body, null, inbox)).status).toBe(200)
    expect(retrieve).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(readInbox(inbox)).toMatchObject([
      { to: session.customer_details.email },
    ])
  })
})

describe('Confirmation language', () => {
  const expected = {
    en: {
      subject: 'Order Confirmed - CliffRise',
      heading: 'Order Confirmed!',
      shippingFee: '€5.00',
      discountLine: 'Discount: -€2.00',
      products: 'Chalk &lt;XL&gt; x 1 - €24.99',
    },
    bg: {
      subject: 'Поръчката е потвърдена – CliffRise',
      heading: 'Поръчката е потвърдена!',
      shippingFee: '5,00\u00a0€',
      discountLine: 'Отстъпка: -2,00\u00a0€',
      products: 'Chalk &lt;XL&gt; x 1 - 24,99\u00a0€',
    },
  }

  it.each([
    ['en', 'current'],
    ['bg', 'current'],
    ['en', 'legacy'],
  ] as const)(
    'preserves %s through a signed webhook for a %s checkout',
    async (lang, version) => {
      const { session: store } = shopper()
      store.set('cart', [createCartItem({ name: 'Chalk <XL>', price: 24.99 })])
      store.set('shipping', { office: 'A & B', officeId: 115 })
      await prepareCheckout(store, lang, null)
      expect(createSession).toHaveBeenCalledOnce()
      const [payload] = createSession.mock.calls[0]
      expect(payload).toMatchObject({
        locale: lang,
        metadata: { lang, shipping_fee: '5.00', shipping_office: 'A & B' },
        return_url: `https://shop.example.com/${lang}/checkout/success/?session_id={CHECKOUT_SESSION_ID}`,
      })

      const metadata = { ...payload.metadata }
      if (version === 'legacy') delete metadata.lang
      const checkout = { id: session.id, locale: payload.locale, metadata }
      retrieve.mockResolvedValue({
        ...session,
        ...checkout,
        line_items: { data: [{ ...session.line_items.data[0], quantity: 1 }] },
      })
      const body = eventBody('checkout.session.completed', checkout)
      expect((await post(body)).status).toBe(200)
      expect(retrieve).toHaveBeenCalledExactlyOnceWith(checkout.id, {
        expand: ['line_items'],
      })
      const email = expected[lang]
      expect(send).toHaveBeenCalledOnce()
      expect(send.mock.calls[0][0]).toMatchObject({
        subject: email.subject,
        template: {
          variables: {
            orderConfirmedHeading: email.heading,
            shippingOffice: 'A &amp; B',
            shippingFee: email.shippingFee,
            discountLine: email.discountLine,
            products: email.products,
            productsAmount: '24.99',
            amount: '27.99',
            currency: 'EUR',
          },
        },
      })
    },
  )

  it.each([
    ['en', 'bg', 'en'],
    ['bg', 'en', 'bg'],
    ['fr', 'en', 'en'],
    [undefined, 'bg', 'bg'],
    ['fr', 'auto', 'bg'],
    [undefined, null, 'bg'],
  ] as const)(
    'resolves metadata %s and session locale %s to %s for both subject and template',
    async (lang, locale, resolved) => {
      retrieve.mockResolvedValue({
        ...session,
        locale,
        metadata: { lang, shipping_fee: '5.00' },
      })
      expect((await post()).status).toBe(200)
      const email = expected[resolved]
      expect(send.mock.calls[0][0]).toMatchObject({
        subject: email.subject,
        template: {
          variables: {
            orderConfirmedHeading: email.heading,
            shippingFee: email.shippingFee,
            discountLine: email.discountLine,
          },
        },
      })
    },
  )
})

describe('Stripe payment events', () => {
  it('ignores a test inbox header on a signed production request', async () => {
    const inbox = crypto.randomUUID()
    const body = eventBody()
    expect((await post(body, sign(body), inbox)).status).toBe(200)
    expect(send).toHaveBeenCalledOnce()
    expect(readInbox(inbox)).toEqual([])
  })

  it.each([
    'payment_intent.payment_failed',
    'checkout.session.expired',
    'checkout.session.async_payment_failed',
  ])('acknowledges %s without sending an order confirmation', async (type) => {
    expect((await post(eventBody(type))).status).toBe(200)
    expect(retrieve).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('verifies a completed checkout and sends one escaped, itemized confirmation', async () => {
    expect((await post()).status).toBe(200)
    expect(retrieve).toHaveBeenCalledExactlyOnceWith(session.id, {
      expand: ['line_items'],
    })
    expect(listLineItems).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledExactlyOnceWith({
      from: 'orders@example.com',
      to: 'customer@example.com',
      bcc: ['owner@example.com'],
      subject: 'Order Confirmed - CliffRise',
      template: {
        id: 'order-confirmation',
        variables: expect.objectContaining({
          sessionId: '#ABCD1234',
          greeting: 'Hi Alex &lt;Lee&gt; 👋',
          shippingName: 'Alex &lt;Lee&gt;',
          shippingPhone: '123 &amp; 456',
          shippingOffice: 'A &amp; B',
          products: 'Chalk &lt;XL&gt; x 2 - €22.99',
          productsAmount: '24.99',
          discountLine: 'Discount: -€2.00',
          shippingFee: '€5.00',
          amount: '27.99',
          currency: 'EUR',
        }),
      },
    })
  })

  it('prefers numbered products and localizes free shipping in Bulgarian', async () => {
    retrieve.mockResolvedValue({
      ...session,
      amount_total: 2499,
      total_details: null,
      metadata: {
        lang: 'bg',
        product_count: '2',
        product_1: 'A & B',
        product_2: '<C>',
        products: 'older format',
      },
    })
    expect((await post()).status).toBe(200)
    expect(send.mock.calls[0][0]).toMatchObject({
      subject: 'Поръчката е потвърдена – CliffRise',
      template: {
        variables: {
          products: 'A &amp; B\n&lt;C&gt;',
          shippingFee: 'Безплатна',
          discountLine: '',
        },
      },
    })
    expect(listLineItems).not.toHaveBeenCalled()
  })

  it('supports legacy product metadata and infers the pre-discount subtotal', async () => {
    retrieve.mockResolvedValue({
      ...session,
      amount_subtotal: null,
      metadata: { ...session.metadata, products: 'Tape & Chalk' },
    })
    await post()
    expect(send.mock.calls[0][0].template.variables).toMatchObject({
      products: 'Tape &amp; Chalk',
      productsAmount: '24.99',
    })
  })

  it('fetches missing line items when neither metadata nor expansion supplies them', async () => {
    retrieve.mockResolvedValue({ ...session, line_items: undefined })
    listLineItems.mockResolvedValue({
      data: [
        { description: 'Tape', amount_total: 1000 },
        { description: 'Chalk', quantity: 2, amount_total: 1299 },
      ],
    })
    expect((await post()).status).toBe(200)
    expect(listLineItems).toHaveBeenCalledExactlyOnceWith(session.id, {
      limit: 100,
    })
    expect(send.mock.calls[0][0].template.variables.products).toBe(
      'Tape x 1 - €10.00\nChalk x 2 - €12.99',
    )
  })

  it('keeps the original subtotal and zero total on a fully discounted order with incomplete fetched items', async () => {
    retrieve.mockResolvedValue({
      ...session,
      payment_status: 'no_payment_required',
      currency: null,
      metadata: { lang: 'en', shipping_fee: '0' },
      line_items: null,
      amount_total: 0,
      total_details: { amount_discount: session.amount_subtotal },
    })
    listLineItems.mockResolvedValue({
      data: [
        { description: null, quantity: 2, amount_total: null, currency: null },
      ],
    })
    expect((await post()).status).toBe(200)
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0].template.variables).toMatchObject({
      products: 'Product x 2 - €0.00',
      productsAmount: '24.99',
      discountLine: 'Discount: -€24.99',
      shippingFee: 'Free',
      amount: '0.00',
      currency: 'EUR',
    })
  })

  it('omits optional BCC and uses safe defaults for missing checkout details', async () => {
    mode.bcc = ''
    retrieve.mockResolvedValue({
      ...session,
      customer_details: {
        email: session.customer_details.email,
        name: null,
        phone: null,
      },
      amount_total: null,
      amount_subtotal: null,
      total_details: null,
      currency: null,
      metadata: { lang: 'en' },
      line_items: { data: [{ description: null, quantity: null }] },
    })
    expect((await post()).status).toBe(200)
    const email = send.mock.calls[0][0]
    expect(email).not.toHaveProperty('bcc')
    expect(email.template.variables).toMatchObject({
      greeting: 'Hi Customer 👋',
      shippingName: '',
      shippingPhone: '',
      products: 'Product x 1 - €0.00',
      amount: '0.00',
      productsAmount: '0.00',
      currency: 'EUR',
    })
  })

  it('does not send confirmation when payment is unpaid', async () => {
    retrieve.mockResolvedValue({ ...session, payment_status: 'unpaid' })
    expect((await post()).status).toBe(200)
    expect(retrieve).toHaveBeenCalledExactlyOnceWith(session.id, {
      expand: ['line_items'],
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('does not send confirmation for non-zero no_payment_required', async () => {
    retrieve.mockResolvedValue({
      ...session,
      payment_status: 'no_payment_required',
      amount_total: 4999,
      amount_subtotal: 4999,
      total_details: { amount_discount: 0 },
      metadata: { ...session.metadata },
      line_items: { data: [] },
    })
    expect((await post()).status).toBe(200)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends confirmation for zero-total order with no_payment_required', async () => {
    retrieve.mockResolvedValue({
      ...session,
      payment_status: 'no_payment_required',
      amount_total: 0,
      amount_subtotal: 0,
      total_details: { amount_discount: 0 },
      metadata: { ...session.metadata, shipping_fee: '0' },
      line_items: { data: [] },
    })
    expect((await post()).status).toBe(200)
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0].template.variables).toMatchObject({
      amount: '0.00',
      shippingFee: 'Free',
      productsAmount: '0.00',
    })
  })

  it('handles delayed success: unpaid completed then async_payment_succeeded sends confirmation once', async () => {
    const legacy = { ...session, metadata: null, locale: 'en' }
    // First webhook: checkout.session.completed with unpaid payment — no confirmation
    retrieve.mockResolvedValue({ ...legacy, payment_status: 'unpaid' })
    expect((await post()).status).toBe(200)
    expect(send).not.toHaveBeenCalled()

    // Second webhook: checkout.session.async_payment_succeeded with paid payment — confirmation sent
    retrieve.mockResolvedValue({ ...legacy, payment_status: 'paid' })
    const asyncSucceededBody = eventBody(
      'checkout.session.async_payment_succeeded',
    )
    const asyncSignature = sign(asyncSucceededBody)
    expect((await post(asyncSucceededBody, asyncSignature)).status).toBe(200)
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0]).toMatchObject({
      subject: 'Order Confirmed - CliffRise',
      template: {
        variables: {
          orderConfirmedHeading: 'Order Confirmed!',
          products: 'Chalk &lt;XL&gt; x 2 - €22.99',
        },
      },
    })
  })

  it('currently sends a second confirmation on duplicate delivery', async () => {
    const body = eventBody()
    const signature = sign(body)
    expect((await post(body, signature)).status).toBe(200)
    expect((await post(body, signature)).status).toBe(200)
    expect(send).toHaveBeenCalledTimes(2)
  })
})

describe('Stripe webhook failure handling', () => {
  const privateDetail =
    'customer@example.com re_local_fixture <p>Order details</p>'

  const expectFailureLog = (category: string, message: string) => {
    expect(console.error).toHaveBeenCalledExactlyOnceWith('Stripe webhook', {
      sessionId: session.id,
      eventId: 'evt_local',
      category,
      message,
    })
  }

  it.each([null, { email: null }])(
    'skips confirmation when customer details are %j',
    async (customer_details) => {
      retrieve.mockResolvedValue({ ...session, customer_details })
      expect((await post()).status).toBe(200)
      expect(send).not.toHaveBeenCalled()
      expectFailureLog('missing_email', 'No customer email for confirmation')
    },
  )

  it('requests redelivery when Stripe cannot retrieve the session', async () => {
    retrieve.mockRejectedValue(new Error(privateDetail))
    expect((await post()).status).toBe(503)
    expect(send).not.toHaveBeenCalled()
    expectFailureLog('stripe_session', 'Failed to retrieve Checkout Session')
  })

  it('logs a failed line item lookup and still sends the order totals', async () => {
    retrieve.mockResolvedValue({
      ...session,
      metadata: null,
      line_items: { data: [] },
    })
    listLineItems.mockRejectedValue(new Error(privateDetail))
    expect((await post()).status).toBe(200)
    expectFailureLog(
      'missing_products',
      'Order confirmation email has no products',
    )
    expect(send.mock.calls[0][0].template.variables).toMatchObject({
      products: '',
      amount: '27.99',
    })
  })

  it.each([
    ['service outage', { name: 'internal_server_error', statusCode: 500 }],
    ['network failure', { name: 'application_error', statusCode: null }],
    ['request timeout', { statusCode: 408 }],
    ['conflict', { statusCode: 409 }],
    ['too early response', { statusCode: 425 }],
    ['rate limit', { name: 'rate_limit_exceeded', statusCode: 429 }],
    ['daily quota limit', { name: 'daily_quota_exceeded', statusCode: 429 }],
    [
      'monthly quota limit without a status',
      { name: 'monthly_quota_exceeded' },
    ],
    [
      'outage despite a validation error',
      { name: 'validation_error', statusCode: 503 },
    ],
    ['new error without a status', { name: 'unknown_provider_error' }],
    ['unknown failure', {}],
  ] as const)(
    'requests redelivery for a returned Resend %s',
    async (_, details) => {
      send.mockResolvedValue({
        data: null,
        error: { ...details, message: privateDetail },
      })
      expect((await post()).status).toBe(503)
      expect(send).toHaveBeenCalledOnce()
      expectFailureLog('email_transient', 'Order confirmation send failed')
    },
  )

  it.each([null, {}, { id: '' }, { id: '   ' }, { id: 123 }])(
    'requests redelivery when Resend returns no usable email ID in %j',
    async (data) => {
      send.mockResolvedValueOnce({ data, error: null })
      expect((await post()).status).toBe(503)
      expect(send).toHaveBeenCalledOnce()
      expectFailureLog('email_transient', 'Order confirmation send failed')

      expect((await post()).status).toBe(200)
      expect(send).toHaveBeenCalledTimes(2)
    },
  )

  it('retries a thrown timeout only when Stripe redelivers the signed event', async () => {
    const body = eventBody('checkout.session.async_payment_succeeded')
    send.mockRejectedValueOnce(new DOMException(privateDetail, 'TimeoutError'))
    expect((await post(body)).status).toBe(503)
    expect(send).toHaveBeenCalledOnce()
    expectFailureLog('email_transient', 'Order confirmation send failed')

    expect((await post(body)).status).toBe(200)
    expect(retrieve).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
  })

  it.each([
    { name: 'validation_error', statusCode: 422 },
    { name: 'invalid_from_address', statusCode: null },
    { name: 'missing_required_field' },
    { name: 'application_error', statusCode: 400 },
    { name: 'invalid_api_key', statusCode: 403 },
  ])(
    'acknowledges a permanent Resend $name without logging private details',
    async (details) => {
      send.mockResolvedValue({
        data: null,
        error: { ...details, message: privateDetail },
      })
      expect((await post()).status).toBe(200)
      expect(send).toHaveBeenCalledOnce()
      expectFailureLog('email_permanent', 'Order confirmation rejected')
    },
  )

  it('also recognizes a permanent rejection thrown by Resend', async () => {
    send.mockRejectedValue(
      Object.assign(new Error(privateDetail), { statusCode: 400 }),
    )
    expect((await post()).status).toBe(200)
    expectFailureLog('email_permanent', 'Order confirmation rejected')
  })
})
