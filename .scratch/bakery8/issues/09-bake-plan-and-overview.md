# 09: Bake Plan and 14-day overview

**What to build:** Bakers open "Plán pečení" for a day. They see:
- its Bake Runs by oven time, with totals (Counter Stock plus reserved);
- which runs are final because their Cutoff has passed;
- what changed since their last visit.

The plan can be printed. The owner also gets a 14-day overview of reserved quantities for buying ingredients.

**Blocked by:** 05 Pickup time with real availability, 07 Staff sign-in and the reservations desk

**Status:** ready-for-agent

**Tests first:** Bake Plan service tests with a hand-written fixture and the fake clock.

- [ ] Each Bake Run shows its Product, oven time and total, e.g. "Rohlík 14:30 — 68 (60 + 8 rezervací)".
- [ ] A fixture of three Reservations includes one cancelled Reservation and one No-show. The totals come out right, and the cancelled items are back in Counter Stock.
- [ ] A run shows the lock exactly when now is at or after its Cutoff (fake clock).
- [ ] "+N nové rezervace od …" is tracked per Staff member. After a visit and two new Reservations it shows +2, and another Staff member's count is not affected.
- [ ] A print view fits on A4 for the kitchen.
- [ ] The 14-day overview shows reserved quantities per day and Product, and when each Reservation came in.
- [ ] The overview highlights big or made-to-order Reservations and has a "new since yesterday" filter.
- [ ] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 05: for a Bake Run of the plan, `runFor(input, productId, { date, time: ovenTime })` in `src/lib/availability.ts` returns the run (a pickup exactly at the oven time uses that run) with `total` (Counter Stock plus the pieces reserved before the Cutoff, e.g. 60 + 8 = 68), `reservedBeforeCutoff`, `reservedAfterCutoff` and `cutoffAt`. The lock is `now >= run.cutoffAt` (the Cutoff moment counts as after it). `loadAvailabilityInput(db, at)` leaves out cancelled items (so they are back in Counter Stock) and items of days before the Prague date of `at`, so a plan or overview for an earlier day needs its own query. A No-show is not cancelled, so its items still count.

- From ticket 07: Staff pages live under `src/app/staff/` and are gated by `src/proxy.ts` (matcher `/staff/:path*`); a page must also call `await requireStaff(returnTo)` from `src/staff/guard.ts` first thing. Add the page and every Staff API route to the list in `src/staff/route-protection.test.ts`. `parseDay(raw, today)` in `src/staff/paths.ts` reads a `?den=` day. A print view must stay inside `/staff/...` so it is protected too.

- From ticket 08: "Vydáno" accepts any open Reservation that is not a No-show, so one for a later day can be handed over early. Its items still count in its own day's Bake Run, because availability counts every item that is not cancelled, so that day's Bake Plan still includes them. No picked-up time is stored: if the plan must leave early hand-overs out, this ticket would add a `picked_up_at`.
