# 15: Telegram bot: reserve and get the Pickup Code

**What to build:** From the cart message, the Customer picks a pickup time and shares their phone number with one button. The bot then sends the Pickup Code to the chat, with a button to cancel. The Customer is identified by their Telegram account.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 14 Telegram bot: find and add Products

**Status:** done

**Tests first:** webhook-handler tests with recorded updates.

- [x] The pickup date and time are chosen with inline keyboards that show only available times.
- [x] The phone number is requested with a contact button. Table test:
  - the sender's own contact is accepted;
  - someone else's contact is rejected;
  - a forwarded contact is rejected.
- [x] The Reservation is created through the same reservation service as on the website and is tied to the Telegram account. One example is enough here, because tickets 06 and 17 test the limits.
- [x] The bot sends the QR code as an image, tested by its encoded string, together with the short code.
- [x] A "Zrušit" button calls the same cancellation as the website (one smoke test).

## Comments

- From ticket 06: call the same service, `createReservation(db, { channel: "telegram", ... })` and `cancelReservation(db, accessToken)` (keep the `accessToken` of a Telegram Reservation to cancel it from the bot). The QR code is `qrPng(pickupCode)` in `src/lib/qr.ts`: a PNG `Buffer` that encodes exactly the code, ready to send as a photo. In tests, `decodeQr` in `tests/support/qr.ts` reads the string back from a PNG. Phone numbers from Telegram contacts go through `normalizePhone` (the service does it).

- From ticket 14: the chat id is the Customer's Telegram account (private chats only). The cart is `telegram_chats.cart`, a `CartState` with one cart; change it only through `changeCart` in `src/telegram/store.ts` (it locks the row; inside it use only `tx` and one Bot API call). `Cart.pickup` is already stored and checked by the engine, nothing sets it yet (`choosePickup`). The cart message is drawn by `cartView` (`cart-message.ts`): add the pickup and the button there, and new callback data in `press.ts` (strict, at most 64 bytes). A contact is an "other" message in `update.ts` today (answer: text only), so add its own kind with the sender, the contact's `user_id` and the forward fields. The client (`src/lib/telegram.ts`) has only inline callback keyboards and `sendPhoto` by URL: the contact button needs a reply keyboard, and the QR code (a PNG buffer) a multipart upload; add both to the fake. The bot's texts go into the `Telegram` namespace of all five `messages/*.json`.

- From ticket 15 (built on 2026-11-30):
  - Built, all boxes ticked. The cart message has "🕒 Rezervovat: vybrat čas": days, then times (only what the whole cart can have), in one message that is edited. The chosen time goes into the cart, and the bot asks for the phone with a contact button. Sharing the contact is the confirmation: the Reservation is created, and the bot sends a thanks with the code, then the QR code with the short code, the pickup, the total, the lines and "Zrušit".
  - Where things are: `src/telegram/pickup.ts` (days and times), `contact.ts` (whose number it is, the "+", the name), `reservation.ts` (the outcomes, the code, the cancellation), `reserveCart` in `store.ts`. The client has reply keyboards and a `sendPhoto` upload. Migration `drizzle/0009_telegram_reservations.sql`: `reservations.telegram_user_id`.
  - Choices:
    - The cart and the Reservation change in one transaction (`createReservation` runs inside it), so two contacts make one Reservation. No Bot API call is made inside.
    - Lines of Products that left the menu are not dropped silently when reserving: the Customer sees the cart again first.
    - Telegram sends numbers without "+": the bot adds it, or a Vietnamese number would be read as Czech.
    - After the Reservation exists nothing may say "failed": a refused photo becomes a text, and a failure of that a last plain text with the code.
    - The phone is asked for every time and is kept only in the Reservation. The access token in the "Zrušit" button is the proof, as on the website.
  - Known limits, left on purpose: no rate limit for Telegram Reservations (the spec has one per IP); the bot cannot split a cart that fits on no single day; a chosen time stays in the cart when the cart changes and is refused only when reserving; when Telegram is down for the whole answer the code is lost to the chat (Staff find the Reservation by phone).
  - Not done: the bot has still not talked to the real Telegram (no bot token yet).
- Built and tested, then removed by ADR 0003 (`docs/adr/0003-drop-the-telegram-channel.md`) in commit 337f4d9, before the hand-in. The last version with this code is commit fcbe214.
