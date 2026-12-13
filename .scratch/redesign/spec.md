# Spec: Bakery8 redesign

**Status:** ready-for-agent

Settled in a grilling session on 2026-12-13/14. Terms follow `GLOSSARY.md`, which gained **Category** and **Cart** in this session. The look is in `DESIGN.md` at the repo root, and the approved picture is `.scratch/redesign/mockup.html`.

## Problem Statement

The owner (the user) finds the current website ugly and hard to use.
- The page is a narrow 768px column with two cards per row.
- The language switcher is a row of five buttons.
- The AI chat sits above the menu.
- The Cart is at the bottom of a long page.
- The menu has no search, no sorting and no filter.
- The Product photos are neutral placeholders, because AI image generation was refused (no card on the AI Gateway).

## Solution

A new look and a new page structure for the Customer pages, and the same look for the Staff pages:
- a sticky header with a logo, the address and three nav items;
- a wide menu with 4 cards per row, search, Category filter, sorting and loading in chunks;
- a Cart page and an AI assistant page;
- a floating Cart widget and AI chat widget in the bottom-right corner;
- real stock photos with a credits page.

## User Stories

### Header and footer
1. As a Customer, I see the Bakery8 logo, the name and the address "nám. J. z Poděbrad 0/0" on the left of a sticky header.
2. As a Customer, clicking the address opens the Jiřího z Poděbrad metro station in a maps app. On Android the system offers me a choice of map apps, on an iPhone it opens Apple Maps, and on a computer it opens Google Maps in a new tab.
3. As a Customer, I see "AI asistent", "Košík (n)" and the language menu on the right of the header.
4. As a Customer, I pick the language from a dropdown that shows the current language's code and lists the five languages by their own names.
5. As a Customer on a phone, I open a burger menu with AI asistent, Košík, Jazyk and the address. Jazyk opens a modal with the five languages.
6. As Staff, I find the Staff sign-in through the "Pro personál" link in the footer.
7. As a Customer, I find who made each photo through the "Zdroje fotografií" link in the footer.

