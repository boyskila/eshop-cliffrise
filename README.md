# eshop-cliffrise

A simple online shop implemented using AstroJs, Tailwind and Stripe for handling payments.

Development, builds, and the standalone server require Node.js 22.23.4 or newer.

## Google Analytics

Set the public GA4 measurement ID in the production environment:

```env
PUBLIC_GOOGLE_ANALYTICS_ID=G-D9DXQP66G4
```

Analytics is disabled when this variable is missing. Playwright uses the fake
`G-TEST` ID so browser tests cannot send events to the production property.

## Canonical host

SEO URLs are always generated with `https://cliffrise.com`, regardless of the
incoming request host. `SITE_URL` is normalized from `www.cliffrise.com` to the
canonical non-www host before it is used for application callback URLs.

Cloudflare is the single owner of the hostname redirect. Configure one
permanent edge redirect from `https://www.cliffrise.com/*` to
`https://cliffrise.com/*` that preserves the path and query string. Astro does
not duplicate this redirect behind the proxy.

## Prerendered catalog

The localized homepage, product listing, and product detail pages are
prerendered. Their `getStaticPaths` functions share one paginated Stripe catalog
load and pass localized products through page props, so no catalog request
happens while serving these pages.

The storefront displays Stripe product and price changes after the next deploy.
Adding a product or increasing its quantity checks the current catalog, including
the selected variant in the original product language. If a product or variant
becomes unavailable, shoppers can still reduce its quantity or remove it.

Stripe webhooks do not trigger deployments. `@astrojs/sitemap` picks these routes
up from the build output, so the sitemap needs no manual page list.

Checkout, actions, and `/api/` stay on-demand; those depend on the session and
must not be cached.

## Shipping rates

Configure `STRIPE_SHIPPING_RATE_STANDARD` and `STRIPE_SHIPPING_RATE_FREE` with
active Stripe rates in EUR. Stripe stores fixed amounts in cents. The free
rate must be zero. The standard rate requires `shipping_free_threshold` in
EUR, for example `50.00`. Shipping is free when the cart subtotal in cents
reaches that threshold, before promotion codes are applied.

The `shipping_free_threshold` metadata field accepts a non-negative decimal
with a period and up to two fractional digits. Invalid values stop checkout
and can also block product page generation during the build.

## Unit tests and coverage

| Command                      | Purpose                                     |
| ---------------------------- | ------------------------------------------- |
| `npm run test:unit`          | Run the Vitest suite once.                  |
| `npm run test:unit:watch`    | Rerun affected tests when files change.     |
| `npm run test:unit:coverage` | Run the suite once and collect V8 coverage. |

Place tests under `tests/unit/` for deterministic utilities, signals, business
logic and controlled component edge cases. Put customer-visible behavior under
`e2e/` and exercise it through Playwright when the storefront provides a real
browser flow. Use `*.test.ts` for Node tests, `*.test.tsx` for Solid components,
or `*.dom.test.ts` for DOM tests without JSX. Both DOM patterns run in jsdom
with Solid's browser runtime. Both projects use the aliases in `tsconfig.json`
and the `astro:actions` mock in `tests/unit/mocks/astroActions.ts`.

The coverage command prints a text report and writes HTML (`index.html`),
LCOV (`lcov.info`) and JSON (`coverage-summary.json`) under `coverage/unit/`.
Run the full command without a file filter to measure the unit baseline.
The CI threshold applies to combined line coverage.

Coverage includes `.ts`, `.tsx`, `.js` and `.jsx` files under `src/`, including
untested modules. This covers utilities, signals, Solid components, catalog
logic, actions, services, middleware and TypeScript endpoints.

### Coverage exclusions

- `**/*.d.ts` and `src/types.ts` contain declarations and types.
- `src/data/mockProducts.ts` provides the test catalog.
- `src/services/email/FakeEmailService.ts` and `src/pages/api/test/**` provide
  the in-memory test inbox and its inspection and cleanup endpoints.

This scope leaves out generated build output, static assets and `.astro`
templates, including their frontmatter and inline scripts. Vitest runs
without an Astro server. Tests for framework-bound modules may need mocks
for additional Astro virtual imports.

## Server integration tests

Run `npm run test:integration` for the Node tests in `tests/integration/`.
Use `npm run test:integration:coverage` to write a separate V8 report to
`coverage/integration/`. Solid compiles TSX for the server in this project,
so its standalone line totals can differ from the unit report.

