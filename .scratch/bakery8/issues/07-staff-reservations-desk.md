# 07: Staff sign-in and the reservations desk

**What to build:** Staff sign in and see the day's Reservations by pickup time. Reservations waiting for confirmation come first, so Staff can call the Customer and confirm or decline. Reservations nobody picked up by closing show as No-shows.

**Blocked by:** 03 Demo catalog, Standard Schedule and seed

**Status:** ready-for-agent

**Tests first:** a Staff route-protection test, then service tests for the desk and for No-shows, using the fake clock.

- [x] Staff sign in with email and password, and sign-up can't be reached.
- [x] Without a session, every Staff page redirects to sign-in and every Staff API route returns 401. One test walks the list of Staff routes, and each later ticket adds its own routes to it.
- [x] Reservations for a chosen day are listed by pickup time. Each shows its status, channel, items, total and the Customer's phone, which can be tapped to call.
- [x] "Čeká na potvrzení" Reservations come first, with Confirm and Decline buttons.
- [x] No-show is worked out when the data is read, with no scheduled job:
  - at 20:59 on the pickup day, a confirmed Reservation shows Potvrzeno;
  - from 21:00, and on later days, it shows Nevyzvednuto;
  - picked-up and cancelled Reservations never show as No-shows.
  Tested with the fake clock.

## Comments

- From ticket 03: Better Auth is installed and `createAuth(db)` is in `src/lib/auth.ts` (Drizzle adapter, email and password, sign-up disabled, a `role` field that cannot be set from input). This ticket adds the route handler, the secret and base URL, the sign-in page and the route protection. Build the app's one instance from `getServices().db`, so app code keeps reaching the database through the container (`docs/testing.md`). `user.role` marks Staff ("owner" for the demo owner, `majitel@bakery8.test` / `bakery8-demo`). Customers who sign in later have no role, so the Staff protection must check the role and not only that a session exists.

- From ticket 06: the No-show rule already exists, so reuse it and do not write a second one: `isNoShow(reservation: { status, pickupDate }, closesAt, at)` in `src/reservations/status.ts` (an open Reservation, that is pending or confirmed (`OPEN_STATUSES`, `isOpen`), and `at >= pragueInstant(pickupDate, closesAt)`). Closing time comes from `loadClosesAt(db)` in `src/db/availability.ts` (the `settings` row, with the default 21:00 when it is missing). `getReservation` already returns the status `"no_show"` for such a Reservation, and `cancelReservation` refuses it (a Guest must not erase a No-show, ADR 0002). Tested with the fake clock in `src/reservations/service.test.ts`: the desk query should call `isNoShow` for each row, not repeat the comparison.

