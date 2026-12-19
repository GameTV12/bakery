# 05: A date picker on the Staff day screens

**What to build:** Every Staff screen that works by day gets a date picker with "Zobrazit" next to its day links.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- An e2e test on the desk: pick a date in the picker, press "Zobrazit", and the desk shows that day (`?den=`). The day links still work.
- An e2e test on Návrhy: the picker's `min` is tomorrow and its `max` is the screen's last day.
- A unit test for any pure helper that turns `first` and `last` into `min` and `max`.

- [x] `StaffDayNav` has a GET form to the screen's own path (`path()`). The form has a label ("Datum"), `<input type="date" name="den">` holding the shown day, `min` and `max` from `first` and `last`, and a "Zobrazit" button.
- [x] The six screens get it: the desk, Balení, Plán pečení, Večer, Pult na jeden den and Návrhy.
- [x] The separate date forms of Pult na jeden den and Návrhy go.
- [x] The day in words and "← Předchozí den", "Dnes", "Další den →" stay.
- [x] It works without JavaScript, and fits a Pixel 7 in one or two rows.
- [x] Its strings are in the `Staff` namespace in all five languages. Move the existing "date" and "show" strings there instead of adding copies.

## Comments

- `src/components/staff-day-nav.tsx`. The day paths are in `src/staff/paths.ts` (`deskPath`, `packingPath`, `planPath`, `eveningPath`, `dayStockPath`, `suggestionsPath`), and each reads `?den=`.
- The forms to replace are in `src/app/staff/nastaveni/den/page.tsx` (`min={today}`) and `src/app/staff/nastaveni/navrhy/page.tsx` (`min={tomorrow} max={last}`). Pass those bounds to `StaffDayNav` as `first` and `last`, if they aren't passed already.
- Give the input `key={day}`, as the old forms did, so that it shows the new day after a navigation.
- Done on 2026-12-19:
  - The form is in `StaffDayNav`. Its label is the existing "Den" string, moved to `Staff` with "Zobrazit".
  - Bounds: none on the desk, Balení and Plán pečení. Večer runs from today minus `EVENING_DAYS_BACK` to today, Pult na jeden den from today, and Návrhy from tomorrow to today plus `SUGGESTION_DAYS_AHEAD`.
