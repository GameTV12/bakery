# 08: One contact block for a split Cart

**What to build:** On `/kosik` the parts of a split Cart stay separate boxes on the left, but the right column has one contact block: name, phone, note, Turnstile, the total and one "Rezervovat". That one press creates a Reservation for every part. The contacts are the same for every part, so the Customer types them once.

**Blocked by:** 02 Cart page /kosik

**Status:** ready-for-agent

**Tests first:**
- the reservation service: `createReservations` creates every part in one transaction, or none;
- the checkout route: one request with several parts, a part that fails, the rate limit counting each Reservation, `pay=card` with several parts, part lists that do not hold together;
- e2e: a split Cart is reserved with one press, the first Reservation's page links to the other and back, and both are cancelled; a Cart with a part that cannot be reserved shows the form with a disabled "Rezervovat" and the reason.

- [x] The right column has the sign-in box and one box "Kontaktní údaje" (no part number in its heading), whatever the number of parts. The part boxes on the left are as before.
- [x] With two or more parts, the contact block lists each part above "Celkem": the part's heading as its box has it ("Rezervace 1 · dnes") and its total. "Celkem" is the sum of all parts.
- [x] One "Rezervovat" sends every part (its index and the pickup the page shows) and creates all the Reservations, or none of them.
- [x] When a part cannot be reserved (no pickup, or a line that does not fit), the form stays (what was typed stays too), "Rezervovat" is disabled, and a line above it gives the reason.
- [x] A failure names its part when the Cart has two or more parts ("Rezervace 2: …"). When the last pieces of a part were taken meanwhile, that part's pickup moves to the next possible time and the Customer presses again.
- [x] "Zaplatit předem kartou" is on the form only when the Cart has one part. With more parts each Reservation's own page offers it, as it does today.
- [x] After the press the Customer is on the first Reservation's page. With two or more Reservations, each of their pages has a box "Další rezervace z tohoto košíku" that links to the others (code, pickup, status), sorted by pickup time. The box stays after cancelling one of them and after paying by card.
- [x] The rate limit counts Reservations, not presses: a Cart of three parts takes three of the ten checkouts an hour.
- [x] After the press the header's Cart item and the floating Cart button show the empty Cart, not the pieces that were just reserved.
- [x] Every new string is in all five languages.

## Comments

- Decided with the owner on 2026-12-14: the parts are reservations and stay visually separate; the contacts are the same for all of them, so there is one block.
- All or nothing: a Customer who presses one button expects the whole Cart to be reserved. If one part fails, nothing is created, so pressing again after a fix reserves everything once. The parts run inside one transaction: `createReservation` takes `Pick<Database, "select" | "transaction">`, so a transaction can be passed in, and Drizzle turns the inner transaction into a savepoint. All the bake-run locks of all the parts are taken first, in the one sorted order of `lockBakeRuns`, so two checkouts never wait for each other in a circle.
- A part that cannot be reserved blocks the press, as an unavailable item blocks a shop's checkout: the Customer changes its time, or removes what does not fit, and its box already says what is wrong.
- The card button stays for one part only, because one press can go to one Stripe page.
- The other Reservations of the press are remembered in a cookie (`bakery8-last-checkout`, the access tokens, path `/rezervace`), not in the address, so the links survive the redirects of cancelling and of Stripe. Only the browser that reserved sees them; each Reservation's own link works anywhere, as before.
- The cookie holds at most 10 parts (`MAX_CARTS`), and a forged cookie could hold 10. Counting each Reservation against the rate limit keeps the old bound of 10 Reservations an hour per IP.
- Found while checking this ticket: since tickets 02 and 05 the header and the floating Cart button kept the reserved pieces after a checkout, for one part too. The checkout route sets the Cart cookie, which the client router does not know about, and `router.push` keeps the shared layout of the Customer pages. A `router.refresh()` right after the push runs once the navigation is done (the router queues it) and renders that layout again.
- Done on 2026-12-14. The service's `createReservations` (`src/reservations/service.ts`) runs the parts in one transaction and reports the first that fails with its index. `POST /api/checkout` reads one `cart`/`date`/`time` per part and puts `cart` in the errors of a part. The form is `src/components/checkout-form.tsx` (`parts`, `blocked`), and the page `src/app/(customer)/kosik/page.tsx`. The cookie of the other Reservations is `src/reservations/last-checkout.ts` (`othersOf`), and the Reservation page renders the links. The e2e test of a split Cart comes from an IP of its own (`x-forwarded-for`), so its two Reservations do not use the checkouts that the other spec files share.
