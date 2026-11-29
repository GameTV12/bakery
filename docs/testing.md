# Testing guide

Development is test-first. Each ticket starts with failing tests at the seams below, then the code that makes them pass.

## Running the tests

```bash
npx playwright install chromium   # once per machine
npm run test:db     # start the throwaway Postgres (docker compose, port 54329)
npm test            # Vitest (unit tests and tests against Postgres)
npm run test:e2e    # Playwright (builds the app, then runs the browser tests)
npm run lint && npm run typecheck
```

CI (`.github/workflows/ci.yml`) runs the same steps against a Postgres 18 service on the same port.

**The rule: tests call no real outside service except Postgres.** No Neon, no model, no Telegram, no Stripe, no Turnstile, no Deepgram. Vitest never loads `.env.local`, and the Playwright server gets every key of that file blanked (see Playwright below).

## The test database

- `compose.yaml` runs `postgres:18-alpine` on port 54329 with no volume.
- Vitest uses the database `bakery_test`, Playwright uses `bakery_e2e`. Both are created when missing. The URLs can be overridden with `TEST_DATABASE_URL` and `E2E_DATABASE_URL`, and the server part with `TEST_DATABASE_SERVER` (default `postgres://postgres:postgres@localhost:54329`).
- Helpers are in `tests/support/database.ts`, the one place that knows the URLs: `ensureDatabase`, `migrateDatabase` (the same migrator that production uses), `resetDatabase`, `assertDisposableDatabase` and `withPool(url, fn)` (a short-lived pool).
- Vitest's global setup (`tests/global-setup.ts`) migrates once. `tests/setup.ts` points `DATABASE_URL` at the test database, clears `BAKERY_FAKES`, sets a fixed test `BETTER_AUTH_SECRET`, and truncates every app table before each test file, so every file starts empty. Test files run one at a time because they share the database.
- The guard refuses to reset any database whose name does not end in `_test` or `_e2e`.
- In a test, get the database with `getDb()` from `@/db/client`: it is the production code path (`pg` + Drizzle). In Vitest, insert your own rows in the test; do not rely on the seed. (Playwright is different: it runs against the demo seed, so a change to the demo catalog updates `e2e/smoke.spec.ts`. The one test file that seeds on purpose is `src/db/seed.test.ts`: it calls `seedDemo(db)` after `setNow(...)`.)
- New tables: change `src/db/schema.ts`, run `npm run db:generate`, commit the SQL in `drizzle/`.

## The clock

`src/lib/clock.ts` is the only source of "now" in app code, in Europe/Prague.

- `now()` gives the current instant. `pragueDate()` and `pragueTime()` give the Prague calendar date (`YYYY-MM-DD`) and wall-clock time (`HH:mm`).
- Tests call `setNow("2026-12-01T10:00:00+01:00")` and `resetClock()` (put it in `afterEach`).
- A build with fakes can be given a fixed instant through `BAKERY_FIXED_NOW`. It is honoured only when `BAKERY_FAKES=1` and never when `VERCEL_ENV=production`. Playwright sets it to 2026-12-01 10:00 Prague time.

## The time check

An ESLint rule on `src/**` bans `Date.now()`, `new Date()` without arguments, `Date()` and `Temporal.Now`. Only `src/lib/clock.ts` is exempt. `src/lib/time-check.test.ts` runs ESLint on samples to prove the rule fires and the clock is exempt, and on the real app code (`src/**/*.{ts,tsx}`) to prove it has no violation, so `npm test` catches one too. CI also runs `npm run lint`.

## The dependency container and its fakes

`src/lib/services.ts` is how app code reaches outside services: `getServices().db`. It builds the services once, on the first call, and gives the real implementations by default and the fakes when `BAKERY_FAKES=1` (never in Vercel production). `isFakesMode` in `src/lib/container.ts` is the one place that rule lives; the clock uses it too. A Vitest test can replace single entries with `overrideServices({...})` and must call `resetServices()` afterwards. The mechanism is `createContainer` in `src/lib/container.ts`.

The entries are Postgres, which is real everywhere (tests included), and `turnstile`. A later ticket that adds an outside service adds one entry to `Services`, its real implementation and only the fake it needs.

### Turnstile

`getServices().turnstile.verify(token, ip)` says whether a checkout's bot check passed (`src/lib/turnstile.ts`).

