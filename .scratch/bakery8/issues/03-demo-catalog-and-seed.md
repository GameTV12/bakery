# 03: Demo catalog, Standard Schedule and seed

**What to build:** The full demo data, so the menu shows the whole catalog and the Staff screens are never empty:
- about 40 Products of a Prague bakery (breads, pastry, sweet and savoury buns, cakes);
- the Standard Schedule of Bake Runs;
- opening hours every day, 9:00–21:00;
- demo Reservations around the current date.

**Blocked by:** 02 Walking skeleton

**Status:** ready-for-agent

**Tests first:** a seed test against the test database.

- [ ] About 40 Products with realistic Czech names, short descriptions, categories and prices in Kč including VAT (e.g. rohlík, chléb, koláč, croissant, vánočka, cakes).
- [ ] Every Product has one or more Bake Runs in the Standard Schedule (oven time, weekdays, Cutoff as hours before, Counter Stock).
- [ ] Cakes are made-to-order: no Counter Stock, and a Cutoff days ahead.
- [ ] Opening hours are every day, 9:00–21:00, Europe/Prague.
- [ ] The seed creates Reservations for today and the next days, relative to the clock, covering every status.
- [ ] Running the seed twice leaves the same row counts and no duplicate Pickup Codes (tested).
- [ ] The seed creates the demo owner account, and its credentials go in the README.
