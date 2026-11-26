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
