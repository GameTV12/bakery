# 07: Recipe rows with "+" and "−"

**What to build:** Every row of the recipe form has "+", which adds an empty row below it, and "−", which removes it. A Product without a recipe starts with one empty row, not three.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- Unit tests for the pure row operations:
  - the first rows are the recipe's rows, or one empty row;
  - "+" inserts an empty row right below;
  - "−" removes that row;
  - "−" on the only row leaves one empty row.
- Update the e2e test of recipes (`e2e/staff.spec.ts`, ticket 24's), on a Pixel 7:
  - open the Rohlík's recipe and press "+" on a row: an empty row appears below it;
  - fill the new row in and press "−" on it, then save;
  - the recipe is as the seed had it.

- [ ] `RecipeForm` is a client component with its rows in state, inside the existing `ActionForm`.
- [ ] Each row has its fields as now, plus "+" and "−" buttons with aria-labels ("Přidat řádek pod", "Odebrat řádek") and a 44px touch target.
- [ ] After "+", the focus moves to the new row's first field. After "−", it moves to the row above, or to the first row.
- [ ] `EMPTY_ROWS = 3` goes.
- [ ] The form posts the same field names as now, so the server action doesn't change and empty rows are still skipped.
- [ ] The rows fit a Pixel 7 without sideways scrolling.
- [ ] New strings are in all five languages.

## Comments

- `src/components/recipe-form.tsx` (now a server component inside the client `ActionForm`), the action that saves it, and the e2e test at `e2e/staff.spec.ts` (about lines 961–1019).
- Keep a stable `key` per row (an id made when the row is created), not the index, so that typed values stay with their row when a row above is removed.