- From ticket 07 (built on 2026-11-29):
  - Built, all boxes ticked. Staff sign in at `/staff/prihlaseni` and get the desk at `/staff` (a day is `?den=YYYY-MM-DD`, default the Prague date of `now()`, an invalid value means today, with previous/next day links). "Čeká na potvrzení" Reservations come first with Potvrdit / Odmítnout; the rest of the day follows by pickup time, picked-up and cancelled ones too. Each card shows time, status, channel, Pickup Code, name, a tappable `tel:` phone, items, total and note.
  - Where things are:
    - Auth: `getAuth()` in `src/lib/auth.ts` is the app's one Better Auth instance (memoized, built from `getServices().db`; `createAuth(db)` stays for the seed test). Base URL and secret are read by `createAuth` itself: `authBaseUrl()` (`PRODUCTION_URL` when `VERCEL_ENV=production`, else `BETTER_AUTH_URL`, else `http://localhost:3000`) and `BETTER_AUTH_SECRET`. The `nextCookies()` plugin is last. The handler is `src/app/api/auth/[...all]/route.ts`. Sign-up has no page and stays disabled.
    - Who is Staff: `src/staff/session.ts` has the private list `STAFF_ROLES = ["owner"]` (ticket 26 adds "baker"), `isStaffRole(role)` and `getStaffMember(headers)`, which returns the Staff member (`StaffMember`) only for a Staff role. A session without a role (a Customer) is not Staff.
    - The gate: `src/proxy.ts` (Next 16 renamed middleware to proxy) with the matcher `/staff/:path*` and `/api/staff/:path*`. No Staff session: a page gets a 307 to `/staff/prihlaseni?next=<path+search>`, an API route gets 401 `{ "error": "unauthorized" }`. The sign-in page passes.
    - Defence in depth: `requireStaff(returnTo)` in `src/staff/guard.ts` (pages and server actions, redirects to sign-in) and `getStaffMember` + `unauthorized()` in `src/staff/http.ts` (route handlers, 401). The proxy is not the only check.
    - `src/staff/paths.ts`: `SIGN_IN_PATH`, `signInPath(next, error?)` and `deskPath(day?)` (the only places that build those URLs), `safeStaffPath(next)` (the `next` parameter may only be a path inside `/staff`: never `//host`, never an absolute URL) and `parseDay(raw, today)`.
    - The desk: `listDay(db, date, locale?)` in `src/reservations/desk.ts`; `confirmReservation(db, id)` and `declineReservation(db, id)` in `src/reservations/service.ts`. They return `{ kind: "changed" | "unchanged", pickupDate }` or `{ kind: "not_found" }`.
    - Routes: `POST /api/staff/reservations/[id]/confirm` and `.../decline` (plain `<form method="post">` buttons, answer 303 to `/staff?den=<that Reservation's day>`, 404 for an unknown id). Pages: `src/app/staff/page.tsx`, `src/app/staff/prihlaseni/page.tsx` with its server action `actions.ts`; the sign-out action is `src/staff/actions.ts`.
    - Messages: `StaffSignIn` and `Desk` in `messages/cs.json`; the status labels are reused from `Reservation.status*` through `STATUS_LABEL` in `src/i18n/reservation-status.ts`, which the confirmation page shares.
  - Interface for later tickets:
    - Add every new Staff page and Staff API route to the one list in `src/staff/route-protection.test.ts` (an entry with the route as its file path says it, e.g. `/api/staff/reservations/[id]/pickup`, and a concrete URL; API entries also import the handler). The test walks the list through the proxy (no session and a Customer: redirect or 401; the owner: through), checks the matcher, calls each handler directly for 401, and fails when a `page.tsx` under `src/app/staff` or a `route.ts` under `src/app/api/staff` has no entry.
    - A test gets a Staff session with `staffCookie()` (owner) or `customerCookie()` (no role) from `tests/support/staff.ts`: the value is the `cookie` header for a `NextRequest`. `sessionCookie(role)` makes any other role.
    - A status change that Staff make is a conditional UPDATE in `service.ts`; copy `changePending`, which refuses a No-show by calling `isNoShow`.
  - Choices:
    - No-show is not written twice: `listDay` calls `isNoShow` per row with `loadClosesAt(db)` read once. A pending Reservation that is a No-show is listed with the others, not in the waiting section, and cannot be confirmed or declined.
    - Not Staff means 401 for an API route and a redirect for a page, whether there is no session or the user has no Staff role (one rule).
    - The sign-in form is a server action. A correct password of a user who is not Staff gets the same error as a wrong one. Only Staff have passwords (sign-up is off; Customers sign in with Google or Telegram in ticket 17), and a session without a Staff role opens no Staff route anyway.
    - `authBaseUrl(env)` in `src/lib/auth.ts` fails closed: with `VERCEL_ENV=production` it returns `PRODUCTION_URL` and throws when that is missing, never falling back to localhost. Production needs `BETTER_AUTH_SECRET` and `PRODUCTION_URL` in the Vercel env (both come from `.env.local`).
    - Sign-up is proven unreachable through the mounted handler: `src/app/api/auth/[...all]/route.test.ts` posts to `/api/auth/sign-up/email` and gets 400 `EMAIL_PASSWORD_SIGN_UP_DISABLED`, with no user created.
    - The Staff screens are Czech whatever the browser's language; Product names on the desk use the default locale.
    - The session cookie keeps Better Auth's default SameSite=Lax, which is what keeps the plain-form POSTs from other sites from carrying the session.
    - The 303 `Location` is relative (`/staff?den=...`), so it does not depend on what host the server believes it has.
  - Not done:
    - The sign-in form has no rate limit at all. Better Auth's limiter runs only on HTTP requests to `/api/auth/*` (the router's `onRequest`), and the form is a server action that calls `signInEmail` directly. `rateLimit` in `src/lib/rate-limit.ts` is the fix if real Staff passwords ever matter (the demo password is public).
    - The sign-in form's "not Staff" error is not covered by a test (no such user exists in the e2e seed); the proxy, `getStaffMember` and the route handlers are tested with a user without a role.
    - `e2e/staff.spec.ts` leaves Karolína Němcová's Reservation confirmed. It runs last, and ticket 08 extends it.
