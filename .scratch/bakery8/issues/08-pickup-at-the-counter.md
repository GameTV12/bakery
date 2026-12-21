# 08: Pickup at the counter

**What to build:** At the counter, Staff find the Customer's Reservation, check it and mark it picked up.
- Scan the Pickup Code with the tablet or phone camera, or search by code, name or phone.
- See the items and the total, then mark the Reservation as picked up.
- A packing list per hour helps prepare Reservations in advance.

**Blocked by:** 07 Staff sign-in and the reservations desk

**Status:** done

**Tests first:** service tests for search and pickup, then one Playwright Staff flow.

- [x] Camera scanning works in the browser on a phone or tablet, with no extra hardware, and opens the matching Reservation (checked by hand).
- [x] Search finds open Reservations by short code, name or phone:
  - "novak" finds "Novák";
  - a phone number in any format finds it;
  - picked-up Reservations are not returned.
- [x] The pickup view shows the items, total and payment state.
- [x] "Vydáno" marks the Reservation picked up, and marking it a second time changes nothing.
- [x] A packing list groups the day's Reservations by pickup hour, with their items.
- [x] Playwright covers the Staff flow: sign in → confirm a pending Reservation → search → mark picked up.
- [x] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 06: "open" means status pending or confirmed. Pickup Codes ("R-" and 4 digits) are unique only among open Reservations, so a search by code must look at open ones only; the codes of picked-up and cancelled Reservations may belong to a newer one. The stored phone is E.164, and `normalizePhone(raw)` in `src/lib/phone.ts` turns whatever Staff type ("777 123 456", "00420...") into the same form: use it for the phone search. The QR code encodes exactly the Pickup Code (`src/lib/qr.ts`, tested with `decodeQr` in `tests/support/qr.ts`), so a scanner gives the code as plain text. `getReservation(db, accessToken)` reads by the web secret; for the desk, query by code or id yourself and keep the status rules in the service (`cancelReservation` already refuses a picked-up Reservation, and a "picked up" function should be as idempotent).

- From ticket 07: a Staff route handler starts with `getStaffMember(request.headers)` and answers `unauthorized()` (both in `src/staff/`), then calls the service; `reservationAction` in `src/staff/http.ts` does this and the 303 back to the desk for the confirm and decline buttons, so "Vydáno" can follow the same pattern (a plain form post, an id in the path). Add each new page and route to the list in `src/staff/route-protection.test.ts` (it fails otherwise); get a Staff session in a test with `staffCookie()` from `tests/support/staff.ts`. The desk is `src/app/staff/page.tsx` and its query `listDay(db, date)` in `src/reservations/desk.ts` (a No-show is derived there with `isNoShow`); the packing list can reuse it. `changePending` in `src/reservations/service.ts` is the model for an idempotent, conditional status change that refuses a No-show. `e2e/staff.spec.ts` already signs in and confirms Karolína Němcová (18:30, pending in the seed): extend that spec, and note that she is confirmed after it.

