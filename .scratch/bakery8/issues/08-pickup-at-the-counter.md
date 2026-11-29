# 08: Pickup at the counter

**What to build:** At the counter, Staff find the Customer's Reservation, check it and mark it picked up.
- Scan the Pickup Code with the tablet or phone camera, or search by code, name or phone.
- See the items and the total, then mark the Reservation as picked up.
- A packing list per hour helps prepare Reservations in advance.

**Blocked by:** 07 Staff sign-in and the reservations desk

**Status:** ready-for-agent

**Tests first:** service tests for search and pickup, then one Playwright Staff flow.

- [ ] Camera scanning works in the browser on a phone or tablet, with no extra hardware, and opens the matching Reservation (checked by hand).
- [ ] Search finds open Reservations by short code, name or phone:
  - "novak" finds "Novák";
  - a phone number in any format finds it;
  - picked-up Reservations are not returned.
- [ ] The pickup view shows the items, total and payment state.
- [ ] "Vydáno" marks the Reservation picked up, and marking it a second time changes nothing.
- [ ] A packing list groups the day's Reservations by pickup hour, with their items.
- [ ] Playwright covers the Staff flow: sign in → confirm a pending Reservation → search → mark picked up.
- [ ] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 06: "open" means status pending or confirmed. Pickup Codes ("R-" and 4 digits) are unique only among open Reservations, so a search by code must look at open ones only; the codes of picked-up and cancelled Reservations may belong to a newer one. The stored phone is E.164, and `normalizePhone(raw)` in `src/lib/phone.ts` turns whatever Staff type ("777 123 456", "00420...") into the same form: use it for the phone search. The QR code encodes exactly the Pickup Code (`src/lib/qr.ts`, tested with `decodeQr` in `tests/support/qr.ts`), so a scanner gives the code as plain text. `getReservation(db, accessToken)` reads by the web secret; for the desk, query by code or id yourself and keep the status rules in the service (`cancelReservation` already refuses a picked-up Reservation, and a "picked up" function should be as idempotent).

- From ticket 07: a Staff route handler starts with `getStaffMember(request.headers)` and answers `unauthorized()` (both in `src/staff/`), then calls the service; `reservationAction` in `src/staff/http.ts` does this and the 303 back to the desk for the confirm and decline buttons, so "Vydáno" can follow the same pattern (a plain form post, an id in the path). Add each new page and route to the list in `src/staff/route-protection.test.ts` (it fails otherwise); get a Staff session in a test with `staffCookie()` from `tests/support/staff.ts`. The desk is `src/app/staff/page.tsx` and its query `listDay(db, date)` in `src/reservations/desk.ts` (a No-show is derived there with `isNoShow`); the packing list can reuse it. `changePending` in `src/reservations/service.ts` is the model for an idempotent, conditional status change that refuses a No-show. `e2e/staff.spec.ts` already signs in and confirms Karolína Němcová (18:30, pending in the seed): extend that spec, and note that she is confirmed after it.
