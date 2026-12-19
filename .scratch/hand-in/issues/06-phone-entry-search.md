# 06: Search in "Přidat z menu"

**What to build:** In phone entry, "Přidat z menu" becomes a search field over a list of Products, each with "+". It gets space between it and the assistant.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- Unit tests for the filter:
  - diacritics and case don't matter ("rohlik" and "ROHLÍK" find Rohlík);
  - part of a word matches;
  - an empty query gives every Product by Category, in menu order;
  - no match gives an empty list.
- An e2e test in phone entry:
  - type "rohlik" and press "+" on Rohlík twice, and the draft has Rohlík, 2 ks;
  - a Product that can't be reserved is greyed out and has no "+";
  - the assistant and the picker don't touch: there is at least 16px between them.

- [x] A search field labelled "Hledat v menu" sits above a list.
- [x] Each row has the name, the price and "+", with an aria-label such as "Přidat 1 ks: Rohlík". "+" adds 1 piece. Pressed again, it adds another.
- [x] An empty search shows Category headings with their Products.
- [x] The list has a fixed height (about 24rem) and scrolls, so the page below doesn't jump while typing.
- [x] A Product that can't be reserved in the next 14 days is greyed out, says so (the existing `productNotBookable` text), and has no "+".
- [x] The quantity field goes. Staff change quantities in the draft's lines.
- [x] The assistant and the picker get the page's gap (`gap-6`).
- [x] New strings are in all five languages.

## Comments

- `src/components/phone-menu-picker.tsx` (`PhoneMenu`, `PhoneProduct` with `bookable`) and its place in `src/components/phone-entry.tsx`: the `fieldset` that holds `AssistantChat` and `PhoneMenuPicker`. The redesign removed the old `mb-8` from between them.
- Folding: `fold` in `src/lib/fold.ts`, as `filterMenu` in `src/lib/menu-filter.ts` uses it.
- Done on 2026-12-19:
  - The filter is `filterPhoneMenu` in `src/components/phone-menu-filter.ts`.
  - The list is 24rem tall (`h-96`), and its rows carry `data-product-id`.
  - The story seed has no Product that can't be reserved, so the greyed-out row is checked in the owner's catalog test, with "Perníková chaloupka" before it has a Bake Run.
