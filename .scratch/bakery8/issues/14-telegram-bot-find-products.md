# 14: Telegram bot: find and add Products

**What to build:** A Telegram bot that answers the Customer's messages with Product photo cards with inline "+" buttons, plus one cart message that updates in place. The Customer can write in any of the six languages, and the bot uses the same assistant engine as the website.

**Blocked by:** 11 AI assistant in the web chat

**Status:** done

**Tests first:** webhook-handler tests. This ticket adds:
- a folder of recorded updates;
- a helper that feeds one into the handler;
- a fake Bot API client that records calls.

- [x] A request without the right secret-token header returns 401 and the handler does nothing.
- [x] The same update delivered twice (same update ID) produces the Bot API calls only once.
- [x] Messages go through the assistant engine.
- [x] Cards are sent as photos with captions (at most 1,024 characters) and inline buttons (callback data at most 64 bytes).
- [x] "+" adds the Product to the cart, and a single cart message is edited in place with items, quantities and total.
- [x] The bot's own texts follow the Telegram language code, and the assistant replies in the language of each message.
- [x] When AI is unavailable, the bot offers browsing by category with buttons.

## Comments

- From ticket 04: the "ilustrační foto" label is HTML on the web, not part of the image file, so the Telegram caption must carry it. The photos are WebP (`/products/<slug>.webp`, 800x600): check that `sendPhoto` accepts a WebP by URL, or send a JPEG instead.

- From ticket 11: use the same engine, `answerMessage(model, input)` in `src/assistant/engine.ts`. The bot must store the `Conversation` state itself (per chat; the web keeps it in the browser) and read it with `parseConversation`. `Turn.kind === "overloaded"` means the model could not answer: `Turn.reply` is then exactly "AI pomocník je teď přetížený, vyberte prosím z menu", and the bot should offer browsing by category. The cards are `{ product, phrase, quantity, action }`: "add" for the "+" button, "set" and "remove" for a line that is already in the cart (the engine never writes a cart; the bot does it when the button is pressed). `Turn.notices` are `not_found`, `no_more` (everything that matches was refused), `unavailable` and `too_many`; `assistantTexts(turn.locale, today).notice(notice)` in `src/assistant/texts.ts` writes them in the language of the Customer's message (`turn.locale`; the page's, here the bot's, when it is none of ours). `Turn.question` has the options for the buttons. `loadAssistantCatalog(db)` gives every Product with all its languages, and `AssistantProduct.photo` is the path of its photo. The bot's cart is its own: pass it as `carts` (a `Cart[]` of `src/lib/cart.ts`, for one cart `[{ lines, pickup }]`; "+" goes into the first one).

- From ticket 13: the chat handler of the web route moved to `src/assistant/chat.ts` (`answerChat(request, { bucket, locale, carts })`, with `ChatCard` and `ChatAnswer`); `src/app/api/assistant/route.ts` is a thin wrapper and Staff's `src/app/api/staff/assistant/route.ts` is another. The bot does not go over HTTP, so it still calls `answerMessage` directly, but its card texts and the notice sentences can be written the way `answerChat` does it (`assistantTexts(turn.locale, today)`, `localize`, `formatPrice`).

- From ticket 14 (built on 2026-11-30):
  - Built, all boxes ticked. A text message goes to the same engine as the website's chat; the bot answers with the reply and the notices in one message, one photo card per Product with a button ("+ 2 ks do košíku", "Změnit v košíku na 3 ks", "Odebrat z košíku"), and the question with its options as buttons. The cart is one message that is edited in place (Products, quantities, prices, total), with "−" and "+" under it for every line. `/start` greets and shows the categories, `/menu` the categories, `/cart` sends the cart message anew at the end of the chat. When the AI is unavailable, or 30 messages in 10 minutes are used up, the bot offers the categories; a category opens its Products in the same message and a Product sends its card with "Nejdříve: …". The bot's own texts exist in all five languages now.
  - Where things are: `src/app/api/telegram/webhook/route.ts` (the secret, 401), `src/telegram/` (`bot.ts` is the entry; `update.ts` what an update is, `press.ts` the callback data, `presses.ts` what a press does, `ask.ts` a message to the assistant, `cards.ts`, `cart.ts` and `cart-message.ts`, `browse.ts`, `store.ts` the database, `texts.ts`, `setup.ts`), `src/lib/telegram.ts` (the Bot API client) and `telegram-fake.ts`, `src/assistant/present.ts` (`presentTurn`, shared with the website's chat), `src/i18n/messages.ts`. Migration `drizzle/0008_telegram_bot.sql` (`telegram_chats`, `telegram_updates`). `npm run telegram:setup` registers the webhook and the commands. Tests: `docs/testing.md`, "Telegram bot".
  - Choices:
    - JPEG copies of the photos (`public/products/<slug>.jpg`): the Bot API docs (10.5) name no image format for `sendPhoto`, so WebP is not guaranteed. A photo that Telegram refuses becomes a text card.
    - An update is recorded first and handled at most once. After a failure the Customer gets "Něco se nepovedlo. Zkuste to prosím znovu.", and the conversation is stored only after the whole answer was sent.
    - The route answers after the work is done (no `after()`): Telegram sends the next update of a queue only then. Presses have a queue of their own, so a cart change locks the chat's row, and the cart message is shown inside that transaction. The price: a slow Telegram holds one of the pool's 5 connections.
    - The conversation is a text column, not jsonb: Postgres refuses half an emoji in jsonb.
    - Telegram clients delete only the Customer's own copy of a message, so the bot cannot know that the cart message is gone: `/start` and `/cart` send a new one and delete the old one (or take its buttons away).
    - `toLocale("constructor")` gave a function (also on the website, through Accept-Language): fixed here.
  - Known limits, left on purpose:
    - Waits for Telegram's 429 (up to 10 s a call) are not bounded per update, so a long answer during a flood can hit the function's 60 s; it can also wait inside the cart's transaction.
    - An option that was pressed is used up also when the model then fails; the Customer types it instead.
    - When the database fails right after a new cart message was sent, that message is left behind.
    - The engine's own sentences (notices, default question) are Czech until ticket 21.
  - Not done: the bot has not talked to the real Telegram (there is no bot token yet) nor to the real model. The recorded updates are written by hand after the Bot API docs. The production build was tried with the Bot API replaced by a local stand-in. To switch it on: setup wizard stage 6, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `PRODUCTION_URL` in Vercel, deploy, `npm run telegram:setup`.
- Built and tested, then removed by ADR 0003 (`docs/adr/0003-drop-the-telegram-channel.md`) in commit 337f4d9, before the hand-in. The last version with this code is commit fcbe214.
