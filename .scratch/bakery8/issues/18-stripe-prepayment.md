# 18: Card prepayment with Stripe

**What to build:** At checkout the Customer can pay in advance by card, Apple Pay or Google Pay through Stripe in test mode, which raises the limit to 2,500 Kč. Cancelling before the Cutoff refunds the payment automatically.

**Blocked by:** 06 Guest Reservation with a Pickup Code

**Status:** ready-for-agent

**Tests first:** webhook and refund tests with a fake Stripe client and a helper that signs test webhooks. This ticket adds both.

- [x] Payment uses hosted Stripe Checkout in CZK, and the card option is hidden for totals under 15 Kč.
- [x] A webhook with an invalid signature returns 400 and changes nothing.
- [x] A valid webhook marks the Reservation paid, and the success page checks the payment too.
- [x] The same event delivered twice marks the Reservation paid once and creates one payment record.
- [x] An event for a cancelled Reservation doesn't reopen it.
- [x] Paid Reservations up to 2,500 Kč need no confirmation; at 2,501 Kč the Customer is asked to call.
- [x] Refunds on cancellation:
  - cancelling one minute before the earliest Cutoff refunds once;
  - at the Cutoff or later there is no refund, and the payment stays paid;
  - cancelling twice never refunds twice.
- [x] After the Cutoff, Staff can refund by hand from the desk.
- [x] The README lists the Stripe test cards.

## Comments

- From ticket 06: the paid limits plug into `decideByLimits(lines)` in `src/reservations/limits.ts` (the unpaid ceiling is `GUEST_LIMITS.confirmedTotalMinor`, the largest `maxTotalMinor` = 2,500 Kč, above which `createReservation` returns `call_us` before it writes anything). `cancelReservation(db, accessToken)` in `src/reservations/service.ts` sets `cancelled` and `cancelled_at` only for pending or confirmed Reservations and returns whether it did; it is where the refund hooks in, and its "false" on a second call is what makes a double refund impossible. It is not yet checking the Cutoff, so cancelling is free at any time until this ticket adds the "refund only before the earliest Cutoff" rule. The confirmation page `/rezervace/[token]` and its cancel button (`src/reservations/actions.ts`) call it.

- From ticket 08: `reservations.payment_state` ("unpaid", "paid", "refunded", default "unpaid") exists and nothing sets it yet: this ticket sets it to "paid" (and "refunded" after a refund). The Staff pickup view `/staff/vydej/[id]` already shows it (unpaid: the total is paid at the counter; paid: nothing to collect; refunded), through `DeskReservation.paymentState` in `src/reservations/desk.ts`.

- From ticket 10: the most that can be paid in advance is `prepaidTotalMinor` in the settings (default 250,000 haléřů = 2,500 Kč), edited at `/staff/nastaveni/limity`. It is what `decideByLimits(lines, limits)` already uses for "call us" (above it nothing is created). Read it with `loadSettings(db)` from `src/settings/service.ts`.

- From ticket 17: `decideByLimits(lines, limits, standing)` now also takes the standing of the Customer (`standingOf` in `src/reservations/trust.ts`). With `noShowLimit` recent No-shows everything up to `prepaidTotalMinor` is pending, and a Regular's unpaid ceiling is `regularTotalMinor`. Payment is not an input yet: this ticket decides whether a paid Reservation skips "pending", also for a Customer with No-shows.

- From ticket 18 (built on 2026-12-01):
  - Built and tested with a fake Stripe. It has never run against the real Stripe: that needs `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Vercel (setup wizard stages 9 and 10). Without both keys no card option is shown. Migration 0011.
  - The flow: checkout creates the Reservation as before, then the Customer goes to Stripe. A payment marks it paid and confirms it, also when it was pending because of the limit or because of No-shows. An abandoned payment leaves an ordinary unpaid Reservation, and the confirmation page has the pay button. `decideByLimits` did not change.
  - `src/payments/service.ts` is the one place for money: `startCardPayment`, `recordPayment` (idempotent), `refundPayment`, `refundReservation` (Staff), `earliestCutoff`. `payment_state` follows from the rows of `payments`, and the lock is always the Reservation's row.
  - Choices:
    - A payment that the Reservation cannot take (cancelled, picked up, No-show, paid already, wrong amount) is refunded at once, also after the Cutoff.
    - When an automatic refund fails, the cancellation stands and the payment stays "paid" for Staff. `refund.failed` from Stripe does the same.
    - Staff can refund a Reservation that is cancelled, picked up or a No-show, not an open one.
    - A paid Reservation that nobody picks up is still a No-show for the trust rule.
    - In the Mini App Stripe opens in the Customer's browser (it cannot be framed). The bot has no link to pay.
    - The texts are Czech only until ticket 21.