The Stripe webhook tests call the Astro route with signed requests. They
use Stripe's real signature verifier, a local signing secret and simulated
Stripe API and Resend responses. No credentials or running server are needed.

Cart and checkout tests use Astro's server action validation, independent
in-memory sessions and simulated Stripe responses. They cover quantity
changes, shipping decisions, session creation, resuming payment and the
confirmation page's session state. To focus on these flows, run
`npm run test:integration -- shipping cartCheckout`.

Run `npm run test:integration -- speedyOffices` to test office search and
`/api/offices/` with mocked Speedy responses and a controlled clock.
Search bypasses the map cache and returns no matches on provider failure.
The map uses a one-hour in-memory cache. The endpoint returns HTTP 200 and
`Cache-Control: public, max-age=3600` even when serving fallback data.

| Speedy response on a map refresh    | No cached offices | Expired cache    | Next server request |
| ----------------------------------- | ----------------- | ---------------- | ------------------- |
| Valid list, including an empty list | New list          | New list         | Reuse for one hour  |
| Non-OK HTTP status                  | Empty list        | Empty list       | Reuse for one hour  |
| Invalid JSON or network failure     | Empty list        | Last cached list | Retry immediately   |

These tests record current behavior. The intended fallback for a future
change is to keep the last successful list on all three failures, return an
empty list if none exists and retry on the next request. A failed refresh
should not start a new one-hour cache period on the server or in the browser.

Checkout confirms a completed Stripe session only when it is paid or when
`no_payment_required` accompanies a zero total. Subscribe the webhook to both
`checkout.session.completed` and `checkout.session.async_payment_succeeded`.
While payment is pending, the return page keeps the session ID for refresh.
After settlement, the shopper's return removes the quantities captured for
that checkout once, preserving later additions.

Confirmation emails use the checkout language stored in `metadata.lang` for
both the subject and the template. If that value is missing or unsupported,
the webhook uses the Stripe session locale when it is `en` or `bg`, then
falls back to Bulgarian. Run `npm run test:integration -- stripeWebhook` to
check current and legacy sessions with signed requests.

The webhook returns HTTP 503 when it cannot retrieve the Checkout Session or
when Resend reports a temporary or unknown failure. A response without an
error must include a non-blank email ID to confirm acceptance. Otherwise the
webhook returns HTTP 503 so Stripe can redeliver the event. Resend acceptance
and permanent rejections both return HTTP 200. Acceptance does not guarantee
delivery. Check Resend's delivery history for bounces and suppressions.

