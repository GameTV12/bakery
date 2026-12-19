# 01: Remove Telegram

**What to build:** The Telegram bot, the Mini App and Telegram sign-in go, with their tests, data and docs (ADR 0003). The trust rule follows ADR 0002 as updated: a verified identity is a Google account or a phone number that Staff entered.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- Rewrite the trust tests (`src/reservations/trust.test.ts`):
  - a signed-in Customer's history is their user's Reservations;
  - a number that Staff entered has as its history the "phone" Reservations with that number;
  - a number typed on the website is never a key;
  - no history merges with another.
- A migration test: on a database with a Reservation of channel "telegram" and an `account` row of the Telegram provider, after the migration:
  - the Reservation is "web";
  - the account row is gone;
  - the Telegram tables and `reservations.telegram_user_id` are gone.
- Update the seed test's "uses every channel" to web and phone.

- [x] No Telegram code is left: no routes, components, fakes, recorded updates, scripts or npm scripts. `git grep -il telegram` finds only the ADRs, `docs/research/`, `.scratch/`, the old migrations and their snapshots.
- [x] The website, the Staff pages, checkout, Google sign-in and web voice work as before.
- [x] One new migration does what the spec says: drops the tables, the column with its index and the enum value (its rows become "web"), and deletes the Telegram `account` rows.
- [x] `TrustCustomer` has no `telegramUserId`, and `PHONE_VERIFIED_CHANNELS` is only "phone".
- [x] The seed's Reservations of channel "telegram" become "web".
- [x] The desk has no "Telegram" channel label, and no Telegram string is left in the five languages.
- [x] The JPEG copies of the photos are gone: `public/products/*.jpg`, `productJpegPath`, and the JPEG output of `npm run photos`.
- [x] `scripts/setup.sh` with its test, `.env.example`, `docs/features.md`, `docs/testing.md` and `DESIGN.md` have no Telegram parts. Leave the README to ticket 11, except where its tests need a change.
- [x] Tickets 14, 15 and 16 of `.scratch/bakery8/issues/` get a comment that ADR 0003 removed them and that the last version is commit fcbe214. Tickets 17, 20 and 22 get one for their Telegram parts: Telegram sign-in, Telegram voice, and the bot link in the README.
- [x] Lint, typecheck, Vitest and Playwright pass.

## Comments

- What uses Telegram outside its own modules (from `git grep -c -i telegram`):
  - `src/insights/unmet.ts` imports `reason()` from `src/telegram/log.ts`. Move `reason()` to a neutral module without `TelegramError`.
  - `src/app/api/checkout/route.ts` imports `currentAccount` from `src/telegram/init-data.ts` for the Mini App, and sets `telegramUserId`. The `"telegram"` error and its 401 go too.
  - `src/lib/services.ts` builds the Telegram service and its fake.
  - `src/lib/rate-limit.ts`, `src/voice/transcribe.ts`, `src/assistant/engine.ts`, `src/assistant/present.ts` and `src/components/product-photo.tsx` mention Telegram only in comments. Fix the comments.
  - `src/app/layout.tsx` wraps the page in `TelegramMiniApp`, and `globals.css` has the `html[data-telegram]` theme.
  - Also: `src/components/checkout-form.tsx`, `customer-sign-in.tsx`, `floating-widgets.tsx` and `leave-for-payment.ts`; `src/app/(customer)/kosik/page.tsx` and `rezervace/[token]/page.tsx`; `src/app/staff/page.tsx` (`channelTelegram`).
  - Identity: `src/identity/customer.ts`, `identity.ts`, `fake.ts`, `fake-keys.ts`, and `src/lib/auth.ts`.
  - Tests and support: `tests/support/telegram.ts`, `init-data.ts` and `staff.ts`, `e2e/mini-app.spec.ts`, `e2e/sign-in.spec.ts`, `playwright.config.ts`, and `tests/recorded/telegram/`.
  - Data: `src/db/schema.ts` (`reservationChannel`, `telegramUserId` and its index, `telegramPhones`, `telegramChats`, `telegramUpdates`), `src/db/demo-data.ts`, and `src/db/photos.ts`.
- Postgres cannot drop an enum value. The migration creates the new type, casts the column, and drops the old type, after it updates the rows. Check the SQL that drizzle-kit generates, and write it by hand if it doesn't do this. CI runs Postgres 18. This session's local test server is Postgres 16 on port 54329.
- Never run `npm run db:seed` or `npm run db:migrate`: through `.env.local` they write to the production database. The tests use their own databases.
- Done on 2026-12-19:
  - The migration is `drizzle/0017_natural_edwin_jarvis.sql`, ordered by hand. Its test, `src/db/migration-0017.test.ts`, runs on a database of its own (`bakery_migration_test`).
  - `reason()` moved to `src/lib/log-reason.ts`.
  - `src/lib/cookie-options.ts` existed only for the Mini App (SameSite=None, Partitioned), so it went. The cart, language and last-checkout cookies are Lax.
  - A signed-in Customer no longer has a phone to prefill, because only Telegram gave one.
