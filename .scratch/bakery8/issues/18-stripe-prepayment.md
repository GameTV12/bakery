# 18: Card prepayment with Stripe

**What to build:** At checkout the Customer can pay in advance by card, Apple Pay or Google Pay through Stripe in test mode, which raises the limit to 2,500 Kč. Cancelling before the Cutoff refunds the payment automatically.

**Blocked by:** 06 Guest Reservation with a Pickup Code

**Status:** ready-for-agent

**Tests first:** webhook and refund tests with a fake Stripe client and a helper that signs test webhooks. This ticket adds both.

- [ ] Payment uses hosted Stripe Checkout in CZK, and the card option is hidden for totals under 15 Kč.
- [ ] A webhook with an invalid signature returns 400 and changes nothing.
- [ ] A valid webhook marks the Reservation paid, and the success page checks the payment too.
- [ ] The same event delivered twice marks the Reservation paid once and creates one payment record.
- [ ] An event for a cancelled Reservation doesn't reopen it.
- [ ] Paid Reservations up to 2,500 Kč need no confirmation; at 2,501 Kč the Customer is asked to call.
- [ ] Refunds on cancellation:
  - cancelling one minute before the earliest Cutoff refunds once;
  - at the Cutoff or later there is no refund, and the payment stays paid;
  - cancelling twice never refunds twice.
- [ ] After the Cutoff, Staff can refund by hand from the desk.
- [ ] The README lists the Stripe test cards.

## Comments

- From ticket 06: the paid limits plug into `decideByLimits(lines)` in `src/reservations/limits.ts` (the unpaid ceiling is `GUEST_LIMITS.confirmedTotalMinor`, the largest `maxTotalMinor` = 2,500 Kč, above which `createReservation` returns `call_us` before it writes anything). `cancelReservation(db, accessToken)` in `src/reservations/service.ts` sets `cancelled` and `cancelled_at` only for pending or confirmed Reservations and returns whether it did; it is where the refund hooks in, and its "false" on a second call is what makes a double refund impossible. It is not yet checking the Cutoff, so cancelling is free at any time until this ticket adds the "refund only before the earliest Cutoff" rule. The confirmation page `/rezervace/[token]` and its cancel button (`src/reservations/actions.ts`) call it.

- From ticket 08: `reservations.payment_state` ("unpaid", "paid", "refunded", default "unpaid") exists and nothing sets it yet: this ticket sets it to "paid" (and "refunded" after a refund). The Staff pickup view `/staff/vydej/[id]` already shows it (unpaid: the total is paid at the counter; paid: nothing to collect; refunded), through `DeskReservation.paymentState` in `src/reservations/desk.ts`.

- From ticket 10: the most that can be paid in advance is `prepaidTotalMinor` in the settings (default 250,000 haléřů = 2,500 Kč), edited at `/staff/nastaveni/limity`. It is what `decideByLimits(lines, limits)` already uses for "call us" (above it nothing is created). Read it with `loadSettings(db)` from `src/settings/service.ts`.

- From ticket 17: `decideByLimits(lines, limits, standing)` now also takes the standing of the Customer (`standingOf` in `src/reservations/trust.ts`). With `noShowLimit` recent No-shows everything up to `prepaidTotalMinor` is pending, and a Regular's unpaid ceiling is `regularTotalMinor`. Payment is not an input yet: this ticket decides whether a paid Reservation skips "pending", also for a Customer with No-shows.
