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
