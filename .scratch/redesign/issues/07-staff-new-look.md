# 07: Staff pages in the new look

**What to build:** The Staff pages take the colours, fonts, width and control styles of `DESIGN.md`. Their layout and behaviour stay as they are.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:** none new. The Staff e2e spec (`e2e/staff.spec.ts`) and the route-protection tests must keep passing. Check each Staff page by eye at 375px and 1280px.

- [ ] No `amber-*` or `stone-*` classes are left in `src/`. Everything uses the tokens.
- [ ] The Staff header (`src/components/staff-header.tsx`) has the logo and the new nav style. Shared field and badge styles (`src/components/staff-look.ts`) use the tokens.
- [ ] Staff pages use the wider container where tables benefit from it.
- [ ] The Bake Plan's print view (`/staff/peceni/tisk`) still fits one A4 page and prints black on white.
- [ ] The Telegram override in `globals.css` drops its amber and stone mapping once nothing uses those colours.

## Comments

- About 53 files under `src/` use `amber-` or `stone-` classes today (`grep -rln "amber-\|stone-" src`).
