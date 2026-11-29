# 05: Pickup time with real availability

**What to build:** The Customer builds a cart from the menu and picks a pickup date and time.
- The site shows when each Product can be ready.
- The cart defaults to the earliest time everything is ready and names the item that sets it.
- When items fall on different days, the cart offers a one-click split into two Reservations.

All of it comes from the Bake Runs model (ADR 0001).

**Blocked by:** 03 Demo catalog, Standard Schedule and seed

**Status:** ready-for-agent

**Tests first:** table-driven Vitest tests of the availability module, using the fake clock. Each test builds its own small schedule instead of using the full seed.

- [x] The cart supports add, remove and change quantity, and survives a reload.
- [x] Pickup times run from 9:00 to 20:45 in 15-minute steps, Europe/Prague. 8:45 and 21:00 are rejected.
- [x] A Reservation for time T takes from the latest Bake Run that comes out at or before T. A pickup exactly at the oven time uses that run; one minute earlier uses the previous run.
- [x] Before a run's Cutoff, the reserved quantity is added on top of its Counter Stock. The Cutoff moment itself counts as after: a Reservation one minute before the Cutoff adds to the run, and one at the Cutoff doesn't.
- [x] After the Cutoff, Reservations take at most the configured share of Counter Stock, rounded down (50% of 25 = 12).
  - Pieces already reserved after the Cutoff count toward the share.
  - Tested cases: share 0%, share 100%, and Counter Stock 0.
  - Beyond the share, the next run or another day is offered.
- [x] Cutoffs are elapsed hours before the oven time. One test on each 2026 clock-change day (29 March, 25 October) pins this.
- [x] Made-to-order Products can still be reserved one minute before their Cutoff. After it, the earliest possible day is returned.
- [x] A cart with a rohlík for today and a cake that is ready in 4 days at the earliest:
  - returns the cake's day as the earliest pickup;
  - names the cake as the item that sets it;
  - offers "Rozdělit na 2 rezervace", which splits it into two carts, each with its own earliest time.
- [x] The design examples pass:
  - the 14:30 rohlík run with 60 Counter Stock + 8 reserved = 68;
  - 100 rohlíky after the Cutoff of a run with 120 Counter Stock are capped at 60.

## Comments

- From ticket 03: the Standard Schedule is the `standard_schedule` table (`weekdays` ISO 1 = Monday ... 7 = Sunday, `oven_time` "HH:mm", `cutoff_hours`, `counter_stock`), the opening hours are the single `settings` row (`opens_at`, `closes_at` "HH:mm"), and Reservation items carry their Bake Run as `bake_date` + `oven_time` (with the Product). All times are Prague wall-clock text and dates are YYYY-MM-DD strings. The seed has a small `latestRun` helper that picks the latest run at or before a pickup time: reuse it or replace it with the availability module, so there is one rule.

- From ticket 05 (built on 2026-11-29):
  - Built, all boxes ticked. The rules are one pure module, `src/lib/availability.ts`: no database, no clock reads, `now` is part of its input. `src/db/availability.ts` loads its input (`loadAvailabilityInput(db, at)` takes a database or a transaction, reads the Standard Schedule, the `settings` row and the items of Reservations that are not cancelled and bake today or later, with `created_at` as `reservedAt`; a missing settings row falls back to `DEFAULT_SETTINGS`, 09:00/21:00/50). `src/lib/cart.ts` is the pure cart state. `src/cart/` has the cookie (`bakery8-cart`: httpOnly, lax, 30 days) and the server actions. The UI is `src/app/page.tsx` (earliest pickup and an add button on each card), `src/components/cart-section.tsx` and `src/components/pickup-form.tsx`; the formatter of "dnes v 10:00" / "so 5. 12. v 9:00" is `src/i18n/pickup.ts` and `pickup-format.ts`. The cart is a cookie and not localStorage, so all time logic stays on the server, the fixed clock works in Playwright and the cart works before hydration.
  - Interface of `availability.ts`: `pickupTimes(hours)`, `isPickupTime(time, hours)`, `bookableDates(input)`, `isBookable(input, pickup)` (a valid slot on today..today+13 in Prague whose instant is at or after now, so a pickup needs no notice beforehand), `servingRun(entries, date, time)` (the seed uses it too: the old `latestRun` is gone), `runFor(input, productId, pickup)` -> `{ productId, bakeDate, ovenTime, cutoffAt, counterStock, reservedBeforeCutoff, reservedAfterCutoff, total, available }` or null (`available` is null before the Cutoff = no limit, otherwise `max(0, floor(counterStock * share / 100) - reservedAfterCutoff)`), `earliestPickup(input, lines, from?)`, `planCart(input, lines, chosen?)` -> `{ earliest, setBy, pickup, lines: [{ productId, quantity, earliest, run, ok, next }], split }`. `pragueInstant`, `addDays` and `isoWeekday` are in `src/lib/clock.ts`.
  - `settings.after_cutoff_share_percent` (integer, default 50, CHECK 0..100) is new (migration `drizzle/0003_after_cutoff_share.sql`); the seed writes 50 explicitly, so a reseed resets it. Ticket 10 adds the editor.
  - A Cutoff is the oven instant minus `cutoffHours` elapsed hours, so a 06:00 run on 2026-03-29 with 24 h has its Cutoff at 05:00 on the 28th and one on 2026-10-25 at 07:00 on the 24th (both tested). Before the Cutoff the quantity is not limited at all; limits are ticket 06's.
  - Not done: no checkout (ticket 06); the cart does not check a quantity against anything before the Cutoff.
  - Production is deployed (2026-11-29). `vercel deploy --prod --yes` applied migration 0003 to Neon during the build, and the existing settings row got 50 from the column default, so no reseed was needed. https://bakery8.vercel.app shows the earliest pickup and the add button on all 42 Product cards.
