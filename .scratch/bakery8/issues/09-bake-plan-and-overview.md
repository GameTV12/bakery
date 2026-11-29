# 09: Bake Plan and 14-day overview

**What to build:** Bakers open "Plán pečení" for a day. They see:
- its Bake Runs by oven time, with totals (Counter Stock plus reserved);
- which runs are final because their Cutoff has passed;
- what changed since their last visit.

The plan can be printed. The owner also gets a 14-day overview of reserved quantities for buying ingredients.

**Blocked by:** 05 Pickup time with real availability, 07 Staff sign-in and the reservations desk

**Status:** ready-for-agent

**Tests first:** Bake Plan service tests with a hand-written fixture and the fake clock.

- [x] Each Bake Run shows its Product, oven time and total, e.g. "Rohlík 14:30 — 68 (60 + 8 rezervací)".
- [x] A fixture of three Reservations includes one cancelled Reservation and one No-show. The totals come out right, and the cancelled items are back in Counter Stock.
- [x] A run shows the lock exactly when now is at or after its Cutoff (fake clock).
- [x] "+N nové rezervace od …" is tracked per Staff member. After a visit and two new Reservations it shows +2, and another Staff member's count is not affected.
- [x] A print view fits on A4 for the kitchen.
- [x] The 14-day overview shows reserved quantities per day and Product, and when each Reservation came in.
- [x] The overview highlights big or made-to-order Reservations and has a "new since yesterday" filter.
- [x] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 05: for a Bake Run of the plan, `runFor(input, productId, { date, time: ovenTime })` in `src/lib/availability.ts` returns the run (a pickup exactly at the oven time uses that run) with `total` (Counter Stock plus the pieces reserved before the Cutoff, e.g. 60 + 8 = 68), `reservedBeforeCutoff`, `reservedAfterCutoff` and `cutoffAt`. The lock is `now >= run.cutoffAt` (the Cutoff moment counts as after it). `loadAvailabilityInput(db, at)` leaves out cancelled items (so they are back in Counter Stock) and items of days before the Prague date of `at`, so a plan or overview for an earlier day needs its own query. A No-show is not cancelled, so its items still count.

- From ticket 07: Staff pages live under `src/app/staff/` and are gated by `src/proxy.ts` (matcher `/staff/:path*`); a page must also call `await requireStaff(returnTo)` from `src/staff/guard.ts` first thing. Add the page and every Staff API route to the list in `src/staff/route-protection.test.ts`. `parseDay(raw, today)` in `src/staff/paths.ts` reads a `?den=` day. A print view must stay inside `/staff/...` so it is protected too.

- From ticket 08: "Vydáno" accepts any open Reservation that is not a No-show, so one for a later day can be handed over early. Its items still count in its own day's Bake Run, because availability counts every item that is not cancelled, so that day's Bake Plan still includes them. No picked-up time is stored: if the plan must leave early hand-overs out, this ticket would add a `picked_up_at`.

