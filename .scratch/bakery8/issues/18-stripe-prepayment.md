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
