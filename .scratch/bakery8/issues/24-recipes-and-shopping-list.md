# 24: Recipes and a shopping list

**What to build:** (Could: build after tickets 01–22.) The owner stores a simple recipe for each Product, with ingredient amounts per piece. From the Bake Plans and the 14-day overview, the app builds a shopping list for the next N days.

**Blocked by:** 09 Bake Plan and 14-day overview

**Status:** ready-for-agent

**Tests first:** a shopping-list test with a literal example.

- [x] A recipe editor per Product: each ingredient with its amount and unit per piece.
- [x] A shopping list for a chosen number of days ahead, summed per ingredient over the planned Bake Runs. A literal example passes: 100 rohlíků × 50 g of flour + 20 koláčů × 80 g of flour = 6.6 kg of flour.
- [x] Made-to-order Reservations are included as soon as they come in.
- [x] The seed includes recipes for the demo Products.

## Comments

- From ticket 09: the shopping list can sum `total` of `bakePlan(db, date)` (`src/bake-plan/service.ts`) over N days, and made-to-order Reservations already show in the owner's overview (`overview(db, { onlyNew })` in `src/bake-plan/overview.ts`, per day and Product) as they come in. Note that `overview` reads only today and the next 13 days and only Reservations, not Counter Stock; the plan's `total` includes Counter Stock.

- From ticket 24 (built on 2026-12-02):
  - A Recipe is the `recipe_ingredients` rows of a Product (migration 0014): a name, an amount per ONE piece (up to 3 decimals) and a unit `g`, `ml` or `ks`. `setRecipe` in `src/recipes/service.ts` replaces the whole recipe at once.
  - The Shopping List (`shoppingList` in `src/recipes/service.ts`, the sum in the pure `shoppingLines` in `src/recipes/shopping.ts`) sums the `total` of every run of `bakePlan(db, date)` from tomorrow over 1–13 days (default 7), so a made-to-order Reservation counts as soon as it comes in. Today is not included: its baking is already bought for.
  - Ingredients sum by the same name (any case) in the same unit; the form offers the names already used so they are typed the same way. Products with pieces and no recipe are listed as not counted.
  - The demo recipes are in `src/db/demo-recipes.ts`; they reach a database only with the demo seed.
