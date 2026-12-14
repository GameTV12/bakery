# 07: Staff pages in the new look

**What to build:** The Staff pages take the colours, fonts, width and control styles of `DESIGN.md`. Their layout and behaviour stay as they are.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:** none new. The Staff e2e spec (`e2e/staff.spec.ts`) and the route-protection tests must keep passing. Check each Staff page by eye at 375px and 1280px.

- [x] No `amber-*` or `stone-*` classes are left in `src/`. Everything uses the tokens.
- [x] The Staff header (`src/components/staff-header.tsx`) has the logo and the new nav style. Shared field and badge styles (`src/components/staff-look.ts`) use the tokens.
- [x] Staff pages use the wider container where tables benefit from it.
- [x] The Bake Plan's print view (`/staff/peceni/tisk`) still fits one A4 page and prints black on white.
- [x] The Telegram override in `globals.css` drops its amber and stone mapping once nothing uses those colours.

## Comments

- About 53 files under `src/` use `amber-` or `stone-` classes today (`grep -rln "amber-\|stone-" src`).
- Done on 2026-12-14. Every `amber-*` and `stone-*` class (about 40 files, the Customer Reservation page and the phone-entry components among them) is now a token, chosen by role; the `red-*` error colours stay, as `DESIGN.md` has no error token. Cards are `rounded-xl border border-line bg-card`, with no shadow (`DESIGN.md` section 6), and notices that sit on the cream page use `bg-soft text-soft-ink`.
  - The Staff header has the logo and "Bakery8" in Lora, nav pills like the Customer header's (a `soft` fill on hover and on the current item), an outlined sign-out button and the same `max-w-7xl px-4 md:px-7` container. The settings tabs and the overview's filter keep an accent fill on the current item.
  - The whole site uses Inter now: the `body` font rule is gone from `globals.css` and `<body>` has `font-sans`. Staff page titles are Lora semibold.
  - The desk, counter, packing, Bake Plan, evening, overview, shopping list, demand, AI usage and phone entry use `max-w-7xl`, so they line up with the header. The settings pages, `/staff/vydej/[id]` and sign-in keep their narrow width.
  - The print view still fits one A4 page, and under print media every visible text and line on it computes to black on white.
  - The Telegram block lost the amber and stone lines, `--color-white`, the `hover:bg-amber-900` rule and the three mix variables only they used.
  - Every Staff page was compared at 375px and 1280px with screenshots taken before the change. On a phone, "Účet: … / Odhlásit" now wraps under the logo, because the logo takes room.
