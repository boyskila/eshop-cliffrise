# Testing backlog

Use one prompt at a time with the shared instructions below. Start with **1**
for the checkout email bug. For work that improves browser test reliability,
start with **6**, then **8** and **9**. The numbers are new and refer to this file.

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

## What already exists

At `be6d5db`, 38 unit and 170 integration tests passed. The last local combined
report measured **89.96%** (1,021 of 1,135 lines). That run used temporary Stripe
fixtures for browser tests. Recheck with fresh reports before changing thresholds.

- Vitest already has Node, jsdom and server integration projects. Playwright
  uses shared hydration and action helpers in `e2e/fixtures.ts`.
- Tests cover signed Stripe webhooks, cart sessions, checkout, shipping rates,
  contact forms, product mapping, localized SEO and middleware. Some webhook
  tests deliberately record undesirable behavior. See prompts 2 and 5.
- CI already checks **85% combined line coverage**, writes a job summary and
  uploads coverage and Playwright reports. Keep that check in place.

| Purpose                                       | Current command                                                                                      |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Focused unit tests                            | `npm run test:unit -- StripeCheckout`                                                                |
| Focused integration tests                     | `npm run test:integration -- cartCheckout stripeWebhook`                                             |
| Browser tests                                 | `npm test -- --retries=0`                                                                            |
| Individual coverage reports                   | `npm run test:unit:coverage`, `npm run test:integration:coverage`, `npm run test:coverage` (browser) |
| Fresh combined run                            | `npm run test:coverage:combined`                                                                     |
| Check existing reports from the same revision | `npm run coverage:check`                                                                             |

## Correctness and delivery

### 1. Preserve the checkout language in confirmation emails

`prepareCheckout` in `src/services/checkout.ts` sets Stripe's `locale`, while
`src/pages/api/webhooks/stripe.ts` reads `metadata.lang`. Webhook fixtures can
hide the mismatch by supplying that field themselves.

- Capture the real session creation payload from mocked Stripe. Pass its metadata
  and locale through the signed webhook test, including the mocked retrieval.
  Reproduce the English checkout receiving the wrong language.
- Write the selected language to metadata. Resolve one validated language for
  both the subject and template. For older sessions, prefer supported metadata,
  then a supported session locale, then `DEFAULT_LANG` via `src/utils/i18.ts`.
- Verify English and Bulgarian subjects, translated text and formatted amounts.
  Include missing, conflicting and unsupported values. Preserve shipping,
  discounts, product descriptions and localized return URLs.

### 2. Confirm orders only when payment is settled

Extend `tests/integration/stripeWebhook.test.ts` and `cartCheckout.test.ts`.
The webhook currently confirms unpaid completed sessions. The checkout service
also treats `status === 'complete'` as sufficient to clear the cart.

- Test paid, pending, delayed success, delayed failure and expired sessions.
  Define the expected behavior for legitimate zero-total orders with
  `no_payment_required`. Use realistic session fixtures throughout.
- Handle delayed success and ensure a pending or failed payment cannot send a
  confirmation or show a paid success state. Check cart and saved confirmation
  state on return and refresh. Preserve signature verification.
- Replace the test documenting premature confirmation with a regression test.
  Keep duplicate delivery and provider retries as a separate task in prompt 5.

### 3. Enforce product availability in cart actions

Compare `src/actions/cart.ts` with the product page and `KindSelector.astro`.
The UI disables unavailable choices, but the action can accept unknown kinds
and increment an existing item before looking up the product.

- Extend `tests/integration/cartCheckout.test.ts` for missing required kinds,
  unknown kinds, kinds on products without variants, products marked
  `outOfStock` and variants with `inStock: false`.
- Check a repeated add and a quantity increase after availability changes.
  Reject invalid purchases without modifying the shopper's session. Preserve
  valid variant merging, quantity reductions and removal of unavailable items.
- Verify that the UI handles rejected actions without a false success message.

### 4. Restrict the fake inbox to test mode

Inspect `src/pages/api/test/sent-emails.ts` and `delete-emails.ts`. Both handlers
currently access the fake inbox without checking the mode.

- Test both routes with test mode on and off. Outside test mode, return 404
  without reading or clearing the inbox. Verify the existing test-mode workflow.
- Exercise the non-test branch using a controlled module mock or local build.
  Check that production email selection and signed webhook verification still work.

### 5. Design reliable confirmation delivery

The signed webhook tests currently demonstrate duplicate sends and HTTP 200
after provider failure. Review the existing email service and persistence options.

- Propose a durable retry strategy keyed by Checkout Session ID across completed
  and delayed-success events. Specify when Stripe is acknowledged, how concurrent
  deliveries are handled and how to recover after a crash or provider timeout.
- Identify any storage, retention or deployment decisions before adding
  infrastructure. Document what happens if sending succeeds but recording
  success fails.
- When implementing the chosen design, test duplicate and simultaneous events,
  persistence failures, retry after provider failure and replay after success.
  Update the current behavior tests and the risk notes in README together.

