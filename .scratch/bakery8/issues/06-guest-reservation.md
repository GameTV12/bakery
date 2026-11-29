# 06: Guest Reservation with a Pickup Code

**What to build:** A Guest checks out the cart and gets a confirmation page with the Pickup Code and a cancel button.
- Checkout asks for name, phone and an optional note, and is protected by Turnstile.
- Guest limits apply: over-limit Reservations wait for Staff to call, and very large ones are sent to the phone.
- Reserved quantities show up in their Bake Runs.

**Blocked by:** 05 Pickup time with real availability

**Status:** ready-for-agent

**Tests first:** reservation-service tests against the test database (limits, concurrency, Pickup Codes, phones), then the Playwright flow. This ticket adds the fake Turnstile and the rate limiter on the clock.

- [x] Checkout asks for name, phone and an optional note.
- [x] Phone numbers are normalised to E.164, with +420 as the default. Table test:
  - "777 123 456", "+420777123456" and "00420777123456" give the same number;
  - "+380 50 123 4567" keeps its own country code;
  - "123" is rejected.
- [x] Guest limits without paying: up to 500 Kč on the total and up to 10 pieces of each Product. Table test:
  - 500 Kč and 10 pieces are confirmed;
  - 501 Kč or 11 pieces create the Reservation as "Čeká na potvrzení", and the page says the bakery will call.
- [x] Above 2,500 Kč nothing is created, and the site asks the Customer to call the bakery. 2,500 and 2,501 Kč are both tested.
- [x] Two simultaneous Reservations for the last pieces of a run: exactly one succeeds, and the other is offered the next available time. Tested with real Postgres, run concurrently.
- [x] The Pickup Code (e.g. R-4821) is unique among open Reservations.
  - When the generator first returns a taken code, creation retries and succeeds.
  - Codes of picked-up or cancelled Reservations may be reused.
- [x] A failed Turnstile check returns 403 and creates nothing.
- [x] The 11th checkout from one IP within an hour returns 429 (fake clock).
- [x] The confirmation page shows:
  - the Pickup Code as a QR code, tested by its encoded string;
  - the short code;
  - the items, the total and the pickup time.
- [x] Cancelling from the confirmation page sets Zrušeno, and the items return to Counter Stock.
- [x] Reserved quantities are counted in the right Bake Runs.
- [x] Playwright covers menu → cart → reserve → confirmation with QR → cancel.

## Comments

- From ticket 03: the tables `reservations` and `reservation_items`, the enums `reservation_status` (pending, confirmed, picked_up, cancelled) and `reservation_channel` (web, telegram, phone) and the partial unique index on `pickup_code` (open Reservations only) already exist. The seed makes its Pickup Codes with a simple deterministic formula, which is not the app's code generator: write that one here.

- From ticket 05: for each item, `runFor(input, productId, { date, time })` in `src/lib/availability.ts` gives the Bake Run that serves the pickup, so `bakeDate` is the pickup date and `ovenTime` is `run.ovenTime` (what `reservation_items` stores), and `run.available` is what the Reservation may take (null = no limit before the Cutoff). When an item does not fit, `earliestPickup(input, [line], pickup)` is the next available time to offer. Load the input inside the transaction that creates the Reservation (`loadAvailabilityInput(tx, now())` in `src/db/availability.ts` takes a transaction), and lock what the race needs (for example `pg_advisory_xact_lock` per Product and bake date) before reading, so two Reservations for the last pieces see each other. The carts are the `bakery8-cart` cookie: `readCart()` in `src/cart/cookie.ts` returns `{ carts: [{ lines, pickup }] }` (one cart, or several after a split); checkout creates one Reservation per cart, using `planCart(...).pickup` when the cart has no chosen pickup, and writes the cookie back without the paid carts. Pieces already reserved are counted from every Reservation that is not cancelled, so the cancel button needs nothing else to return items to Counter Stock.

