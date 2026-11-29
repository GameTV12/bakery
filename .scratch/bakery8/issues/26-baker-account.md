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