- The real verifier posts to Cloudflare's `siteverify` with `TURNSTILE_SECRET_KEY`. It fails closed: no secret, an empty token, a network error or any answer that is not a clear success gives false, and with no secret or token it makes no network call. `src/lib/turnstile.test.ts` tests it with an injected `fetch`, so no test reaches Cloudflare.
- The fake accepts one token, `FAKE_TURNSTILE_TOKEN`, and rejects everything else. The container gives it in fakes mode, and the checkout form then shows no widget, only a hidden field with that token. That is how Playwright passes the check.
- A Turnstile also carries `widget`, the config the checkout form needs (`{ fake: true }` or `{ fake: false, siteKey }` from `NEXT_PUBLIC_TURNSTILE_SITE_KEY`), so the page never asks whether it runs in fakes mode. A Vitest test that goes through a route handler calls `overrideServices({ turnstile: createFakeTurnstile() })` in `beforeEach` and `resetServices()` in `afterEach`. A test that must see the check fail sends any other token.

### The rate limiter

`rateLimit(db, bucket, ip, { limit, windowMs })` in `src/lib/rate-limit.ts` is a sliding window in Postgres (table `rate_limit_hits`), because serverless instances share no memory. It reads `now()` from the clock, so a test moves the window with `setNow(...)`. Only allowed attempts are recorded, so the rule is exactly "at most `limit` per IP in any window": a refused attempt does not extend the wait and a flood adds no rows. The key is the SHA-256 of the IP, never the IP. `CHECKOUT_LIMIT` is 10 per hour, and the route checks it before Turnstile. A test sends the attempts and moves the clock; `src/lib/rate-limit.test.ts` holds the window rules and the 429 test in `src/app/api/checkout/route.test.ts` only shows that the route uses it.

### Route handler tests

A Route Handler is tested by calling its exported `POST` with a `NextRequest` (`new NextRequest("http://localhost/api/...", { method: "POST", body: formData, headers })`). The handler reads cookies and headers from that request and sets cookies on the `NextResponse`, never through `next/headers`, which only works inside Next's request scope. In the test, send the cart as `cookie: bakery8-cart=<encodeURIComponent(serialize(cart))>` and read the cookie back from `response.cookies`. `src/app/api/checkout/route.test.ts` is the example: the 403 and 429 answers and one smoke test that a valid checkout reaches the service. The file also pins the route's status mapping (409 with `next`, 422, 400): one row per answer of the service, which the checkout form relies on. The rules themselves are tested at the service.

### Staff routes and sessions

Staff routes must live under `src/app/staff/` or `src/app/api/staff/`, because the proxy matcher and the completeness check only look there. Every Staff page and Staff API route sits behind `src/proxy.ts` and also checks the session itself (`requireStaff` in pages and server actions, `getStaffMember` in route handlers), because the proxy must not be the only line of defence.

