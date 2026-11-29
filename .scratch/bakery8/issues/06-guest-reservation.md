# 06: Guest Reservation with a Pickup Code

**What to build:** A Guest checks out the cart and gets a confirmation page with the Pickup Code and a cancel button.
- Checkout asks for name, phone and an optional note, and is protected by Turnstile.
- Guest limits apply: over-limit Reservations wait for Staff to call, and very large ones are sent to the phone.
- Reserved quantities show up in their Bake Runs.

**Blocked by:** 05 Pickup time with real availability

**Status:** ready-for-agent

**Tests first:** reservation-service tests against the test database (limits, concurrency, Pickup Codes, phones), then the Playwright flow. This ticket adds the fake Turnstile and the rate limiter on the clock.

- [ ] Checkout asks for name, phone and an optional note.
- [ ] Phone numbers are normalised to E.164, with +420 as the default. Table test:
  - "777 123 456", "+420777123456" and "00420777123456" give the same number;
  - "+380 50 123 4567" keeps its own country code;
  - "123" is rejected.
- [ ] Guest limits without paying: up to 500 Kč on the total and up to 10 pieces of each Product. Table test:
  - 500 Kč and 10 pieces are confirmed;
  - 501 Kč or 11 pieces create the Reservation as "Čeká na potvrzení", and the page says the bakery will call.
- [ ] Above 2,500 Kč nothing is created, and the site asks the Customer to call the bakery. 2,500 and 2,501 Kč are both tested.
- [ ] Two simultaneous Reservations for the last pieces of a run: exactly one succeeds, and the other is offered the next available time. Tested with real Postgres, run concurrently.
- [ ] The Pickup Code (e.g. R-4821) is unique among open Reservations.
  - When the generator first returns a taken code, creation retries and succeeds.
  - Codes of picked-up or cancelled Reservations may be reused.
- [ ] A failed Turnstile check returns 403 and creates nothing.
- [ ] The 11th checkout from one IP within an hour returns 429 (fake clock).
- [ ] The confirmation page shows:
  - the Pickup Code as a QR code, tested by its encoded string;
  - the short code;
  - the items, the total and the pickup time.
- [ ] Cancelling from the confirmation page sets Zrušeno, and the items return to Counter Stock.
- [ ] Reserved quantities are counted in the right Bake Runs.
- [ ] Playwright covers menu → cart → reserve → confirmation with QR → cancel.

## Comments

- From ticket 03: the tables `reservations` and `reservation_items`, the enums `reservation_status` (pending, confirmed, picked_up, cancelled) and `reservation_channel` (web, telegram, phone) and the partial unique index on `pickup_code` (open Reservations only) already exist. The seed makes its Pickup Codes with a simple deterministic formula, which is not the app's code generator: write that one here.

- From ticket 05: for each item, `runFor(input, productId, { date, time })` in `src/lib/availability.ts` gives the Bake Run that serves the pickup, so `bakeDate` is the pickup date and `ovenTime` is `run.ovenTime` (what `reservation_items` stores), and `run.available` is what the Reservation may take (null = no limit before the Cutoff). When an item does not fit, `earliestPickup(input, [line], pickup)` is the next available time to offer. Load the input inside the transaction that creates the Reservation (`loadAvailabilityInput(tx, now())` in `src/db/availability.ts` takes a transaction), and lock what the race needs (for example `pg_advisory_xact_lock` per Product and bake date) before reading, so two Reservations for the last pieces see each other. The carts are the `bakery8-cart` cookie: `readCart()` in `src/cart/cookie.ts` returns `{ carts: [{ lines, pickup }] }` (one cart, or several after a split); checkout creates one Reservation per cart, using `planCart(...).pickup` when the cart has no chosen pickup, and writes the cookie back without the paid carts. Pieces already reserved are counted from every Reservation that is not cancelled, so the cancel button needs nothing else to return items to Counter Stock.
