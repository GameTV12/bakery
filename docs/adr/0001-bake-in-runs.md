# Bake in runs, not per reservation

Products come out of the oven in **Bake Runs** at set times. A **Reservation** is set aside from the latest run before its pickup time instead of being baked for it, because bakers work in batches and a small bakery gets many small reservations for nearby times. For example, 3 rohlíky for 15:30 and 5 for 15:45 belong in one 14:30 run of 68 (60 **Counter Stock** + 8 reserved), not in two tiny jobs. Each run has a **Cutoff**: until then, reserved quantities are added on top of its Counter Stock; after it, the run is fixed and new reservations can only take Counter Stock.

## Considered Options

- **Bake for each reservation**, ready just before pickup: freshest, but it splits the oven into many tiny jobs and nothing can be planned the night before.
- **One cutoff a day plus a lead time in days per product** (our first idea, e.g. 18:00 the day before): simple, but it can't serve "this afternoon" and makes every product wait a day.

## Consequences

- "Fresh" means "from the latest run before your pickup time". Where freshness at a given hour matters, the owner adds a run, e.g. 15:00 for after-work pickups.
- The night shift needs no special case: its runs simply have early Cutoffs.
- Made-to-order products such as cakes are runs with no Counter Stock and a Cutoff days ahead, which is also when their ingredients must be bought.