- From ticket 09 (built on 2026-11-29):
  - Built, all boxes ticked. Staff open "Plán pečení" (`/staff/peceni`, a day is `?den=YYYY-MM-DD`) for a day's Bake Runs by oven time, each as "Rohlík 14:30 — 68 (60 + 8 rezervací)" with "Uzávěrka 12:30" or "🔒 Konečné", a "+N ks nově" badge, and a banner "+2 nové rezervace od 14:05" (plus " · zrušeno: N") for what changed since their own last visit of that day. "Tisk plánu" opens `/staff/peceni/tisk`, a compact table that fits one A4 page (checked in Playwright with `page.pdf` on two days of the demo: Tuesday, today, with 40 runs, and Saturday 2026-12-05, the fullest day, with 42 Counter Stock runs plus a reserved cake). `/staff/prehled` is the 14-day overview: per day the reserved pieces per Product and the Reservations newest first ("Přijato 30. 11. 8:12"), big ones ("Velká rezervace") and made-to-order ones ("Na zakázku") highlighted with a background and a text badge, and the filter "Nové od včerejška" (`?nove=1`). The Staff header now has five links.
  - Where things are:
    - `src/bake-plan/plan.ts`: pure `planDay({ date, now, schedule, items, since })` returns the runs (`total`, `counter`, `reserved`, `locked`, `cutoffAt`, `newPieces`) and `changes` (`since`, `newReservations`, `cancelledReservations`; null on a first visit). `cutoffAt(date, ovenTime, cutoffHours)` was extracted from `runFor` into `src/lib/availability.ts` and `runFor` uses it.
    - `src/bake-plan/service.ts`: `bakePlan(db, date, { locale?, since? })` (read only, the print view uses it). Its own queries, not `loadAvailabilityInput`: the schedule joined with Products and categories in menu order, and every item with that bake date with its Reservation's `created_at`, status and `cancelled_at`.
    - `src/bake-plan/visits.ts`: `lastPlanVisit(db, staffId, date)` and `recordPlanVisit(db, staffId, date, at)` (an upsert that never moves a stored visit backwards). `src/bake-plan/actions.ts`: the Server Action `markPlanSeen(day, seenAt)` (checks the session itself with `requireStaff`, ignores a day that is not a date, clamps a future `seenAt` to now), called from the client component `src/components/plan-seen.tsx` in a `useEffect`, which then renders a hidden `data-testid="plan-seen"` marker. The page takes `seenAt = now()` before it reads anything, so Reservations made while it loads count as new next time.
    - Table `bake_plan_visits` (`user_id` text, FK to `user` with cascade; `plan_date` date; `visited_at`; primary key (user_id, plan_date)), migration `drizzle/0006_bake_plan_visits.sql`. `seedDemo` clears it.
    - `src/bake-plan/overview.ts`: `overview(db, { onlyNew, locale? })` returns `{ days, since }`; a day has `products` (menu order, with `madeToOrder`) and `reservations` (`createdAt`, derived `status`, `items`, `madeToOrder`, `big`). It builds the Reservation views with `loadDeskReservations`.
    - Pages `src/app/staff/peceni/page.tsx`, `peceni/tisk/page.tsx`, `prehled/page.tsx`; `src/components/print-button.tsx` (client, `window.print()`); `src/i18n/instant.ts` (`instantLabel(instant, referenceDate)`: "14:05", or "30. 11. 14:05" on another day), `src/i18n/long-date.ts` (`longDateLabel`, shared with `StaffDayNav`); `MENU_ORDER` in `src/db/menu.ts` is the one menu sort used by `getMenu`, the plan and the overview; paths `planPath`, `planPrintPath`, `overviewPath` in `src/staff/paths.ts`; messages `BakePlan`, `BakePlanPrint`, `Overview` and `StaffHeader.plan` / `overview`. `@page { size: A4 portrait; margin: 10mm }` is in `src/app/globals.css`, and the root layout's body is `print:block print:min-h-0` and its footer compact in print.
    - Tests: `src/bake-plan/service.test.ts`, `actions.test.ts`, `overview.test.ts`, `src/i18n/instant.test.ts`, the new routes in `src/staff/route-protection.test.ts`, a seed test for the visits, and the Bake Plan / print / overview steps in `e2e/staff.spec.ts`. `insertReservation` in `tests/support/reservation-rows.ts` takes an optional `ovenTime`.
  - Interface for later tickets:
    - The numbers of a day are `bakePlan(db, date)` in `src/bake-plan/service.ts`; the pure part is `planDay`. A run exists only where the Standard Schedule has an entry for that Product and oven time on that weekday (Reservations of a removed run vanish from the plan).
    - `overview(db, { onlyNew })` for reserved pieces per day and Product over the next 14 days.
  - Choices:
    - A Reservation cancelled before the run's Cutoff shrinks the run (its pieces are back in Counter Stock, so the total drops). One cancelled at or after the Cutoff does not: the dough is made, so the total stays and the counter gets the pieces. A Reservation made after the Cutoff does not raise the total: it takes from the counter. If the schedule was edited so that more is reserved than the run holds, `counter` is 0 and `total` equals `reserved`.
    - `reserved` counts every Reservation that is not cancelled, so picked-up ones, No-shows and early hand-overs (ticket 08) stay in their own day's run; no `picked_up_at` column was added.
    - A run with total 0 (a cake nobody reserved) is left out of the plan and the print view.
    - A visit is stamped with the instant before the plan's data is read, so a Reservation made while the page loads shows as new next time instead of being missed.
    - The visit is recorded by a Server Action after the page has loaded, not while rendering (the Next 16 guides on prefetching and data security say a render must not write: Next may render or prefetch a page nobody looks at). The print view records nothing and shows no banner.
    - `runFor` no longer returns `total`: availability decides what can be reserved, and what the oven bakes (`total`) is the Bake Plan's number only (`planDay`). The after-Cutoff share is still taken from the scheduled Counter Stock: pieces cancelled late go to walk-ins and do not raise what Reservations may take.
    - "Last schedule row wins" is the same everywhere: `loadAvailabilityInput` and the plan read the schedule in id order, and `planDay` picks each run with `servingRun`.
    - The made-to-order badge reads "Na zakázku" (the glossary avoids "order" for a Reservation).
    - The demo footer stays on paper (compact); `@page` in `globals.css` sets A4 and 10 mm margins for every printed page.
    - "Big" follows `decideByLimits` on the stored prices, so ticket 10's configurable limits change the highlighting with no further work. "New since yesterday" means created at or after yesterday 00:00 Prague time.
    - The overview shows every derived status except confirmed (pending, picked up, No-show) as text; the brief only asked for pending.
  - Not done:
    - Real printing on paper and the print preview of other browsers are not checked; the one-page fit is measured with Chromium's `page.pdf`.
    - The banner counts a Reservation as new only if its run is still in the schedule.
    - No per-day Counter Stock overrides yet (ticket 10); the plan reads `standard_schedule` directly.
