# 15: Telegram bot: reserve and get the Pickup Code

**What to build:** From the cart message, the Customer picks a pickup time and shares their phone number with one button. The bot then sends the Pickup Code to the chat, with a button to cancel. The Customer is identified by their Telegram account.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 14 Telegram bot: find and add Products

**Status:** ready-for-agent

**Tests first:** webhook-handler tests with recorded updates.

- [ ] The pickup date and time are chosen with inline keyboards that show only available times.
- [ ] The phone number is requested with a contact button. Table test:
  - the sender's own contact is accepted;
  - someone else's contact is rejected;
  - a forwarded contact is rejected.
- [ ] The Reservation is created through the same reservation service as on the website and is tied to the Telegram account. One example is enough here, because tickets 06 and 17 test the limits.
- [ ] The bot sends the QR code as an image, tested by its encoded string, together with the short code.
- [ ] A "Zrušit" button calls the same cancellation as the website (one smoke test).

## Comments

- From ticket 06: call the same service, `createReservation(db, { channel: "telegram", ... })` and `cancelReservation(db, accessToken)` (keep the `accessToken` of a Telegram Reservation to cancel it from the bot). The QR code is `qrPng(pickupCode)` in `src/lib/qr.ts`: a PNG `Buffer` that encodes exactly the code, ready to send as a photo. In tests, `decodeQr` in `tests/support/qr.ts` reads the string back from a PNG. Phone numbers from Telegram contacts go through `normalizePhone` (the service does it).

- From ticket 14: the chat id is the Customer's Telegram account (private chats only). The cart is `telegram_chats.cart`, a `CartState` with one cart; change it only through `changeCart` in `src/telegram/store.ts` (it locks the row; inside it use only `tx` and one Bot API call). `Cart.pickup` is already stored and checked by the engine, nothing sets it yet (`choosePickup`). The cart message is drawn by `cartView` (`cart-message.ts`): add the pickup and the button there, and new callback data in `press.ts` (strict, at most 64 bytes). A contact is an "other" message in `update.ts` today (answer: text only), so add its own kind with the sender, the contact's `user_id` and the forward fields. The client (`src/lib/telegram.ts`) has only inline callback keyboards and `sendPhoto` by URL: the contact button needs a reply keyboard, and the QR code (a PNG buffer) a multipart upload; add both to the fake. The bot's texts go into the `Telegram` namespace of all five `messages/*.json`.
