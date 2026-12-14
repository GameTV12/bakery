# 03: Menu grid, search, Category filter, sorting and loading in chunks

**What to build:** The menu becomes a wide grid of new cards with search, a Category filter and sorting kept in the URL. Cards load 20 at a time, and "Přidat" becomes a stepper.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:**
- unit tests for one pure function that filters, sorts and searches the menu: no diacritics ("rohlik" finds "Rohlík"), case, Category, price up and down, ties keep the menu's order;
- unit tests for reading and writing the URL parameters;
- unit tests for the stepper's "which line to decrease" rule;
- an e2e test: search, filter, sort, scroll to load more, and add with the stepper.

- [x] The grid shows 1 column, 2 from 640px, 3 from 768px and 4 from 1024px, with no Category headings.
- [x] The card follows `DESIGN.md`: photo with the badge, Category label, name, description, earliest pickup, price, and "Přidat".
- [x] Above the grid sit a search box (name in the current language), a Category select ("Vše" first and default, then the Categories in menu order) and a sort select ("Doporučené" default, "Cena: od nejnižší", "Cena: od nejvyšší"). They update the list at once, without a page load.
- [x] The state is in the URL: `q`, `typ` (Category slug), and `razeni` (`cena-vzestupne` or `cena-sestupne`; absent means Doporučené). Back and a shared link restore it.
- [x] The first 20 cards show. The next 20 load when the end of the grid comes into view, with a "Zobrazit další" button as a fallback. Any change to the filters starts again at 20.
- [x] No match shows a short message with a way to clear the filters.
- [x] After the first "Přidat", the card shows `− n +`. n is the Product's pieces across all Cart parts, "−" takes one from the last part holding it, and at 0 it turns back into "Přidat".
- [x] Every new string is in all five languages.

## Comments

- The menu is loaded by `getMenu(db, locale)` in `src/db/menu.ts` (Categories in order, each with Products; `MENU_ORDER`). Pass a flat list with each Product's Category name and slug, and its earliest pickup (computed today in `src/app/page.tsx` with `earliestPickup`), to one client component that does the filtering. Category slugs are in `src/db/demo-data.ts`.
- Cart actions: `addToCart`, `changeQuantity` and `removeLine` in `src/cart/actions.ts`. Cart state: `src/lib/cart.ts`.
- 42 Products: no server search and no API. The chunking is only for the screen.
- Done on 2026-12-14. The pure parts are in `src/lib/menu-filter.ts` (`filterMenu`, `readMenuQuery`, `menuQueryString`) and `src/lib/cart.ts` (`productPieces`, `lastLineOf`); the client component is `src/components/menu-grid.tsx`. It keeps the query in local state, so typing stays instant, writes the URL with `replaceState(null, …)` (Next syncs `useSearchParams` only when the state argument is not its own), and follows the params when they change by a navigation from outside, such as the header's logo. The select prefixes "Typ:" and "Řazení:" are visible from 640px and sr-only below it. The e2e helpers (`card`, `findCard`, `addToCart`) are in `tests/support/menu.ts`: Products past the first 20 are reached by searching.
