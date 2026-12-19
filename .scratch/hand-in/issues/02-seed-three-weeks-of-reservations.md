# 02: Seed three weeks of Reservations

**What to build:** The seed fills every day from 7 days back to 13 days ahead with 6–12 Reservations at different hours. It keeps the hand-written story Reservations and adds generated ones.

**Blocked by:** 01 Remove Telegram

**Status:** ready-for-agent

**Tests first:**
- Seed tests (`src/db/seed.test.ts`) for the full seed:
  - every day from −7 to +13 has 6–12 Reservations, at no fewer than 4 different hours;
  - past days have picked-up, Cancelled and No-show (confirmed) Reservations; future days have confirmed, pending and Cancelled ones;
  - every pending Reservation is today or later and over the Guest limit, as now;
  - some Reservations are paid by bank transfer (QR Platba), one or two of them are refunded, and none are paid by card. `payment_state` matches what `syncPaymentState` gives for the payments;
  - at least one cake on every three days in a row;
  - no Bake Run has more reserved pieces than it holds: availability is never below zero;
  - ADR 0001's example holds: today's 14:30 Rohlík run is 68 (60 + 8);
  - seeding twice on the same day gives the same Reservations;
  - Pickup Codes stay distinct.
- Replace the old bounds (20–30 Reservations, −3..+7) with these.
- A test that the e2e seed (the story only) is unchanged.

- [x] The 30 story Reservations in `DEMO_RESERVATIONS` stay as they are.
- [x] A pure, deterministic generator adds Reservations per day until each day reaches its target of 6–12. The target is also fixed by the date.
- [x] The generated Reservations follow the rules in the spec: what the bakery bakes that day, a Bake Run at or before the pickup time, within capacity, statuses by day, web and phone channels, a made-to-order cake with a note every few days, and plausible notes on some.
- [x] Names come from a fixed list in the languages of the story (Czech, Slovak, Vietnamese, Ukrainian, Russian), and phone numbers from +420 700 000 131 upward. No generated number belongs to two Customers, so that no generated Customer becomes a Regular or collects No-shows by accident.
- [x] Bank transfer payments look like the ones that `simulate-payment` makes, and a refunded one has `refunded_at` set.
- [x] `seedDemo` takes an option for the story only, and `e2e/global-setup.ts` uses it.
- [x] The seed still runs in one transaction, and the 56 days of Run Results stay.

## Comments

- Seed: `src/db/seed.ts` (`seedDemo`), `src/db/demo-data.ts` (`DEMO_RESERVATIONS` and the comment about the Guest limit and ADR 0001), and `e2e/global-setup.ts`.
- Payments: `src/payments/service.ts` (`syncPaymentState`), the `payments` table in `src/db/schema.ts`, and the desk's `simulate-payment` and refund routes under `src/app/api/staff/reservations/[id]/`.
- Availability: `src/lib/availability.ts` and `src/db/availability.ts`. Check the capacity with the same code the website uses, not with a copy of it.
- The e2e tests pin the story (Karolína first on the desk, "Rohlík 14:30 — 68 (60 + 8 rezervací)", and others), which is why they keep the story only.
- Never run `npm run db:seed`: it writes to the production database through `.env.local`.
- Done on 2026-12-19:
  - The generator is `src/db/demo-generated.ts`, a pure function of the date with a mulberry32 PRNG. It counts the story towards each day's target and takes items only from a Bake Run that serves the pickup, within its Counter Stock. A made-to-order cake has no Counter Stock, so nothing limits it.
  - `FROZEN_RUNS` in `src/db/demo-data.ts` keeps today's 14:30 Rohlík run at 68 (60 + 8).
  - `seedDemo(db, { storyOnly: true })` is the e2e seed.
  - The full seed writes about 184 Reservations in about 0.5 s on the local test database.