## Remaining test gaps

### 6. Cover Speedy office search, map data and caching

Add Vitest integration tests for `src/actions/searchOffices.ts`,
`src/services/speedyOffices.ts` and `src/pages/api/offices.ts`. These had no
line coverage in the last combined report.

- Mock fetch and control time. Test query bounds, English and Bulgarian name
  and address fallbacks, missing fields, office types and coordinates including zero.
- Verify the one-hour cache, expiry, request count, JSON response and cache
  headers. Isolate cache state between tests.
- Compare non-OK responses, invalid JSON and network failures with and without
  cached data. Document the intended fallback before changing cache behavior.

### 7. Fill gaps in Solid component tests

Pick one component group per pass. Use the existing jsdom project, controlled
promises and fake timers. Reset shared signals, listeners and timers between tests.

- **StripeCheckout** — cover rejected embedded checkout creation and unmount
  during each pending async step. Verify late instances never mount, are
  destroyed once and that retry links use the selected language.
- **Cart and notifications** — cover successful and empty restoration, keeping
  existing state on failure, quantity and total updates, opening and closing,
  and independent expiry of staggered notifications.
- **AddToCartButton and QuantityControls** — exercise variant selection, disabled
  and pending states, failures, recovery and the minimum quantity of one.
- **Price and founder carousel** — cover zero and EUR-only prices in both
  languages. Exercise the founder carousel on a real page, including navigation
  and accessible image descriptions. Verify actual usage before adding tests
  for `BuyNowButton`, which currently has no storefront caller.

## Browser tests and CI

### 8. Make Playwright independent of external providers

Use the office fixtures from prompt 6. Inspect `astro.config.js`, the Stripe and
Speedy services, `src/services/checkout.ts` and the browser checkout component.

- Supply deterministic test-only shipping rates during prerender **and** preview,
  checkout creation and retrieval, embedded payment behavior, office search and
  map data. Keep the free shipping threshold consistent with the storefront tests.
- Verify test doubles cannot activate in production. Preserve the existing
  fake email service, local Redis sessions and Turnstile stubs. Keep real
  sandbox tests opt-in.
- Run a fresh test build and Chromium suite with dummy provider values and
  external provider access blocked. Check for unexpected outbound requests
  and document the local prerequisites.

### 9. Exercise the full checkout through the UI

After prompt 8, extend `e2e/checkout/`. Existing shipping tests dispatch an
`office-selected` event directly. Keep those focused checks.

- Add a journey from product selection through cart, actual office search and
  selection, shipping fee, embedded payment, confirmation and empty cart on
  refresh. Use the shared readiness helpers and assert the session redirect.
- Cover unavailable offices and unsuccessful payment. Verify the cart is
  recoverable and no false confirmation is shown. Repeat with retries disabled.

### 10. Isolate Playwright workers before enabling parallel runs

After prompts 4 and 8, replace global inbox clearing with test-scoped email
state. Prove concurrent tests cannot read or remove each other's messages.
Verify cart and checkout session isolation as well.

- Separate request-only webhook tests from the automatic page fixture in
  `e2e/fixtures.ts`. Verify they run without starting a browser.
- Compare repeated single-worker and multi-worker runs with retries disabled.
  Report timing and failures before changing defaults. Add a small mobile
  Chromium and WebKit smoke set for critical journeys once stable.

### 11. Verify browser coverage completeness

Review `astro.config.js`, `e2e/fixtures.ts`, `playwright.config.ts` and
`scripts/combined-coverage.ts`. The last browser LCOV included
`ProductsCarousel.tsx` but omitted `FounderImageCarousel.tsx`.

- Distinguish an unvisited page from lost coverage. Compare the instrumented
  client build with LCOV and check source maps against original TS and TSX.
  Account for eligible unexecuted modules and document Astro script limitations.
- Test navigation, reload, multiple pages, early close, retries and workers.
  Detect partial collection as well as empty reports. Confirm ordinary builds
  and browser runs stay free of instrumentation.
- Preserve the combined union of source lines and the existing commands. If
  moving browser reports from `coverage/` to `coverage/e2e/`, update the merger,
  scripts, tests, CI and README together. Report before and after results.

### 12. Improve CI checks and feedback

Extend `.github/workflows/playwright.yml`. Add `npm run lint` and
`npm run typecheck`. Preserve the production build, Redis for browser tests,
reports and the combined coverage check.

- Use dummy provider values where prompt 8 supplies test doubles. Review
  existing `vars` references and use GitHub secrets for genuine credentials.
  Keep sensitive values out of logs and artifacts.
- Run independent jobs concurrently where useful. Install only the browsers
  each job needs. If splitting coverage jobs, merge reports from the same
  revision and fail on missing inputs. Retain failure traces.
- Keep V8 and Istanbul branch, function and statement results per suite.
  Never average percentages. Verify the workflow and local commands, including
  failure cases, before proposing any additional thresholds.
