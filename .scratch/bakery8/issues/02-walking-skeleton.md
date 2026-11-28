# 02: Walking skeleton: the menu on the live site

**What to build:** A site deployed on Vercel that shows the bakery's menu from the database, in Czech, with the language switcher for en/vi/uk/ru already wired up (strings may stay Czech until ticket 21). The team works test-first, so this ticket also builds the test infrastructure every later ticket relies on.

**Blocked by:** 01 Setup wizard for accounts and keys

**Status:** ready-for-agent

**Tests first:** a Playwright smoke test that opens the menu, and a Vitest test for the language fallback.

- [x] The production URL shows Products from Neon, grouped by category.
- [x] Czech is the default. Browser-language detection and the switcher work, and an unknown language such as "de" falls back to Czech (tested).
- [x] The footer reads "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje."
- [x] The layout is mobile-first.
- [x] Test database: Vitest runs against a real Postgres (a Neon branch or a local container) that is reset between test files. ~~The same tests run in GitHub Actions on every push.~~ Dropped on 2026-11-28: there is no CI, and the tests run locally.
- [x] Clock: one clock module, in Europe/Prague, is the only source of "now" in app code, and tests can set it. A check fails when app code reads the system time directly.
- [x] Fakes: outside services are reached through one dependency container, so tests can inject fakes. Later tickets add only the fake they need (model, Telegram, Stripe, Turnstile, Deepgram).
- [x] Playwright runs against a build that uses the fakes and a fixed clock.
- [x] A short testing guide in the repo names the seams (availability, reservation service, assistant engine, webhook handlers, Playwright). It also states the rule that tests call no real outside service except Postgres.

## Comments

- From ticket 01 (setup done on 2026-11-28):
  - Vercel: the CLI is signed in, and this repo is linked to the project `bakery8` (`.vercel/project.json`). The project was created with `vercel project add` before the app existed, so its framework preset is probably unset: set `"framework": "nextjs"` in `vercel.json` or in the project settings when deploying.
  - Neon: the project `bakery8` (aws-eu-central-1, Postgres 18). Its pooled connection string is `DATABASE_URL` in `.env.local`. It is not in Vercel's environment yet, so add it there (`vercel env add DATABASE_URL production`) before the first deploy.
  - `PRODUCTION_URL` in `.env.local` is `https://bakery8.vercel.app`, which was unused when checked. Confirm the domain after the first production deploy.
  - Only these are set up so far. The other services wait for their own tickets: re-run `scripts/setup.sh` then.
- From ticket 02 (done on 2026-11-28):
  - Production: https://bakery8.vercel.app shows the seeded menu from Neon. `DATABASE_URL` is in Vercel's production env. `vercel.json` sets framework nextjs, region fra1 and the build command `npm run db:migrate && npm run build`, so later migrations reach Neon on deploy. `.vercelignore` keeps `.env*` out of uploads. Deploy with `vercel deploy --prod --yes`. By hand: `npm run db:migrate` and `npm run db:seed` (both read `.env.local`, so they hit Neon). A preview deploy has no `DATABASE_URL`, so its build would fail at the migration step.
  - Scaffold: Next.js 16 (read `node_modules/next/dist/docs/` first, as `AGENTS.md` says). I removed the scaffold's `cacheComponents` and Geist fonts: the menu is simply dynamic, and system fonts cover Czech. Scripts: dev, build, start, lint, typecheck, test, test:e2e, test:db (starts the Postgres in `compose.yaml`), db:generate, db:migrate, db:seed.
  - Clock: `src/lib/clock.ts` (`now()`, `setNow()`, `resetClock()`, `pragueDate()`, `pragueTime()`). ESLint bans the system time elsewhere in `src/`. The fixed instant for e2e is `BAKERY_FIXED_NOW`, honoured in fakes mode only.
  - Container: `src/lib/services.ts` (`getServices()`, `overrideServices()`, `resetServices()`), built on `src/lib/container.ts`. Only `db` exists so far. Add each later service as one entry in `Services`, with its fake. Fakes mode is `BAKERY_FAKES=1`.
  - Test DB: `tests/support/database.ts` (ensure, migrate, reset, guard), `tests/global-setup.ts`, `tests/setup.ts`, `vitest.config.mts`. Tests use `getDb()` from `@/db/client`. For schema changes edit `src/db/schema.ts`, run `npm run db:generate` and commit `drizzle/`.
  - No CI: GitHub Actions was dropped after the ticket was built, and `.github/workflows/ci.yml` is gone. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e` locally before each commit (see `docs/testing.md`).
  - Languages: `src/i18n/locale.ts` (`resolveLocale`, `LOCALES`, `ENDONYMS`), `src/i18n/localized.ts` (`localize`: JSONB text with the Czech fallback), `src/i18n/request.ts` (next-intl config), `src/i18n/actions.ts` (the switcher's server action). Every locale loads `messages/cs.json` until ticket 21. Prices are haléře in `products.price_minor`, shown with `formatPrice` (`src/i18n/price.ts`).
  - Seed: `src/db/seed.ts` (`seedMenu`, 8 Products, upsert by slug). Ticket 03 replaces it.
  - The Playwright readiness probe is `/favicon.ico`, because the server starts before the global setup seeds the database. See `docs/testing.md`.
  - The Playwright server gets every key of `.env.local` blanked (`playwright.config.ts`), so the e2e build never sees real secrets.
  - Playwright runs against the demo seed: ticket 03 must update the smoke test's expectations (`e2e/smoke.spec.ts`) when it replaces the seed.
  - Open: `pg` prints a warning about `sslmode=require` in Neon's connection string (harmless for now). `.env.example` does not list the optional `TEST_DATABASE_URL` and `E2E_DATABASE_URL`.
