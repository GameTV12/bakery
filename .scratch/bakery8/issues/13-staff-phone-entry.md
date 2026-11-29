# 13: Phone entry for Staff

**What to build:** During a call, Staff type the caller's order into the same assistant and add the right Products with a click, using the alternatives to clarify on the phone. Then they fill in the name, phone and pickup time and create the Reservation without limits.

**Blocked by:** 07 Staff sign-in and the reservations desk, 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a reservation-service test for Staff-created Reservations, and the assistant through the fake model.

- [ ] The Staff screen embeds the assistant and shows up to 10 cards per message.
- [ ] Staff can add items, change quantities and remove items, then set the pickup time with availability shown.
- [ ] A Staff-created Reservation of 5,000 Kč is created as Potvrzeno, not pending, with the channel "telefon". Its phone number counts as verified by Staff.
- [ ] The Reservation appears on the desk and in the Bake Plan.
- [ ] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 06: Staff-created Reservations go through the same `createReservation(db, input)` in `src/reservations/service.ts`; pass `channel: "phone"`. Today `decideByLimits` is applied to every channel, so this ticket must add the way to skip it (for example an option next to `pickupCode`): a Staff Reservation is always `confirmed`, even above 2,500 Kč. The availability check, the race lock, the phone normalisation, the Pickup Code and the validation stay. The result has `kind: "created"` with `accessToken`, `status` and `pickupCode`; `unavailable` carries `next` and the Product ids that do not fit.