- From ticket 06 (built on 2026-11-29):
  - Built, all boxes ticked. A Guest adds to the cart, fills in name, phone and an optional note, passes Turnstile and gets `/rezervace/<access token>`: status, QR code, short code, items, total, pickup, note and a cancel button.
  - Where things are:
    - The service is `src/reservations/service.ts` (`createReservation`, `getReservation`, `cancelReservation`, `isAccessToken`).
    - The Guest limits are `src/reservations/limits.ts`, the code generator `src/reservations/pickup-code.ts`, the cancel server action `src/reservations/actions.ts`.
    - `src/lib/` got `phone.ts`, `rate-limit.ts`, `turnstile.ts`, `qr.ts` and `bakery.ts` (the fictional bakery phone, +420 700 000 000, for "Zavolejte nám").
    - The endpoint is `POST /api/checkout` (`src/app/api/checkout/route.ts`); the form is `src/components/checkout-form.tsx` with `turnstile-field.tsx`, shown by `cart-section.tsx` under each cart whose lines all fit at its pickup. Each cart (one Reservation) has its own form.
    - The page is `src/app/rezervace/[token]/page.tsx`. Migration `drizzle/0004_guest_reservation.sql` adds `reservations.access_token` (uuid, unique, default `gen_random_uuid()`, so existing rows got one) and the table `rate_limit_hits`.
  - Interface for later tickets:
    - `createReservation(db, { channel, name, phone, note, lines, pickup }, { pickupCode? })` returns `{ kind: "created", id, pickupCode, accessToken, status: "confirmed" | "pending" }`, `{ kind: "call_us" }` (nothing created), `{ kind: "unavailable", next: Pickup | null, productIds }` or `{ kind: "invalid", fields }`.
    - `getReservation(db, accessToken, locale?)` returns the Reservation with its items (localised names, `unitPriceMinor`), `totalMinor`, status (`"no_show"` when it is derived), pickup and note, or null.
    - `cancelReservation(db, accessToken)` returns whether it cancelled. It refuses a No-show (an open Reservation whose pickup day has closed), so a Guest cannot erase one from the confirmation page (ADR 0002). The page shows "Nevyzvednuto" without the QR code, the short code or the cancel button.
    - `normalizePhone(raw)` gives E.164 or null.
    - `isNoShow(reservation, closesAt, at)`, `isOpen(status)` and `OPEN_STATUSES` are in `src/reservations/status.ts`; `loadClosesAt(db)` is in `src/db/availability.ts`.
    - `qrPng(code)` / `qrDataUrl(code)` give the QR code of a Pickup Code.
    - `tests/support/qr.ts` has `decodeQr(png)`.
  - Choices:
    - Phones use `isPossible()`, not `isValid()`: the demo numbers are fictional.
    - `call_us` is decided before anything is written; the race lock is `pg_advisory_xact_lock(productId, yyyymmdd)` per Product, taken in sorted order before `loadAvailabilityInput(tx, now())`.
    - A pickup that is not even shaped like a date and time is `invalid`; one that is shaped right but gone is `unavailable` (with the next time).
    - The same Product on two lines, or a quantity outside 1..100, is `invalid` ("lines").
    - Name 1-100 characters, note at most 500.
    - A Pickup Code is "R-" and 4 digits; a taken code is skipped with `ON CONFLICT DO NOTHING` on the partial index, at most 20 tries.
    - The confirmation link is the access token, not the Pickup Code (there are only 9,000 codes). Cancelled and picked-up Reservations hide the QR code and the short code on the page, because a closed code can be reused.
    - After a cancel the page reloads through `redirect`. The page is `noindex`.
    - When checkout answers "unavailable" with a `next` pickup (someone took the last pieces), the form calls the `chooseTime` action with it. The cart then shows the new pickup where everything fits, so the form stays mounted and keeps the typed name, phone and note, and shows "Mezitím si někdo rezervoval poslední kusy…". With no `next` it says nothing can be picked up in the next 14 days. Playwright covers it with a second Customer posting to `/api/checkout`.
    - The rate limiter records only allowed attempts: at most 10 per IP in any hour, refused attempts add no rows and do not extend the wait.
    - `getServices().turnstile.widget` carries the form's Turnstile config (fake or the site key), so the page does not look at fakes mode itself.
    - `CheckoutAnswer` (exported from the route file) is the one type of the route's JSON, which the form reads.
    - The e2e checkouts share one IP and the fixed clock, hence one rate-limit window: `e2e/reservation.spec.ts` makes 6 checkout attempts per run, and the total must stay at 10 or fewer.
  - Not done:
    - Cancelling is always free: the "until the earliest Cutoff" refund rule needs payments (ticket 18).
    - The Guest limits apply to every channel for now; ticket 13 must skip them for Staff.
    - The real Turnstile widget and the real verifier were not run against Cloudflare (tests never call it; the verifier is tested with an injected `fetch`).
    - `rate_limit_hits` is pruned only when the same bucket is checked again, which is enough for 10 hits an hour.
  - Production: checkout fails closed (403) until the Turnstile keys exist. Run the setup wizard's stage 8 (Cloudflare Turnstile), put `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` into the Vercel env, and redeploy (the site key is inlined at build time). The deploy applies migration 0004 during the build.
