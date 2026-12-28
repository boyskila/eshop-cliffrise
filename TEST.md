# Testing backlog

Four items remain in suggested priority order. Keep the original numbers when
referring to tasks. Use one prompt at a time with the shared instructions.

| Priority | Task                                                                          | Status                 | Next step                                           |
| -------- | ----------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------- |
| Medium   | [7. Solid components](#7-fill-gaps-in-solid-component-tests)                  | Partial                | Restore checkout initialization and cleanup tests.  |
| Medium   | [12. CI checks](#12-improve-ci-checks-and-feedback)                           | Partial                | Verify production builds and retain failure traces. |
| Medium   | [11. Browser coverage](#11-verify-browser-coverage-completeness)              | Partial                | Detect lost coverage and verify source maps.        |
| Low      | [8. Provider isolation](#8-make-playwright-independent-of-external-providers) | Verification remaining | Check production isolation and outbound requests.   |

[Implemented items](#implemented-items) include 1–6, 9 and 10.

## Shared instructions

- Read the relevant source, tests, [README](README.md) and npm scripts first.
  Check whether the task has already been completed. Work only on the selected prompt.
- Follow the existing TypeScript, Astro and SolidJS conventions. Extend current
  suites and fixtures. For a bug, demonstrate the failure before changing behavior.
- Use local fixtures, simulated providers and test credentials. Never make real
  payments, send real email or print secrets. Flag any external dependency that
  prevents local verification.
- Keep assertions meaningful. Avoid fixed sleeps, retries that mask failures,
  new skips and coverage exclusions introduced to raise the percentage.
- Run the focused tests, then lint and type checking for code changes. For
  browser stability work, repeat affected tests with `--retries=0`. Update
  README when commands, prerequisites or behavior change.
- Report changed files, results, assumptions and remaining risks. Preserve other
  work in the checkout. Do not commit or push unless explicitly requested.

## Verification

CI requires **85% combined line coverage**. Keep the gate, job summary and
report uploads. Use fresh reports from the same revision before proposing any
threshold change. See [README](README.md) for browser and Redis prerequisites.

| Purpose                                       | Current command                                                                                      |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Focused unit tests                            | `npm run test:unit -- Price`                                                                         |
| Focused integration tests                     | `npm run test:integration -- cartCheckout stripeWebhook`                                             |
| Browser tests                                 | `npm test -- --retries=0`                                                                            |
| Individual coverage reports                   | `npm run test:unit:coverage`, `npm run test:integration:coverage`, `npm run test:coverage` (browser) |
| Fresh combined run                            | `npm run test:coverage:combined`                                                                     |
| Check existing reports from the same revision | `npm run coverage:check`                                                                             |

## Remaining work

### 7. Fill gaps in Solid component tests

Cart restoration, notifications, variant selection, quantity controls and the
founder gallery have browser coverage. [Price tests](tests/unit/Price.test.tsx)
cover zero and fractional EUR amounts in both languages. `BuyNowButton` has no
storefront caller.

- Restore or adapt `tests/unit/StripeCheckout.test.tsx`, removed in `946d3e0`.
  Inspect the previous suite with
  `git show 946d3e0^:tests/unit/StripeCheckout.test.tsx` and compare it with
  [the current component](src/components/checkout/StripeCheckout.tsx).
- Use jsdom and controlled promises to cover failed Stripe loading, rejected
  checkout creation and unmount during each pending step. Verify late instances
  never mount, each instance is destroyed exactly once and a late failure cannot
  affect a replacement checkout.
- Verify English and Bulgarian retry links. Clean up between cases and run
  `npm run test:unit -- StripeCheckout` once the suite is restored.

### 12. Improve CI checks and feedback

[CI](.github/workflows/playwright.yml) runs lint, type checking, Vitest and
Playwright independently. It uses Redis and dummy provider values for browser
tests and merges coverage artifacts from the same workflow run.

- Restore a separate production build check. The current build uses
  `--mode test`. Keep test providers out of the production build and identify
  any required catalog or shipping configuration. Protect genuine credentials
  with GitHub secrets and keep them out of logs and artifacts.
- Retain traces from failed browser runs, including failures with retries
  disabled. [Playwright](playwright.config.ts) currently traces only the first
  retry. Verify that traces are available in the uploaded report.
- Verify failure handling for builds, tests and missing or invalid coverage
  inputs. Keep branch, function and statement results separate per suite.
  Update the README description of the workflow and its triggers.

### 11. Verify browser coverage completeness

The [founder gallery test](e2e/about-section.spec.ts) now exercises the
carousel. A previous browser LCOV report omitted `FounderImageCarousel.tsx`.
The [collector](e2e/fixtures.ts) can silently skip a closed page or missing
coverage. The [merger](scripts/combined-coverage.ts) validates LCOV records
but cannot detect every missing page or module.

- Compare a fresh instrumented client build with browser LCOV. Check both
  `FounderImageCarousel.tsx` and `ProductsCarousel.tsx`, verify source maps
  against original TS and TSX, and distinguish unvisited code from lost data.
  Account for eligible unexecuted modules and document Astro script limitations.
- Test navigation, reload, multiple pages, early close, retries and workers.
  Detect partial collection as well as empty reports. Confirm ordinary builds
  and browser runs stay free of instrumentation.
- Preserve the union of executable source lines and the existing commands. If
  moving browser reports from `coverage/` to `coverage/e2e/`, update the merger,
  scripts, tests, CI and README together. Report before and after results.

### 8. Make Playwright independent of external providers

[Playwright](playwright.config.ts) supplies dummy credentials and local
[Stripe and Speedy fixtures](e2e/providers/). Browser requests to external
origins are blocked by [the shared fixture](e2e/fixtures.ts). The Speedy
preview stub forwards unrelated requests to the original Node fetch.

- Verify that production builds exclude test provider aliases, simulated
  payment controls and the test payment route, even with `PLAYWRIGHT_TEST=true`.
- Run a fresh test build and Chromium suite with external provider access
  blocked. Detect unexpected outbound requests from prerender, preview and
  browser processes. Report any remaining dependencies.
- Preserve deterministic shipping rates and the free shipping threshold,
  office search and map data, embedded checkout, fake email, local Redis
  sessions and Turnstile stubs. Keep real sandbox tests opt-in.

## Implemented items

### 1. Preserve the checkout language in confirmation emails

The [webhook](src/pages/api/webhooks/stripe.ts) uses one language for the
subject and template. It prefers supported checkout metadata, then the
session locale, then the default language. [Signed webhook tests](tests/integration/stripeWebhook.test.ts)
use the checkout creation payload and cover legacy sessions, conflicting
values, translated text, amounts and localized return URLs.

### 2. Confirm orders only when payment is settled

[Checkout](src/services/checkout.ts) and the [webhook](src/pages/api/webhooks/stripe.ts)
require a completed session with paid status or a zero total with
`no_payment_required`. Tests cover pending payments, delayed success and failure,
expiry, signature verification, cart preservation and confirmation on refresh.

### 3. Enforce product availability in cart actions

Implemented in `799c61b`. [Cart actions](src/actions/cart.ts) validate products and required variants
before adds and quantity increases. [Integration tests](tests/integration/cartCheckout.test.ts)
cover stock changes, localized variants, merging, reductions and removal.
[Browser tests](e2e/products/kind-selector.spec.ts) verify that a rejected add
preserves the selection and quantity without showing a success notification.

### 4. Restrict the fake inbox to test mode

Both inbox routes return 404 outside test mode. [Route tests](tests/integration/testEmails.test.ts)
verify that stored messages survive rejected requests. [Webhook tests](tests/integration/stripeWebhook.test.ts)
exercise signature verification and production email selection with mocked
provider calls.

### 5. Retry order confirmations through Stripe

[Signed webhook tests](tests/integration/stripeWebhook.test.ts) verify HTTP 503
for failed Checkout Session retrieval, temporary or unknown email failures
and missing or invalid email IDs. Resend acceptance and permanent rejections
return HTTP 200. [Resend SDK tests](tests/integration/resendEmailService.test.ts)
cover malformed responses and conflicting status codes. Stripe handles retries.
Duplicate confirmations remain an accepted risk.

### 6. Cover Speedy office search, map data and caching

[Integration tests](tests/integration/speedyOffices.test.ts) cover search bounds,
localization, missing fields, coordinates, cache expiry, response headers and
provider failures with and without cached data. The [README](README.md)
distinguishes current behavior from the proposed fallback on refresh failure.

### 9. Exercise the full checkout through the UI

[Checkout journeys](e2e/checkout/checkout-journey.spec.ts) exercise product
selection, cart, office search, shipping fees, session redirect, embedded
payment, confirmation and an empty cart after refresh. They also cover missing
offices and recovery after a failed payment.

### 10. Isolate Playwright workers before enabling parallel runs

[Per-attempt inboxes](e2e/email-fixtures.ts) and separate browser contexts
isolate concurrent shoppers. Tests cover [inbox isolation](e2e/contactForm/inbox-isolation.spec.ts)
and [checkout isolation](e2e/checkout/session-isolation.spec.ts). Webhook tests
use a request-only fixture. Playwright runs two workers and includes mobile
Chromium and WebKit smoke tests. See [README](README.md) for repeatable
worker comparisons with retries disabled.
