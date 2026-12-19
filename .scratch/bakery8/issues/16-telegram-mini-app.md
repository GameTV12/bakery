# 16: Telegram Mini App

**What to build:** A button in the bot opens the website inside Telegram. The Customer is recognised by their Telegram account and can browse the menu and reserve with the same cart and checkout as on the website.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 14 Telegram bot: find and add Products

**Status:** done

**Tests first:** an init-data validation test, using a vector computed from a known test bot token.

- [x] The bot's menu button opens the Mini App.
- [x] Valid init data is accepted. These are rejected with 401:
  - one changed byte;
  - a wrong hash;
  - an auth date older than 24 hours (fake clock).
- [x] The Customer is identified by their Telegram account. Their name, and their verified phone if already shared, are prefilled.
- [x] The layout fits Telegram's in-app browser and follows its theme.

## Comments

- From ticket 14: `registerBot` (`src/telegram/setup.ts`, `npm run telegram:setup`) sets the webhook and the commands; the menu button goes there. `publicUrl` in `src/lib/public-url.ts` builds an address on the public site. The bot's cart (`telegram_chats`) and the website's (a cookie) are two carts.

- From ticket 15: `NewReservation.telegramUserId` (column `reservations.telegram_user_id`) ties a Reservation to the Telegram account. The bot keeps no phone of its own: the verified phone already shared, and the name, are those of the account's latest Reservation with the channel "telegram". Only the bot's contact check (`ownPhone`) makes that number verified, so a number typed into the Mini App must not be saved under the channel "telegram".

- From ticket 16 (built on 2026-12-01):
  - Built, all boxes ticked. The bot's menu button "Bakery8" opens the site's `/`. A client component (`src/components/telegram-mini-app.tsx`) notices the launch parameters, loads Telegram's script, asks `POST /api/telegram/mini-app` for the name and the verified phone, and the checkout form sends the init data along, where it is checked again. No session, no new page, no migration.
  - Choices:
    - A Reservation from the Mini App has the channel "web" and the `telegram_user_id`: the account is verified, the typed phone is not. Turnstile still applies.
    - The name comes from the init data, the phone from the account's latest "telegram" Reservation.
    - Init data that expired while the Mini App was open answers 401 at checkout, with a text that says to open it again from the bot (the cart stays).
    - The theme overrides Tailwind's colour variables under `html[data-telegram]`.
    - Telegram Web shows the Mini App in an iframe, so on Vercel the cart and language cookies are SameSite=None, Secure and Partitioned.
  - Known limits, left on purpose: the page shows its own colours until Telegram's script has loaded; the bot's cart and the Mini App's cart stay two carts; when the script does not load the Customer is an ordinary Guest.
  - Not done: never opened in the real Telegram (no bot token yet); the tests use a stub of Telegram's script. The menu button appears after `npm run telegram:setup`.
- Built and tested, then removed by ADR 0003 (`docs/adr/0003-drop-the-telegram-channel.md`) in commit 337f4d9, before the hand-in. The last version with this code is commit fcbe214.
