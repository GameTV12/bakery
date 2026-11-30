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

- From ticket 11: use the same engine, `answerMessage(model, input)` in `src/assistant/engine.ts`. The bot must store the `Conversation` state itself (per chat; the web keeps it in the browser) and read it with `parseConversation`. `Turn.kind === "overloaded"` means the model could not answer: `Turn.reply` is then exactly "AI pomocník je teď přetížený, vyberte prosím z menu", and the bot should offer browsing by category. The cards are `{ product, phrase, quantity, action }`: "add" for the "+" button, "set" and "remove" for a line that is already in the cart (the engine never writes a cart; the bot does it when the button is pressed). `Turn.notices` are `not_found`, `no_more` (everything that matches was refused), `unavailable` and `too_many`; `assistantTexts(turn.locale, today).notice(notice)` in `src/assistant/texts.ts` writes them in the language of the Customer's message (`turn.locale`; the page's, here the bot's, when it is none of ours). `Turn.question` has the options for the buttons. `loadAssistantCatalog(db)` gives every Product with all its languages, and `AssistantProduct.photo` is the path of its photo. The bot's cart is its own: pass it as `carts` (a `Cart[]` of `src/lib/cart.ts`, for one cart `[{ lines, pickup }]`; "+" goes into the first one).

- From ticket 13: the chat handler of the web route moved to `src/assistant/chat.ts` (`answerChat(request, { bucket, locale, carts })`, with `ChatCard` and `ChatAnswer`); `src/app/api/assistant/route.ts` is a thin wrapper and Staff's `src/app/api/staff/assistant/route.ts` is another. The bot does not go over HTTP, so it still calls `answerMessage` directly, but its card texts and the notice sentences can be written the way `answerChat` does it (`assistantTexts(turn.locale, today)`, `localize`, `formatPrice`).