### Menu
8. As a Customer on a wide screen, I see 4 Product cards per row: 3 on a tablet, 2 on a small tablet, 1 on a phone.
9. As a Customer, I search Products by name in my language, and diacritics don't matter ("rohlik" finds "Rohlík").
10. As a Customer, I filter by Category. "Vše" is the default.
11. As a Customer, I sort by "Doporučené" (the menu's order, the default), price low to high, or price high to low.
12. As a Customer, my search, filter and sort are kept in the URL, so Back and shared links keep them.
13. As a Customer, I see the first 20 cards, and the next 20 load as I scroll to the end.
14. As a Customer, each card shows the photo, Category, name, description, earliest pickup, price, and "Přidat". After the first click, "Přidat" turns into a `− n +` stepper.

### Cart
15. As a Customer, the Cart has its own page `/kosik`, with its parts, pickup times, contact form, Turnstile and "Rezervovat".
16. As a Customer, I sign in with Google or Telegram on the Cart page ("Přihlaste se, nebo pokračujte jako host"), not in the header.
17. As a Customer, a Cart button bottom-right shows how many pieces I have, and opens a small Cart panel above it.
18. As a Customer, in the Cart panel I change quantities with − / +, remove a line with ×, see the total, and go to `/kosik` with "K rezervaci".

### AI assistant
19. As a Customer, the AI assistant has its own page `/asistent`.
20. As a Customer, a chat button sits to the right of the Cart button and opens the chat panel above them. Opening one panel closes the other.
21. As a Customer, the widget and the page share one conversation, which survives moving between pages in the same tab.
22. As a Customer, I can always see which panel is open, because its button is filled and the panel points at it.
23. As a Customer, the chat button is hidden on `/asistent`, and the Cart button is hidden on `/kosik`.

### Photos
24. As a Customer, I see real photos of the Products from free stock libraries, still labelled "ilustrační foto".
25. As anyone, I see on `/zdroje-fotografii` each photo's Product, author, source page, license and whether it was cropped.

### Staff
26. As Staff, my pages use the same colours, fonts, width and controls, with their layout unchanged.

## Implementation Decisions

- **Scope:** the Customer pages (menu, `/kosik`, `/asistent`, `/zdroje-fotografii`, `/rezervace/[token]`) get the new structure. The Staff pages only get the new look.
- **Look:** `DESIGN.md`. Colour tokens are Tailwind v4 theme colours in `src/app/globals.css`. The fonts are Lora and Inter through `next/font/google`, self-hosted at build time. The Telegram theme override in `globals.css` must cover the new tokens, as it covers amber and stone today.
- **Logo:** variant A of the mockup, a stem with a "3" to its right, so it reads as B and hints at 8. It is one React SVG component in accent colour in the header, and white on an accent rounded tile as the favicon (`src/app/icon.svg` or similar).
- **Shared Customer layout:** the header and footer move out of `src/app/page.tsx` into one layout shared by the Customer pages (for example a route group). Staff pages keep `staff-header.tsx`.
- **Address link:** the text is "nám. J. z Poděbrad 0/0" in every language. A pure function picks the link from the user agent:
  - Android: a `geo:` URI with the station's coordinates and name;
  - iOS: `https://maps.apple.com/?q=…&ll=…`;
  - anything else: `https://www.google.com/maps/search/?api=1&query=…`.
  The server renders the Google link, and the client swaps it on Android and iOS. The station is Jiřího z Poděbrad (metro A), at about 50.0779, 14.4497; check the coordinates.
- **Language menu:** a dropdown on wide screens and a modal on a phone. Both post to the existing `setLocale` action. Language names come from `ENDONYMS`.
- **Menu filtering:** the menu loads all Products once (42), and filtering, sorting and chunking run on the client.
  - URL parameters: `q`, `typ` (Category slug) and `razeni` (`cena-vzestupne`, `cena-sestupne`; absent means Doporučené).
  - Search matches the Product name in the current language, case-insensitive and without diacritics.
  - "Doporučené" is Category order, then Product order. Ties in price keep that order.
  - Changing a filter shows the first 20 again.
  - The next 20 load when a sentinel at the end of the grid comes into view, with a "Zobrazit další" button as a fallback.
  - The grid is flat, with no Category headings, and each card shows its Category label.
- **Card stepper:** it shows the Product's pieces across all parts of the Cart. "+" adds one, as "Přidat" does now. "−" takes one from the last part that holds the Product. At 0 the stepper turns back into "Přidat". It uses the existing Cart actions in `src/cart/actions.ts`.
- **Cart page:** `/kosik` takes over everything `CartSection` does today, plus the sign-in block (`CustomerSignIn`), which leaves the header. The menu no longer shows the Cart. Every redirect that today lands on the menu's `#kosik` goes to `/kosik`.
- **Cart widget:** it lists the Cart's lines in part order. Each line has the name, unit price, a − / + stepper, the line total and ×. Then come the total pieces and price, and "K rezervaci" → `/kosik`. The parts themselves are shown only on `/kosik`.
- **Floating widgets:** two buttons bottom-right, with the Cart on the left and the chat on the right. Only one panel is open at a time. Escape and the panel's close button close it. On a phone a panel is a bottom sheet. The widgets appear on the Customer pages, not on the Staff pages.
- **Shared conversation:** the assistant's conversation (the entries shown, and whatever the client sends back as history) is kept in `sessionStorage`. The widget and `/asistent` read and write the same key. The inline chat above the menu goes away.
- **Photos:**
  - Sources: Pexels (no attribution needed) wherever it has a good match, and Wikimedia Commons (CC0, CC BY or CC BY-SA) for the Czech and other specific Products.
  - The manifest is one entry per Product: slug, photo page URL, file URL, author, license, license URL, and whether the photo was cropped.
  - The rewritten `npm run photos` downloads from the manifest and crops to 800×600 WebP (center, unless the entry gives a focus).
  - The credits page renders from the same manifest.
  - For CC BY-SA, the cropped file is shared under the same license, and the page says so.
  - The old AI mode and its `ai` devDependency go away.
- **Staff look:** replace the amber and stone classes in the Staff pages and `staff-look.ts` with the tokens, use the same fonts and the wider container, and keep the layout.
- **Languages:** every new visible string goes in `messages/cs.json` first, then en, vi, uk and ru.

## Testing Decisions

- Unit (Vitest):
  - the menu filter, sort and search function (diacritics, Category, price order, ties);
  - parsing and writing the URL parameters;
  - the map link by user agent;
  - the stepper's "which line to decrease" rule;
  - the photo manifest: every Product has exactly one entry, each license is in the allowed set, and every file exists.
- E2E (Playwright, `e2e/`):
  - pick a language in the dropdown;
  - search, filter and sort the menu, and load more by scrolling;
  - add from a card, change it in the Cart widget, go to `/kosik` and reserve;
  - open the chat widget, then the `/asistent` page, and see the same conversation;
  - the burger and the language modal at phone width;
  - the existing reservation, sign-in, Mini App and Staff specs keep passing.
- Don't snapshot-test markup. Test behaviour.

## Out of Scope

- A server-side search API or real pagination. 42 Products don't need them.
- Dark mode.
- Changing what the Staff pages do or how they are laid out.
- A new Telegram bot design (the bot sends photo messages and is not a web page).
