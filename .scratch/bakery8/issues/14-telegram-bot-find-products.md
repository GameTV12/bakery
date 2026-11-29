# 14: Telegram bot: find and add Products

**What to build:** A Telegram bot that answers the Customer's messages with Product photo cards with inline "+" buttons, plus one cart message that updates in place. The Customer can write in any of the six languages, and the bot uses the same assistant engine as the website.

**Blocked by:** 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** webhook-handler tests. This ticket adds:
- a folder of recorded updates;
- a helper that feeds one into the handler;
- a fake Bot API client that records calls.

- [ ] A request without the right secret-token header returns 401 and the handler does nothing.
- [ ] The same update delivered twice (same update ID) produces the Bot API calls only once.
- [ ] Messages go through the assistant engine.
- [ ] Cards are sent as photos with captions (at most 1,024 characters) and inline buttons (callback data at most 64 bytes).
- [ ] "+" adds the Product to the cart, and a single cart message is edited in place with items, quantities and total.
- [ ] The bot's own texts follow the Telegram language code, and the assistant replies in the language of each message.
- [ ] When AI is unavailable, the bot offers browsing by category with buttons.

## Comments

- From ticket 04: the "ilustrační foto" label is HTML on the web, not part of the image file, so the Telegram caption must carry it. The photos are WebP (`/products/<slug>.webp`, 800x600): check that `sendPhoto` accepts a WebP by URL, or send a JPEG instead.
