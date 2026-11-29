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

Today the only entry is Postgres, which is real everywhere, tests included. A later ticket that adds an outside service adds one entry to `Services`, its real implementation and only the fake it needs.

## Seams for later tickets

Test at these seams, through the public interface, and test each business rule once, at the service.

| Seam | How it is tested |
| --- | --- |
| Availability | Pure and table-driven in Vitest: the Cutoff minute, the 9:00-20:45 range, the days the clocks change. `src/lib/availability.test.ts` (the rules, with `now` as an input and a small schedule in each test), `src/lib/cart.test.ts` (the cart state), `src/lib/clock.test.ts` (`pragueInstant`), `src/db/availability.test.ts` (the loader, against Postgres) and the cart test in `e2e/smoke.spec.ts` (against the demo seed). |
| Reservation service | Vitest against the test Postgres: limits, the trust rule, two Reservations racing for the last pieces, Pickup Code uniqueness, phone normalisation. |
| Assistant engine | Vitest with a scripted fake model: state transitions, server checks on the model's output, the fallback text, prompt injection, no personal data in the prompt. Real model quality is the eval set (ticket 12), not CI. |
| Webhook handlers | Recorded payloads fed to the handlers. Telegram with a fake Bot API client that checks the calls, Stripe with test-signed events. Duplicates must have no effect. |
| Playwright | Three flows against a production build with fakes and a fixed clock: the smoke test (`e2e/smoke.spec.ts`), the guest Reservation with QR code and cancellation, and one Staff flow (confirm, search, pick up). |

Language resolution (`src/i18n/locale.ts`) and the menu query (`src/db/menu.ts`) already have tests: use them as examples of a pure test and a Postgres test. The seed (`src/db/seed.test.ts`) is the example of a test that runs at several instants of the fake clock.

## The demo seed

`seedDemo(db)` (`src/db/seed.ts`, data in `src/db/demo-data.ts`) resets the demo in one transaction: it deletes every Reservation, upserts the catalog by slug and removes the Products and categories that are not in the demo data, replaces the Standard Schedule, upserts the opening hours, inserts about 30 Reservations relative to `now()` and makes sure the demo owner exists (its credentials are in `README.md`). It reads "now" from the clock, so a test sets the clock first. Never run `npm run db:seed` or `npm run db:migrate` while testing: they read `.env.local`, which points at production.

## Playwright

`playwright.config.ts` builds with `npm run build` (which does not migrate) and serves with `next start` on port 3210. `next build` and `next start` would load `.env.local`, so `playwright.config.ts` reads its key names (never the values) and passes each one as an empty string, which Next does not overwrite. Then the server gets the e2e `DATABASE_URL`, `BAKERY_FAKES=1` and `BAKERY_FIXED_NOW`. The database is seeded with the demo seed: `e2e/global-setup.ts` calls `setNow(E2E_FIXED_NOW)` and then `seedDemo` (`src/db/seed.ts`). `E2E_FIXED_NOW` (in `tests/support/database.ts`) is the one place that defines the fixed instant, and the server gets the same value as `BAKERY_FIXED_NOW`, so the Reservations are around the same "today" in the seed and in the app. Its readiness check is `/favicon.ico`, because the server starts before `e2e/global-setup.ts` has created, migrated, reset and seeded `bakery_e2e`. Browser tests that depend on the language set it with `test.use({ locale })`. Playwright's default browser language is `en-US`.
