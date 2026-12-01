# 19: QR Platba with a simulated bank feed

**What to build:** The Customer can pay in advance by bank transfer using a QR Platba code. In the demo, Staff simulate the incoming payment, which goes through the same matching code a real bank feed would use.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 07 Staff sign-in and the reservations desk

**Status:** ready-for-agent

**Tests first:** a golden test for the SPAYD string, and matcher tests. This ticket adds the bank-feed interface.

- [ ] The SPAYD string for a known Reservation equals a literal expected string. It contains the amount in CZK, the variable symbol (the Reservation number) and the message "DEMO NEPLATIT".
- [ ] The demo account fails the IBAN check and the Czech account check, and uses the non-existent bank code 0000. A unit test asserts all three.
- [ ] "DEMO – fiktivní účet" and the decoded fields are shown next to the QR code.
- [ ] Staff have a "Simulovat příchozí platbu" button.
- [ ] Matcher rules:
  - a matching payment marks the Reservation paid;
  - the same payment twice marks it paid once;
  - a wrong amount stays unmatched;
  - an unknown variable symbol stays unmatched.
- [ ] The README describes how to plug in a real bank feed (the Fio API). It is not built.
- [ ] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 08: `reservations.payment_state` ("unpaid", "paid", "refunded", default "unpaid") exists and nothing sets it yet: this ticket sets it to "paid". The Staff pickup view `/staff/vydej/[id]` already shows it (unpaid: the total is paid at the counter; paid: nothing to collect; refunded), through `DeskReservation.paymentState` in `src/reservations/desk.ts`.

- From ticket 18: a paid bank transfer goes through `recordPayment(db, card, {method, externalId, reservationId, amountMinor, paymentIntentId})` in `src/payments/service.ts`: add a value to the enum `payment_method` (`NewPayment.method` too) and pass the bank's movement id as `externalId`, which makes the same payment twice count once. Two things differ from a card and need a decision here: `recordPayment` marks a payment that the Reservation cannot take (wrong amount, cancelled, paid already) as `refund_due` and refunds it through Stripe, while this ticket wants a wrong amount left unmatched, so the matcher has to check before it calls; and a refund of a transfer has no PaymentIntent, so `refundPayment` throws for it ("The payment has no PaymentIntent to refund"), also when a Customer cancels before the Cutoff. The texts "Zaplaceno předem kartou" (confirmation page and desk) name the card.
