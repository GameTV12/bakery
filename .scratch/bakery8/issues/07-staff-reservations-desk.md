# 07: Staff sign-in and the reservations desk

**What to build:** Staff sign in and see the day's Reservations by pickup time. Reservations waiting for confirmation come first, so Staff can call the Customer and confirm or decline. Reservations nobody picked up by closing show as No-shows.

**Blocked by:** 03 Demo catalog, Standard Schedule and seed

**Status:** ready-for-agent

**Tests first:** a Staff route-protection test, then service tests for the desk and for No-shows, using the fake clock.

- [ ] Staff sign in with email and password, and sign-up can't be reached.
- [ ] Without a session, every Staff page redirects to sign-in and every Staff API route returns 401. One test walks the list of Staff routes, and each later ticket adds its own routes to it.
- [ ] Reservations for a chosen day are listed by pickup time. Each shows its status, channel, items, total and the Customer's phone, which can be tapped to call.
- [ ] "Čeká na potvrzení" Reservations come first, with Confirm and Decline buttons.
- [ ] No-show is worked out when the data is read, with no scheduled job:
  - at 20:59 on the pickup day, a confirmed Reservation shows Potvrzeno;
  - from 21:00, and on later days, it shows Nevyzvednuto;
  - picked-up and cancelled Reservations never show as No-shows.
  Tested with the fake clock.

## Comments

- From ticket 03: Better Auth is installed and `createAuth(db)` is in `src/lib/auth.ts` (Drizzle adapter, email and password, sign-up disabled, a `role` field that cannot be set from input). This ticket adds the route handler, the secret and base URL, the sign-in page and the route protection. Build the app's one instance from `getServices().db`, so app code keeps reaching the database through the container (`docs/testing.md`). `user.role` marks Staff ("owner" for the demo owner, `majitel@bakery8.test` / `bakery8-demo`). Customers who sign in later have no role, so the Staff protection must check the role and not only that a session exists.

- From ticket 06: the No-show rule already exists, so reuse it and do not write a second one: `isNoShow(reservation: { status, pickupDate }, closesAt, at)` in `src/reservations/status.ts` (an open Reservation, that is pending or confirmed (`OPEN_STATUSES`, `isOpen`), and `at >= pragueInstant(pickupDate, closesAt)`). Closing time comes from `loadClosesAt(db)` in `src/db/availability.ts` (the `settings` row, with the default 21:00 when it is missing). `getReservation` already returns the status `"no_show"` for such a Reservation, and `cancelReservation` refuses it (a Guest must not erase a No-show, ADR 0002). Tested with the fake clock in `src/reservations/service.test.ts`: the desk query should call `isNoShow` for each row, not repeat the comparison.