The adapter checks the numeric `statusCode` first. It retries 408, 409, 425,
429 (including quota limits) and server errors. Other 4xx responses are
permanent. Without a numeric status, only the [Resend error names](https://resend.com/docs/api-reference/errors)
listed in `permanentErrors` stop retries. This is the store's retry policy.
For JSON errors, Resend SDK 6.12.3 exposes the body's `statusCode` without
the original HTTP status. A missing or conflicting value can therefore
change the retry decision. Run `npm run test:integration -- resendEmailService`
when upgrading the SDK to check this behavior against simulated HTTP responses.

Check the webhook logs for `email_permanent` errors that need attention.
Repeated deliveries can send duplicate confirmations, including when Resend
accepts an email but its response times out.

Run `npm run test:integration -- contactForm` to check form validation,
HTML escaping, email recipients and delivery failures. These tests pass
`FormData` through Astro's server action and simulate Resend responses.
The contact form Playwright tests stub the external Turnstile script and
use the test inbox to verify that retrying after a failure sends one email.

Run `npm run test:integration -- products seo` for the catalog,
structured data and robots.txt. Run `npm test -- middleware` for HTTP locale
redirects. The integration tests use Stripe
fixtures and Astro's locale URL builder. The routing settings in
`tests/integration/astroClientConfig.ts` mirror `astro.config.js`.
Run `npm run test:unit -- siteUrls productImages` for canonical and alternate
URLs, gallery images and product card ordering.

## Manual checkout scenarios

With local Redis on port 6379 and port 4321 free, run
`npm run test:checkout:manual` and open
[Checkout checks](http://127.0.0.1:4321/checkout.html). Use a separate browser
profile or private window. **Start with a fresh cart** clears the local shopper
session for that browser and the panel's test inbox.

Choose a scenario, start it, and follow the steps alongside the shop. Dismiss
the cookie banner if it covers the shipping form. Use the panel's payment
controls to simulate Stripe events and check the fake inbox. The shop's own
**Cancel test payment** button simulates cancellation. **Refresh shop** reloads
only the storefront. Pass and fail marks stay in local browser storage.

This preview uses test providers and unsigned webhook fixtures. No real card
or email account is needed. Stop it with Ctrl+C before running Playwright.

## Playwright tests

Install the browsers with `npx playwright install chromium webkit`, run a local Redis
service on port 6379 (or set `REDIS_URL` to an isolated test instance), and
leave port 4321 free. Run `npm test -- --retries=0` for a fresh test build.
Playwright supplies dummy credentials and local Stripe, Speedy and email
fixtures. Shipping costs €4.50 below €20 and is free at or above €20.
The test payment controls simulate payment and cancellation. Signed webhook
verification runs separately in Vitest. No provider credentials are needed
for these tests. The production build still requires its usual configuration.

The default run uses two workers across files. It runs the full desktop
Chromium suite plus three `@mobile-smoke` journeys on Pixel 7 (Chromium)
and iPhone 14 (WebKit) emulation. These cover adding a variant, checkout
through confirmation and cart refresh, and contact form delivery.
The Playwright build on `http://127.0.0.1:4321` omits the session cookie's
`Secure` flag so WebKit sends it over local HTTP. Production keeps Astro's
secure cookie default.
Use `npm test -- --project=chromium --retries=0` for desktop only or
`npm test -- --project=mobile-chromium --project=mobile-webkit --retries=0`
for the six mobile cases.

### Worker isolation

Use `test` from `e2e/email-fixtures.ts` for request-only email tests and
`contactTest` from `e2e/fixtures.ts` for browser tests that send mail.
Each attempt gets a random `x-test-inbox` UUID shared by its browser and API
requests. Teardown removes only that inbox. Both inspection and cleanup
return 400 for an absent or malformed ID and 404 outside test mode.
Unscoped deliveries have no shared fallback inbox.

Run `npm test -- inbox-isolation session-isolation --workers=3 --repeat-each=3 --retries=0`
to check simultaneous submissions and independent browser sessions. The
checkout test pays one order and cancels the other, then checks the saved
office, confirmation and cart state. To verify the webhook suite without
browser binaries, point Playwright at an empty browser directory.

```sh
npx cross-env PLAYWRIGHT_BROWSERS_PATH=./node_modules/.no-browser-installed playwright test checkout/webhook.spec.ts --retries=0
```

To compare worker counts, run these commands separately. Each builds the
preview once and runs the full desktop suite twice. Keep port 4321 free
between commands. Workers in a single run share the preview.

```sh
npm test -- --project=chromium --workers=1 --repeat-each=2 --retries=0
npm test -- --project=chromium --workers=2 --repeat-each=2 --retries=0
npm test -- --project=chromium --workers=3 --repeat-each=2 --retries=0
```

### Browser coverage

Run `npm run test:coverage` to execute the Playwright projects with browser-side
JavaScript and TypeScript instrumentation. The command prints a summary and
writes HTML and LCOV reports to `coverage/`.

Coverage includes client-side `.js`, `.ts`, and `.tsx` modules. Astro
`<script>` virtual modules and server-rendered code are not included.
Coverage runs start a fresh instrumented server. Free port 4321 first.

## Combined coverage and CI

Run `npm run test:coverage:combined` to run unit, integration and browser
tests and check the combined result. Use the same browser installations
and Redis service as for Playwright. To check existing
reports from the same revision without rerunning tests, use
`npm run coverage:check`.

| Report      | HTML                              | LCOV                             |
| ----------- | --------------------------------- | -------------------------------- |
| Unit        | `coverage/unit/index.html`        | `coverage/unit/lcov.info`        |
| Integration | `coverage/integration/index.html` | `coverage/integration/lcov.info` |
| Playwright  | `coverage/index.html`             | `coverage/lcov.info`             |
| Combined    | `coverage/combined/index.html`    | `coverage/combined/lcov.info`    |

The combined report counts each source path and executable line number once.
A line is covered if any suite hits it. The merged LCOV retains the highest
hit count for each line. Untested modules from Vitest remain in the total.
Branch, function and statement counts stay in the individual reports because
V8 and Istanbul can assign different locations to them.

GitHub Actions runs the combined command on pushes and pull requests to
`main`. The job fails if any suite fails, an input is missing, empty or
invalid, or combined line coverage falls below **85%**. Raise `minimumLines` in
`scripts/combined-coverage.ts` as coverage improves. The check writes the
result to the job summary and the workflow uploads the `coverage-reports`
artifact even when the minimum is missed.
