# 23: End-of-day feedback and suggested Counter Stock

**What to build:** (Could: build after tickets 01–22.) Each evening, Staff record the leftovers or the "sold out at" time for each Bake Run. The system suggests Counter Stock from the last four same weekdays, and the owner accepts or edits the suggestion. The seed adds eight weeks of synthetic history so the suggestions show up in the demo.

**Blocked by:** 09 Bake Plan and 14-day overview, 10 Owner settings: catalog, Standard Schedule and limits

**Status:** ready-for-agent

**Tests first:** a table test for the suggestion rule.

- [ ] An evening form per Bake Run takes either leftover pieces or the time it sold out.
- [ ] Each Bake Run gets a suggestion based on the last four same weekdays. Table test: a run that sold out at 11:00 gets more than its current Counter Stock, and one with 40% left gets less.
- [ ] The owner accepts a suggestion in one click or edits it. The accepted value updates the Standard Schedule or that day's override.
- [ ] Eight weeks of synthetic history are seeded.

## Comments

- From ticket 09: a Bake Run is identified by (Product, date, oven time); the plan's numbers (total, counter, reserved, locked) for a day come from `planDay` in `src/bake-plan/plan.ts` (pure) and `bakePlan(db, date)` in `src/bake-plan/service.ts`. A late cancellation does not shrink a run: its pieces go to the counter, so `counter` is the number to compare with what sold at the counter. A past day's plan still works.

- From ticket 10: one day's Counter Stock is `setDayStock(db, { productId, date, ovenTime, counterStock })` in `src/schedule/service.ts` (stored in `bake_run_overrides`, read by availability and by the Bake Plan through `runOfDay` / `runsOn` in `src/lib/availability.ts`), so "make 30 fewer tomorrow" is one call. It applies at once, also after the Cutoff. `updateRun` is the edit of a Standard Schedule entry; it follows the final-run rule: a run that is past its Cutoff on a bookable day keeps its numbers (written as that day's own numbers) when the entry changes. Use `dayRuns(db, date)` to read a day's runs with `standard`, `counterStock` and `overridden`; made-to-order Products have no Counter Stock and are not in it.
