# 16: Telegram Mini App

**What to build:** A button in the bot opens the website inside Telegram. The Customer is recognised by their Telegram account and can browse the menu and reserve with the same cart and checkout as on the website.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 14 Telegram bot: find and add Products

**Status:** ready-for-agent

**Tests first:** an init-data validation test, using a vector computed from a known test bot token.

- [ ] The bot's menu button opens the Mini App.
- [ ] Valid init data is accepted. These are rejected with 401:
  - one changed byte;
  - a wrong hash;
  - an auth date older than 24 hours (fake clock).
- [ ] The Customer is identified by their Telegram account. Their name, and their verified phone if already shared, are prefilled.
- [ ] The layout fits Telegram's in-app browser and follows its theme.

## Comments

- From ticket 14: `registerBot` (`src/telegram/setup.ts`, `npm run telegram:setup`) sets the webhook and the commands; the menu button goes there. `publicUrl` in `src/lib/public-url.ts` builds an address on the public site. The bot's cart (`telegram_chats`) and the website's (a cookie) are two carts.

- From ticket 15: `NewReservation.telegramUserId` (column `reservations.telegram_user_id`) ties a Reservation to the Telegram account. The bot keeps no phone of its own: the verified phone already shared, and the name, are those of the account's latest Reservation with the channel "telegram". Only the bot's contact check (`ownPhone`) makes that number verified, so a number typed into the Mini App must not be saved under the channel "telegram".