- **A Staff session in a test:** `staffCookie()` and `customerCookie()` from `tests/support/staff.ts` insert a user (role "owner", or none) with a credential account and sign in through Better Auth's own `signInEmail`. The result is the value of the `cookie` header: `new NextRequest(url, { method: "POST", headers: { cookie } })`. `sessionCookie(role)` makes any other role (ticket 26: "baker"). Vitest sets a fixed `BETTER_AUTH_SECRET` in `tests/setup.ts`.
- **The route list rule:** `src/staff/route-protection.test.ts` holds ONE list of every Staff page and Staff API route. A ticket that adds a route adds an entry (the route as its file path says it, with `[id]` in brackets, and a concrete URL; API entries also import their handler). The test walks the list through the proxy (no session and a Customer session: a page redirects to `/staff/prihlaseni?next=...`, an API route answers 401; the owner's session passes), checks the proxy matcher covers every URL, calls each API handler directly for its own 401, and fails when a `page.tsx` or `route.ts` under those folders has no entry (the sign-in page is the one exception). The proxy is tested by calling `proxy(new NextRequest(...))`, and the matcher with `unstable_doesMiddlewareMatch` from `next/experimental/testing/server`.
- **Staff screens stay Czech:** the proxy adds `STAFF_AREA_HEADER` to every Staff request it lets through, and `resolveLocale({ staffArea })` then answers Czech whatever the cookie or Accept-Language says, so next-intl applies Czech plural rules and `<html lang>` is "cs". It is tested in `src/i18n/locale.test.ts`, in the proxy tests of `src/staff/route-protection.test.ts` (every Staff URL gets the header) and in `e2e/staff.spec.ts` (an English browser still sees `lang="cs"` and "2 rezervace" on the Bake Plan).
- **Desk and status changes** are service tests against Postgres with the fake clock (`src/reservations/desk.test.ts`, `confirm-decline.test.ts`), including the No-show rule as the desk shows it (20:59 and 21:00 on the pickup day, a later day). The route has one smoke test (`src/app/api/staff/reservations/[id]/confirm/route.test.ts`).
- **Pickup at the counter** (ticket 08) is service tests against Postgres with the fake clock. `src/reservations/pickup.test.ts` covers `pickUpReservation` (a second call changes nothing, a pending one may be handed over, a cancelled one and a No-show are refused) and reads results back through `getCounterReservation`. `src/reservations/counter.test.ts` covers `searchOpen` (accents and case, a phone in several formats, a code with or without "R-", no picked-up, cancelled or No-show Reservations, a code that an older picked-up Reservation also had, the query cut at `SEARCH_MAX`) and `isExactQuery` (only a code or a phone number opens a Reservation at once). The packing list is tested in `src/reservations/desk.test.ts` and the pickup route has one smoke test (`src/app/api/staff/reservations/[id]/pickup/route.test.ts`). The tests of `pickup.test.ts`, `counter.test.ts`, `desk.test.ts` and the pickup route insert their rows with `insertCatalog` and `insertReservation` from `tests/support/reservation-rows.ts` (`confirm-decline.test.ts` makes its Reservations through the service). The camera scanner (`src/components/code-scanner.tsx`) is checked by hand on a phone or tablet: Playwright only checks that its button is on the page. Its Pickup Code parser, `parsePickupCode`, is tested through the search.
- **The Bake Plan and the overview** (ticket 09) are service tests against Postgres with the fake clock and hand-written rows (`insertCatalog` / `insertReservation`, your own `standard_schedule` rows, plain `user` rows for Staff members). `src/bake-plan/service.test.ts` covers the numbers (ADR 0001's 60 + 8 = 68, the ticket's fixture with a picked-up, a cancelled and a No-show Reservation, a late cancellation that goes to the counter, a Reservation made after the Cutoff), the lock at the Cutoff minute, a past day, and the visits: "new since your last visit" is per Staff member and per plan day. The page reads `lastPlanVisit`, builds the plan with `bakePlan(db, day, { since })` and a Server Action, `markPlanSeen` (`src/bake-plan/actions.ts`, called from the client component `PlanSeen`), records the visit afterwards with `recordPlanVisit`, because a render must not write. The service tests run that sequence by hand, and also check that a stored visit never moves backwards. `src/bake-plan/actions.test.ts` calls the action with `next/headers` mocked to carry a session cookie: it records for Staff, redirects to sign-in without a session or with a Customer's, ignores a day that is not a date, and clamps a future instant to now. `bakePlan` writes nothing and is what the print view uses. The texts are checked with `createTranslator` and `messages/cs.json`, so "Rohlík 14:30 — 68 (60 + 8 rezervací)" is pinned. `src/bake-plan/overview.test.ts` covers the 14-day window, the sums, `big`, `madeToOrder` and the "new since yesterday" boundary (00:00 Prague time). `src/bake-plan/plan.ts` is pure, but it is tested through the service. The print view must fit ONE A4 page: `e2e/staff.spec.ts` calls `page.pdf({ format: "A4", preferCSSPageSize: true })` on two days of the demo, today (Tuesday, 40 runs) and Saturday 2026-12-05 (42 Counter Stock runs plus a reserved cake, the fullest day of the demo), and counts the page objects in each PDF. It also waits for the hidden `plan-seen` marker before reloading the plan, so the "nothing changed" banner of the second visit is deterministic.
- **Playwright:** the server gets a fixed `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (`http://localhost:3210`) from `playwright.config.ts`. The `.env.local` blanking leaves the secret empty, and Better Auth refuses its default secret in a production build. `e2e/staff.spec.ts` signs in as the demo owner (public credentials, see `README.md`), confirms the seed's pending Reservation (Karolína Němcová), finds it on the packing list, searches "nemcova" at the counter (a list of one, then "Otevřít"), checks the pickup view, presses "Vydáno" and searches again to find nothing. She ends picked up.

### QR codes

QR codes are tested by their encoded string. `tests/support/qr.ts` has `decodeQr(png)`: it takes a PNG buffer or a `data:image/png;base64,...` URL and returns the text (`jsqr` on the pixels that `sharp` decodes). `src/lib/qr.test.ts` uses it on the output of `qrPng` and `qrDataUrl`, and the Playwright test reads the `src` of the confirmation page's image and compares the result with the short code.

## Seams for later tickets

Test at these seams, through the public interface, and test each business rule once, at the service.

| Seam | How it is tested |
| --- | --- |
| Availability | Pure and table-driven in Vitest: the Cutoff minute, the 9:00-20:45 range, the days the clocks change. `src/lib/availability.test.ts` (the rules, with `now` as an input and a small schedule in each test), `src/lib/cart.test.ts` (the cart state), `src/lib/clock.test.ts` (`pragueInstant`), `src/db/availability.test.ts` (the loader, against Postgres) and the cart test in `e2e/smoke.spec.ts` (against the demo seed). |
| Reservation service | Vitest against the test Postgres: limits, the trust rule, two Reservations racing for the last pieces, Pickup Code uniqueness, phone normalisation, cancelling. `src/reservations/service.test.ts` is the example (ticket 06 covers all of it except the trust rule, which is ticket 17). It checks results through the service's own `getReservation` and through `loadAvailabilityInput` + `runFor`, never raw SQL. The No-show rule is tested there with the fake clock (20:59 on the pickup day, 21:00, the next day). The race test opens every pooled connection first, so the competitors really overlap (it fails when the advisory lock is removed). |
| Web checkout | The route handler in Vitest (see Route handler tests): 403 on a failed Turnstile check, 429 on the 11th attempt, one smoke test. The form itself is covered by Playwright. |
| Assistant engine | Vitest with a scripted fake model: state transitions, server checks on the model's output, the fallback text, prompt injection, no personal data in the prompt. Real model quality is the eval set (ticket 12), not CI. |
| Webhook handlers | Recorded payloads fed to the handlers. Telegram with a fake Bot API client that checks the calls, Stripe with test-signed events. Duplicates must have no effect. |
| Bake Plan | Vitest against the test Postgres with the fake clock: run numbers, the Cutoff lock, the cancelled and No-show fixture, per-Staff visits (`src/bake-plan/service.test.ts`); the 14-day overview and its filter (`src/bake-plan/overview.test.ts`). The print view's one-page fit is a Playwright check. |
| Playwright | Three flows against a production build with fakes and a fixed clock: the smoke test (`e2e/smoke.spec.ts`), the guest Reservation with QR code and cancellation (`e2e/reservation.spec.ts`), and the Staff flow (`e2e/staff.spec.ts`: sign in, confirm, pack, the Bake Plan and its A4 print view, the overview, search, pick up, sign out). |

Language resolution (`src/i18n/locale.ts`) and the menu query (`src/db/menu.ts`) already have tests: use them as examples of a pure test and a Postgres test. The seed (`src/db/seed.test.ts`) is the example of a test that runs at several instants of the fake clock.

## The demo seed

`seedDemo(db)` (`src/db/seed.ts`, data in `src/db/demo-data.ts`) resets the demo in one transaction: it deletes every Reservation, upserts the catalog by slug and removes the Products and categories that are not in the demo data, replaces the Standard Schedule, upserts the opening hours, inserts about 30 Reservations relative to `now()` and makes sure the demo owner exists (its credentials are in `README.md`). It reads "now" from the clock, so a test sets the clock first. Never run `npm run db:seed` or `npm run db:migrate` while testing: they read `.env.local`, which points at production.

## Playwright

`playwright.config.ts` builds with `npm run build` (which does not migrate) and serves with `next start` on port 3210. `next build` and `next start` would load `.env.local`, so `playwright.config.ts` reads its key names (never the values) and passes each one as an empty string, which Next does not overwrite. Then the server gets the e2e `DATABASE_URL`, `BAKERY_FAKES=1` and `BAKERY_FIXED_NOW`. The database is seeded with the demo seed: `e2e/global-setup.ts` calls `setNow(E2E_FIXED_NOW)` and then `seedDemo` (`src/db/seed.ts`). `E2E_FIXED_NOW` (in `tests/support/database.ts`) is the one place that defines the fixed instant, and the server gets the same value as `BAKERY_FIXED_NOW`, so the Reservations are around the same "today" in the seed and in the app. Its readiness check is `/favicon.ico`, because the server starts before `e2e/global-setup.ts` has created, migrated, reset and seeded `bakery_e2e`. Browser tests that depend on the language set it with `test.use({ locale })`. Playwright's default browser language is `en-US`.

The specs share one seeded database and run in alphabetical order, so a test that creates a Reservation cancels it at the end (a cancelled Reservation takes nothing from a Bake Run) and leaves the availability as the seed made it. The checkout form runs against the fake Turnstile: it needs no widget and no Cloudflare keys.

All e2e checkouts come from one IP at the fixed instant, so they share one rate-limit window of 10. `e2e/reservation.spec.ts` makes 6 checkout attempts per run (its header comment counts them): keep the total of attempts per run at 10 or fewer. A test that needs a second Customer posts to `/api/checkout` directly with Playwright's `request` fixture, a `bakery8-cart` cookie built with `serialize` and the `FAKE_TURNSTILE_TOKEN`.
