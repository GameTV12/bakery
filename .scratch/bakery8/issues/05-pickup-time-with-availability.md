# 05: Pickup time with real availability

**What to build:** The Customer builds a cart from the menu and picks a pickup date and time.
- The site shows when each Product can be ready.
- The cart defaults to the earliest time everything is ready and names the item that sets it.
- When items fall on different days, the cart offers a one-click split into two Reservations.

All of it comes from the Bake Runs model (ADR 0001).

**Blocked by:** 03 Demo catalog, Standard Schedule and seed

**Status:** ready-for-agent

**Tests first:** table-driven Vitest tests of the availability module, using the fake clock. Each test builds its own small schedule instead of using the full seed.

- [ ] The cart supports add, remove and change quantity, and survives a reload.
- [ ] Pickup times run from 9:00 to 20:45 in 15-minute steps, Europe/Prague. 8:45 and 21:00 are rejected.
- [ ] A Reservation for time T takes from the latest Bake Run that comes out at or before T. A pickup exactly at the oven time uses that run; one minute earlier uses the previous run.
- [ ] Before a run's Cutoff, the reserved quantity is added on top of its Counter Stock. The Cutoff moment itself counts as after: a Reservation one minute before the Cutoff adds to the run, and one at the Cutoff doesn't.
- [ ] After the Cutoff, Reservations take at most the configured share of Counter Stock, rounded down (50% of 25 = 12).
  - Pieces already reserved after the Cutoff count toward the share.
  - Tested cases: share 0%, share 100%, and Counter Stock 0.
  - Beyond the share, the next run or another day is offered.
- [ ] Cutoffs are elapsed hours before the oven time. One test on each 2026 clock-change day (29 March, 25 October) pins this.
- [ ] Made-to-order Products can still be reserved one minute before their Cutoff. After it, the earliest possible day is returned.
- [ ] A cart with a rohlík for today and a cake that is ready in 4 days at the earliest:
  - returns the cake's day as the earliest pickup;
  - names the cake as the item that sets it;
  - offers "Rozdělit na 2 rezervace", which splits it into two carts, each with its own earliest time.
- [ ] The design examples pass:
  - the 14:30 rohlík run with 60 Counter Stock + 8 reserved = 68;
  - 100 rohlíky after the Cutoff of a run with 120 Counter Stock are capped at 60.

## Comments

- From ticket 03: the Standard Schedule is the `standard_schedule` table (`weekdays` ISO 1 = Monday ... 7 = Sunday, `oven_time` "HH:mm", `cutoff_hours`, `counter_stock`), the opening hours are the single `settings` row (`opens_at`, `closes_at` "HH:mm"), and Reservation items carry their Bake Run as `bake_date` + `oven_time` (with the Product). All times are Prague wall-clock text and dates are YYYY-MM-DD strings. The seed has a small `latestRun` helper that picks the latest run at or before a pickup time: reuse it or replace it with the availability module, so there is one rule.