- From ticket 08 (built on 2026-11-29):
  - Built, all boxes ticked except the camera one, which is checked by hand. Checked on 2026-11-29 in Chromium with a fake camera (a Y4M video of R-2785's QR code through `--use-file-for-fake-video-capture`): the scanner read the code and opened Pavel Beneš's pickup view. A real phone or tablet camera still has to be checked by hand. Staff find a Reservation at `/staff/vydej` (a search field "Kód, jméno nebo telefon", plus a "Skenovat QR kód" button), open its pickup view `/staff/vydej/[id]` and press "Vydáno". `/staff/baleni` is the packing list of a day (`?den=YYYY-MM-DD`), grouped by pickup hour. Every Staff page now has one header with the navigation Rezervace / Výdej / Balení and the sign-out button.
  - Where things are:
    - Payment state: the pgEnum `payment_state` ("unpaid", "paid", "refunded") and the column `reservations.payment_state` (NOT NULL, default "unpaid"), migration `drizzle/0005_pickup_at_the_counter.sql`. Nothing sets "paid" or "refunded" yet.
    - `pickUpReservation(db, id)` in `src/reservations/service.ts`, next to confirm and decline, returns the same `StatusChange`. The three are one-liners on the private `changeStatus(db, id, from, to)`. A conditional UPDATE to `picked_up` where the status is pending or confirmed; a No-show (`isNoShow`), a cancelled and a picked-up Reservation answer "unchanged"; an unknown id answers `not_found`. A pending Reservation and one for a later day may be handed over.
    - `src/reservations/counter.ts`: `searchOpen(db, query, locale?)` and `getCounterReservation(db, id, locale?)` (any status, a No-show derived; the pickup view's read, and what service tests check results through). `searchOpen` reads open Reservations from today on (an earlier open one is always a No-show), matches by code, phone (`normalizePhone`) or name (every word, folded in JS with NFD so accents and case do not matter), builds the views with `loadDeskReservations` and drops those whose derived status is "no_show", so the No-show rule is applied once, in the builder. Results are sorted by pickup date, time and id; the query is cut at `SEARCH_MAX` (100, in `src/reservations/fields.ts`); an empty query gives []. `isExactQuery(query)` says whether the query is a Pickup Code or a phone number.
    - `src/reservations/code-text.ts`: `parsePickupCode(text)` turns "R-4821", "r 4821", "4821" into "R-4821" or null. It has no `node:` imports because the browser scanner uses it too.
    - `src/reservations/desk.ts`: `loadDeskReservations(db, rows, locale?)` is the one view builder (items in one query, derived status, total) that `listDay`, `searchOpen` and `getCounterReservation` share. `DeskReservation` gained `pickupDate` and `paymentState`. `packingList(db, date, locale?)` returns `{ hour: "15:00", reservations }[]` for the open Reservations (`isOpen` on the derived status, so not No-shows), by hour, then time, then id; the page also shows each note.
    - `src/staff/paths.ts`: `counterPath(query?)`, `pickupViewPath(id)`, `packingPath(day?)` and `parseReservationId(raw)` (the one id rule, used by `reservationAction` and the pickup view). `reservationAction` in `src/staff/http.ts` takes an optional fourth argument, the redirect target; the default is still the desk's day.
    - Route: `POST /api/staff/reservations/[id]/pickup` (a plain form post, 303 to the pickup view, 404 for an id that is not a number or not a Reservation).
    - Pages: `src/app/staff/vydej/page.tsx` (search; a code or phone number with one match redirects to its pickup view, a name always shows the list, none shows "Nic nenalezeno"), `src/app/staff/vydej/[id]/page.tsx`, `src/app/staff/baleni/page.tsx`. Components: `src/components/staff-header.tsx`, `staff-day-nav.tsx` (the day and previous / today / next links of the desk and the packing list), `staff-items.tsx` (items and total, used by the desk, the search results and the pickup view) and the client component `code-scanner.tsx`. Messages: `Staff` (the strings the Staff screens share), `StaffHeader`, `Counter`, `PickupView` and `Packing` in `messages/cs.json`. The payment labels are `PAYMENT_LABEL` in `src/i18n/reservation-status.ts`.
    - The scanner opens the rear camera with `getUserMedia`, decodes frames scaled to 640 px with `jsqr` four times a second, and on a Pickup Code goes to `/staff/vydej?q=<code>`. Another QR code shows a message. It stops every track when closed, when a code is found and on unmount; a double tap cannot open two cameras, and after a code is found no more frames are read. Without a camera, permission or a secure context it shows a message. `jsqr` moved from devDependencies to dependencies.
    - Test helper: `tests/support/reservation-rows.ts` (`insertCatalog`, `insertReservation`) for service tests that insert their own rows (`pickup.test.ts`, `counter.test.ts`, `desk.test.ts` and the pickup route test).
  - Interface for later tickets:
    - Payment: set `reservations.payment_state` to "paid" or "refunded"; the pickup view already reads it from `DeskReservation.paymentState`.
    - The trust rule can count a picked-up Reservation (`status = 'picked_up'`) that `pickUpReservation` sets.
    - A new Staff page uses `<StaffHeader name current />` and adds its link there; its path goes in `src/staff/paths.ts` and the route-protection list.
  - Choices:
    - Only an exact identifier opens a Reservation directly: a code or a phone number (`isExactQuery`) with exactly one match redirects to its pickup view, so a scan opens it at once. A name always shows the list, even with one result, so typing "jan" cannot drop Staff onto someone's "Vydáno".
    - The pickup view says what unpaid means ("zaplatí zákazník na pultu"), and highlights the pickup day in red when it is not today.
    - "Vydáno" appears only for an open Reservation that is not a No-show; once it is picked up the page shows the status Vyzvednuto and a link "Další zákazník".
    - A QR code that holds "4821" counts as a Pickup Code too, because the parser accepts the digits alone.
  - Not done:
    - The camera is not tested automatically; `e2e/staff.spec.ts` only checks that the "Skenovat QR kód" button is there. The fake-camera check above was a one-off script outside the test suite.
    - Nothing sets payment state to "paid" or "refunded" yet (tickets 18 and 19).
    - The search reads every open Reservation from today on and filters names in JS. That is fine for one bakery's few days of orders; a database index or a trigram search would be the step if it ever grows.
    - `e2e/staff.spec.ts` leaves Karolína Němcová's Reservation picked up.
- The open box is a hand check on a real phone: step 5 of the owner's checklist, `.scratch/hand-in/checklist.md`.
- Checked by hand on 2026-12-21 on the owner's Android phone, on the live site: signed in as the owner, Výdej → "Skenovat QR kód" read a Reservation's QR code and opened that Reservation. An iPhone was not tried. The Baker account has no Výdej: it sees only the Bake Plan.
