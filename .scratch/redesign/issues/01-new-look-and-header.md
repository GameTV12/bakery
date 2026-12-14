# 01: New look, logo and site header

**What to build:** The new look from `DESIGN.md` and the shared Customer header and footer, so every later ticket builds on them.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- unit tests for the map link chosen by user agent (Android `geo:`, iOS Apple Maps, otherwise Google Maps);
- an e2e test that picks a language from the header dropdown, and at 375px width picks one through the burger and the language modal.

- [x] Colour tokens from `DESIGN.md` are Tailwind v4 theme colours in `src/app/globals.css`, and the Telegram override (`html[data-telegram]`) covers them with the token as the fallback.
- [x] Lora and Inter load through `next/font/google` (subsets latin, latin-ext, vietnamese, cyrillic), with no request to Google at runtime.
- [x] The logo (variant A in `.scratch/redesign/mockup.html`, a stem with a "3") is one SVG component. The favicon is the same mark in white on an accent rounded tile, and replaces `src/app/favicon.ico`.
- [x] The Customer pages (the menu and `/rezervace/[token]`) share one layout with the sticky header and the footer. Staff pages are untouched.
- [x] The header has the logo, "Bakery8" and the address "nám. J. z Poděbrad 0/0" on the left, and the language menu on the right. The address opens the Jiřího z Poděbrad metro station: `geo:` on Android, Apple Maps on iOS, Google Maps in a new tab elsewhere. The server renders the Google link, and the client swaps it.
- [x] The language menu is a dropdown from 768px ("CS ▾", endonyms, current one marked). Below 768px a burger opens a bottom sheet with Jazyk and the address, and Jazyk opens a modal with the five languages. Both post to `setLocale`.
- [x] The footer has the demo note and "Pro personál" → `/staff/prihlaseni`.
- [x] The content is up to 1280px wide. The old tagline goes, and the sign-in block (`CustomerSignIn`) moves from the header to just above the Cart section on the menu, until ticket 02 moves it to `/kosik`.
- [x] Every new string is in all five `messages/*.json`.

## Comments

- Design: `DESIGN.md` (root) and `.scratch/redesign/mockup.html`. The spec is `.scratch/redesign/spec.md`.
- Today the header lives inside `src/app/page.tsx`. The language switcher is `src/components/language-switcher.tsx` (a form of buttons posting to `setLocale` in `src/i18n/actions.ts`, names from `ENDONYMS` in `src/i18n/locale.ts`). The tagline is `Header.tagline` in `messages/*.json`. The root layout is `src/app/layout.tsx`, and it wraps everything in `TelegramMiniApp`, so Staff pages share it: put the Customer header in a layout that only Customer pages use (for example a route group).
- The Telegram theme maps Tailwind's `--color-amber-*` and `--color-stone-*` to `--tg-*` variables (`src/app/globals.css`). Map the new tokens the same way. Leave the amber and stone mapping in place until ticket 07 restyles the Staff pages.
- The header's "AI asistent" and "Košík" nav items come in tickets 02 and 04, together with their pages.
- Check the metro station's coordinates (about 50.0779, 14.4497) before you hard-code them.
- Done on 2026-12-14. The Customer pages are the route group `src/app/(customer)/` with one layout (`SiteHeader`, `SiteFooter`). The Staff pages keep the old demo footer through `src/app/staff/layout.tsx`, and their system font and amber/stone classes until ticket 07 (the `body` font rule in `globals.css` stays until then). The favicon is `src/app/icon.svg`, which is also Playwright's readiness URL. The header's nav takes a list of items (`src/components/site-nav.tsx`), empty until tickets 02 and 04.
