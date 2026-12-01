# 26: Baker account

**What to build:** (Could: build after tickets 01–22.) A second demo Staff account, "pekař", that sees only the Bake Plan, so the bakers' screen stays simple.

**Blocked by:** 09 Bake Plan and 14-day overview

**Status:** ready-for-agent

**Tests first:** the Staff route-protection test, extended with the baker role.

- [ ] Staff have one of two roles: owner or baker.
- [ ] A baker sees only the Bake Plan and its print view, and every other Staff route is refused for that role.
- [ ] The seed creates the baker account, and its credentials go in the README.

## Comments

- From ticket 07: who is Staff is the list `STAFF_ROLES = ["owner"]` in `src/staff/session.ts` (`isStaffRole(role)` reads it), and `getStaffMember(headers)` returns the Staff member (with `role`) only for those roles; the proxy (`src/proxy.ts`), `requireStaff` (`src/staff/guard.ts`) and the Staff route handlers (`src/staff/http.ts`) all go through it, so adding "baker" there lets a baker through everywhere. This ticket must then narrow the rest: the baker may only reach the Bake Plan and its print view, so every other route needs a role check of its own (for example a `requireRole("owner")` next to `requireStaff`, and the same in the proxy). Add the baker rows to the list in `src/staff/route-protection.test.ts` (a baker session is `sessionCookie("baker")` in `tests/support/staff.ts`). The demo owner is made by `seedOwner` in `src/db/seed.ts`.

- From ticket 09: the baker's routes are `/staff/peceni` (the Bake Plan) and `/staff/peceni/tisk` (its print view); `/staff/prehled` (the 14-day overview) is the owner's. Both are listed in `src/staff/route-protection.test.ts`. The Staff header (`src/components/staff-header.tsx`) shows all five links to everyone (Rezervace, Výdej, Balení, Plán pečení, Přehled): a baker's header must show only the plan. The print page has no header. "New since your last visit" is per user id (table `bake_plan_visits`), so a baker account gets its own.

- From ticket 10: the settings are the owner's, not the baker's: the pages under `/staff/nastaveni` and the actions in `src/catalog/actions.ts`, `src/schedule/actions.ts` and `src/settings/actions.ts` (all listed in `src/staff/settings-actions.test.ts`) call `requireStaff`, which accepts every Staff role today. When the baker role comes, the baker must be refused on those pages and in those actions too (a server action is a public POST endpoint): add the role check to each and a "baker is refused" row to the actions test and the route list.

- From ticket 13: a baker must be refused on the page `/staff/telefon` (with and without `?hotovo=`) and on the three API routes `POST /api/staff/assistant`, `POST /api/staff/phone-entry/plan` and `POST /api/staff/reservations` (the last creates Reservations and the first spends the AI credit). They are all in `src/staff/route-protection.test.ts`; the page calls `requireStaff` and the routes `getStaffMember`, so the role check goes next to each. The header link "Telefon" (`src/components/staff-header.tsx`, section "phone") must be hidden from a baker too.

- From ticket 23: a baker must be refused on `/staff/vecer` and `/staff/nastaveni/navrhy` and in the actions `saveRunResult` and `acceptSuggestion` (`src/end-of-day/actions.ts`, tested in `src/end-of-day/actions.test.ts`), and must not see the header link "Večer" (section "evening").
