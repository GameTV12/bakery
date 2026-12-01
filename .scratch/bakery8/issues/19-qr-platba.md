# 19: QR Platba with a simulated bank feed

**What to build:** The Customer can pay in advance by bank transfer using a QR Platba code. In the demo, Staff simulate the incoming payment, which goes through the same matching code a real bank feed would use.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 07 Staff sign-in and the reservations desk

**Status:** ready-for-agent

**Tests first:** a golden test for the SPAYD string, and matcher tests. This ticket adds the bank-feed interface.

- [x] The SPAYD string for a known Reservation equals a literal expected string. It contains the amount in CZK, the variable symbol (the Reservation number) and the message "DEMO NEPLATIT".
- [x] The demo account fails the IBAN check and the Czech account check, and uses the non-existent bank code 0000. A unit test asserts all three.
- [x] "DEMO – fiktivní účet" and the decoded fields are shown next to the QR code.
- [x] Staff have a "Simulovat příchozí platbu" button.
- [x] Matcher rules:
  - a matching payment marks the Reservation paid;
  - the same payment twice marks it paid once;
  - a wrong amount stays unmatched;
  - an unknown variable symbol stays unmatched.
- [x] The README describes how to plug in a real bank feed (the Fio API). It is not built.
- [x] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 08: `reservations.payment_state` ("unpaid", "paid", "refunded", default "unpaid") exists and nothing sets it yet: this ticket sets it to "paid". The Staff pickup view `/staff/vydej/[id]` already shows it (unpaid: the total is paid at the counter; paid: nothing to collect; refunded), through `DeskReservation.paymentState` in `src/reservations/desk.ts`.

- From ticket 18: a paid bank transfer goes through `recordPayment(db, card, {method, externalId, reservationId, amountMinor, paymentIntentId})` in `src/payments/service.ts`: add a value to the enum `payment_method` (`NewPayment.method` too) and pass the bank's movement id as `externalId`, which makes the same payment twice count once. Two things differ from a card and need a decision here: `recordPayment` marks a payment that the Reservation cannot take (wrong amount, cancelled, paid already) as `refund_due` and refunds it through Stripe, while this ticket wants a wrong amount left unmatched, so the matcher has to check before it calls; and a refund of a transfer has no PaymentIntent, so `refundPayment` throws for it ("The payment has no PaymentIntent to refund"), also when a Customer cancels before the Cutoff. The texts "Zaplaceno předem kartou" (confirmation page and desk) name the card.

- From ticket 19 (built on 2026-12-01):
  - Migration 0012: the enum value `bank_transfer` and the table `bank_movements` (every movement, matched or not). No keys are needed.
  - `src/payments/spayd.ts` makes the payment order and the SPAYD string, `src/payments/bank-feed.ts` has `BankFeed`, the matcher `importMovements` and `simulateIncomingPayment` (the Staff button: movement id `DEMO-<id>`, so a double click is one payment). `takesPayment` in `src/payments/service.ts` is the one rule for a card payment and a transfer.
  - Choices:
    - The variable symbol is the Reservation's id: the Pickup Code is reused once a Reservation closes.
    - A matched transfer confirms a pending Reservation, as a card payment does.
    - A transfer that does not match is stored with no Reservation and nothing is refunded; there is no screen for those. It is judged once: the same movement later is a duplicate.
    - `recordPayment` stays for cards, because it refunds what the Reservation cannot take.
    - A transfer is sent back by hand. Cancelling before the Cutoff leaves it "paid" with `refund_due`, and Staff press "Peníze vráceny převodem" on the desk, which only records it.
    - The QR code is in a closed fold-out on the confirmation page, so that the counter scanner does not read it instead of the Pickup Code. It is offered there only, not on the checkout form.
    - The simulate button has no switch: the whole app is a demo.
  - Not verified: how banking apps react to the demo account. The texts are Czech only until ticket 21.
