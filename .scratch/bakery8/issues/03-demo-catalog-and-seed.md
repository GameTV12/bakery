# 03: Demo catalog, Standard Schedule and seed

**What to build:** The full demo data, so the menu shows the whole catalog and the Staff screens are never empty:
- about 40 Products of a Prague bakery (breads, pastry, sweet and savoury buns, cakes);
- the Standard Schedule of Bake Runs;
- opening hours every day, 9:00–21:00;
- demo Reservations around the current date.

**Blocked by:** 02 Walking skeleton

**Status:** ready-for-agent

**Tests first:** a seed test against the test database.

- [x] About 40 Products with realistic Czech names, short descriptions, categories and prices in Kč including VAT (e.g. rohlík, chléb, koláč, croissant, vánočka, cakes).
- [x] Every Product has one or more Bake Runs in the Standard Schedule (oven time, weekdays, Cutoff as hours before, Counter Stock).
- [x] Cakes are made-to-order: no Counter Stock, and a Cutoff days ahead.
- [x] Opening hours are every day, 9:00–21:00, Europe/Prague.
- [x] The seed creates Reservations for today and the next days, relative to the clock, covering every status.
- [x] Running the seed twice leaves the same row counts and no duplicate Pickup Codes (tested).
- [x] The seed creates the demo owner account, and its credentials go in the README.

## Comments

- From ticket 03 (done on 2026-11-29):
  - Tables (`src/db/schema.ts`, migration `drizzle/0001_demo_catalog_and_seed.sql`): `products.made_to_order`; `standard_schedule` (`product_id`, `weekdays` integer[] in ISO numbering 1 = Monday ... 7 = Sunday, `oven_time` "HH:mm", `cutoff_hours`, `counter_stock`; several rows may share a Product and oven time with different weekdays); `settings` (one row, id 1: `opens_at`, `closes_at` "HH:mm"); `reservations` (status enum pending | confirmed | picked_up | cancelled, channel enum web | telegram | phone where phone = entered by Staff, `pickup_date` date as a string, `pickup_time` "HH:mm", `created_at`, `cancelled_at`); `reservation_items` (quantity, `unit_price_minor`, and `bake_date` + `oven_time` which, with the Product, name the Bake Run the item takes from); Better Auth's `user`, `session`, `account`, `verification` (`user.role`, nullable).
  - All times of day are "HH:mm" text on the Prague wall clock and all dates are Prague calendar dates (YYYY-MM-DD strings), never JS Dates. No-show is not stored: it is a confirmed or pending Reservation whose pickup day has closed. Pickup Codes are unique among open Reservations through a partial unique index.
  - The seed (`seedDemo(db)` in `src/db/seed.ts`, data in `src/db/demo-data.ts`) resets the demo in one transaction: it deletes every Reservation and every catalog change that is not in the demo data, so a table added later that references Products, categories or Reservations must be handled there too. Products and categories are upserted by slug, so IDs stay stable. The demo has 42 Products in 5 categories (slugs chleby, pecivo, sladke, slane, dorty) and 30 Reservations from 3 days back to 7 days ahead.
  - Owner account: `majitel@bakery8.test` / `bakery8-demo` (`DEMO_OWNER` is exported from the seed and is also in `README.md`, which a test keeps in sync). The seed hashes the password with Better Auth's own `hashPassword`, inserts the user and a credential account when missing, and resets the password and `role = "owner"` on every run. `createAuth(db)` in `src/lib/auth.ts` is the Better Auth instance (sign-up disabled).
  - Production is deployed and seeded (2026-11-29): `vercel deploy --prod --yes` applied migration 0001 to Neon during the build, then `npm run db:seed` loaded the demo. https://bakery8.vercel.app shows the 42 Products in 5 categories, and Neon holds the 30 demo Reservations and the owner. The seed moves the demo Reservations to today, so re-run it before sending the link.
  - The e2e instant is `E2E_FIXED_NOW` in `tests/support/database.ts`, used by Playwright's config and global setup.
