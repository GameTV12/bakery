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

- [x] `RecipeForm` is a client component with its rows in state, inside the existing `ActionForm`.
- [x] Each row has its fields as now, plus "+" and "−" buttons with aria-labels ("Přidat řádek pod", "Odebrat řádek") and a 44px touch target.
- [x] After "+", the focus moves to the new row's first field. After "−", it moves to the row above, or to the first row.
- [x] `EMPTY_ROWS = 3` goes.
- [x] The form posts the same field names as now, so the server action doesn't change and empty rows are still skipped.
- [x] The rows fit a Pixel 7 without sideways scrolling.
- [x] New strings are in all five languages.

## Comments

- `src/components/recipe-form.tsx` (now a server component inside the client `ActionForm`), the action that saves it, and the e2e test at `e2e/staff.spec.ts` (about lines 961–1019).
- Keep a stable `key` per row (an id made when the row is created), not the index, so that typed values stay with their row when a row above is removed.
- Done on 2026-12-19:
  - The row operations are in `src/recipes/rows.ts`: `initialRows`, `insertBelow` and `removeRow`.
  - The form keeps its inputs uncontrolled, keyed by a stable row id, and gets its texts from the page as `labels`.
  - "+" and "−" sit below each row's fields, so a row fits a Pixel 7.
  - The e2e test is now at about lines 1043–1100 of `e2e/staff.spec.ts`. A Product without a recipe starting with one empty row is covered by the unit test only.
