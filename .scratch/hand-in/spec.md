# Spec: Hand-in

**Status:** ready-for-agent

Settled in a grilling session that ended on 2026-12-19. Terms follow `GLOSSARY.md`, which gained **Cancelled** and **Packing List** in this session. ADR 0003 records the removal of Telegram, and ADR 0002 has an update for it. The Golden Set is `.scratch/hand-in/golden-set.md`, approved by the owner on 2026-12-19.

## Problem Statement

The owner (the user) is about to hand the Bakery8 demo in to a company as a take-home assignment. The assignment was given in Czech. Several things stand in the way:
- The seed has only 30 Reservations, from 3 days back to 7 days ahead of the day it ran. The live demo goes stale as the days pass: seeded on 13 December, it has no Reservations after 20 December.
- The Staff day screens move only one day at a time.
- The desk and the Packing List show every status in the same colours.
- The assistant gives one card when the Customer names a Product, so "chleba" shows one bread although the bakery has eight.
- "Přidat z menu" in phone entry is one long select, and it touches the assistant above it.
- A new Product can only take one of the 42 stock photos.
- The recipe form always adds three empty rows that can't be removed.
- The AI eval only checks "the right Product is first or among the first four". It has no forbidden or desirable criteria.
- The Telegram bot, the Mini App and Telegram sign-in were tested only against fakes. A reviewer would need a bot from BotFather to try them.
- The README is out of date. It says that Stripe and voice aren't live, that tickets 12 and 23–26 aren't built, and that the photos are placeholders. There is no guide for a reviewer and no cover letter.

## Solution

- Remove Telegram (ADR 0003).
- A seed with 6–12 Reservations a day from 7 days back to 13 days ahead, and a nightly job that puts the seed back.
- A date picker on every Staff day screen, next to the day links.
- Status colours on the desk and the Packing List.
- A search list in "Přidat z menu", with space between it and the assistant.
- Recipe rows with "+" and "−".
- Photo upload for a Product, stored in Postgres.
- The Golden Set as the new AI eval, run before and after a prompt change that fills the cards up to the limit.
- A README in English and Czech with a reviewer's guide, a Czech cover letter, and a checklist of the checks only the owner can do.

## User Stories

### Telegram
1. As a reviewer, I find no Telegram bot, Mini App or Telegram sign-in. The README tells me why, and which commit has the last version.

### Demo data
2. As a reviewer, on any day from a week back to 13 days ahead, the desk shows 6–12 Reservations at different hours. They cover every status, some are paid by QR Platba, one or two are refunded, and there is a cake every few days.
3. As a reviewer, whatever another reviewer changed is gone the next day. The demo returns to its seed every night, and the footer and the README say so.
4. As the owner, I can put the demo back by hand before I send the link.

### Staff day screens
5. As Staff, on the desk, the Packing List, the Bake Plan, the Evening screen, Pult na jeden den and Návrhy, I pick a day in a date picker and press "Zobrazit". "← Předchozí den", "Dnes" and "Další den →" stay.
6. As Staff, the picker offers only the days that the screen has.
7. As Staff, on the desk I tell a Reservation's status by the colour of its card:
   - Vyzvednuto: light green;
   - Zrušeno: light red;
   - Potvrzeno: light blue, with a blue label;
   - Čeká na potvrzení: light yellow;
   - Nevyzvednuto: light grey.

   The status word stays.
8. As Staff, the Packing List uses the same colours for the statuses it shows, Čeká na potvrzení and Potvrzeno.

### Phone entry
9. As Staff on a call, I type part of a Product's name in "Přidat z menu" and see the matching Products. Diacritics and case don't matter: "rohlik" finds "Rohlík".
10. As Staff, each Product in the list has "+", which adds one piece to the draft. A Product that can't be reserved in the next 14 days is greyed out and has no "+".
11. As Staff, with an empty search I see every Product by Category, in a list that scrolls.
12. As Staff, "Přidat z menu" has clear space between it and the assistant.

### Recipes
13. As the owner, every recipe row has "+", which adds an empty row below it, and "−", which removes it. "−" on the only row empties it.
14. As the owner, a Product without a recipe starts with one empty row.

### Photos
15. As the owner, on the new Product page and in the editor, I upload a photo from my phone or computer and see it cropped to 4:3 before I save. The menu then shows it.
16. As the owner, I can still pick one of the 42 stock photos, or no photo.
17. As a Customer, I see the "ilustrační foto" badge only on stock photos, not on the bakery's own.

### The assistant
18. As a Customer who names one or two Products, I get 4 cards: the best match for each first, then the nearest alternatives. With three or more Products named, I get up to 10. "chleba" shows four breads.
19. As a Customer, "no, a whole cake" refuses only the shown cards that aren't a whole cake. "Nic z toho" still refuses all of them.
20. As a Customer, changing a quantity, removing a Product or picking one card I was shown gives just that one card. Something the bakery doesn't bake gives no cards.

### AI eval
21. As the owner, `npm run eval:ai` runs the 49 cases of the Golden Set. For each model it reports the pass rate and the desirable share, overall, per language and per kind.
22. As a reviewer, `docs/ai-eval.md` shows the runs of two models before and after the prompt change.

### Hand-in
23. As a reviewer, the README starts with the link, the two demo accounts, the test card, a 10-minute tour, what is on and off and why, and the limits. README.cs.md says the same in Czech and is linked at the top.
24. As a reviewer, every finished ticket and spec says `done`.
25. As the owner, I have a Czech cover letter to send, and a checklist of the checks only I can do.

## Implementation Decisions

### Removing Telegram (ADR 0003)
- Delete the three parts, with their tests, fakes and recorded updates:
  - the bot: `src/telegram/`, `src/app/api/telegram/`, `src/lib/telegram*.ts`, `scripts/telegram-setup.mts` and the `telegram:setup` script;
  - the Mini App: `src/components/telegram-mini-app.tsx` and its wrapper in `src/app/layout.tsx`, the `html[data-telegram]` theme in `globals.css`, and the Mini App branch of `/api/checkout` and `leave-for-payment.ts`;
  - Telegram sign-in: `src/identity/telegram-*.ts`, its Better Auth provider, its button and its keys.
- Keep what the rest of the app uses. `reason()` in `src/telegram/log.ts` is used by `src/insights/unmet.ts`, so it moves to a neutral module. Voice (`src/voice/transcribe.ts`) stays for the website.
- Trust follows ADR 0002 as updated. A verified identity is a Google account (`userId`), or a phone number that Staff entered after a call (channel "phone"). The history no longer grows over Telegram accounts and `telegram_phones`, and no histories merge.
- One migration:
  - drops `telegram_chats`, `telegram_updates`, `telegram_phones`, and `reservations.telegram_user_id` with its index;
  - turns Reservations of channel "telegram" into "web", then drops "telegram" from `reservation_channel`;
  - deletes the `account` rows of the Telegram provider.
- The JPEG copies of the photos go, because only Telegram used them: `public/products/*.jpg`, `productJpegPath`, and the JPEG output of `npm run photos`.
- The setup wizard (`scripts/setup.sh` and its test), `.env.example`, `docs/features.md`, `docs/testing.md` and `DESIGN.md` lose their Telegram parts. `docs/research/` stays as it was written. The README is ticket 11's.

### Seed and nightly reset
- The seed keeps its hand-written Reservations (the "story" that ADR 0001's example and the e2e tests rely on). It adds generated ones, so that every day from −7 to +13 has 6–12 Reservations, spread over the day's hours.
- The generator is deterministic: the same date always gives the same Reservations. Names come from a fixed list in the languages of the story, and phone numbers come from the unused range +420 700 000 xxx.
- The generated Reservations follow the story's rules:
  - They use only what the bakery bakes that day, from a Bake Run at or before the pickup time. No Bake Run gets more reserved pieces than it has, so availability never goes below zero.
  - Today's 14:30 Rohlík run keeps ADR 0001's numbers: 68 (60 + 8).
  - Past days have picked-up, Cancelled, and a few No-show (confirmed) Reservations. Today follows the story's "served" rule. Future days have confirmed, pending and a few Cancelled ones.
  - A pending Reservation is over the Guest limit, as in the story.
  - Some are paid by QR Platba (a `payments` row with method `bank_transfer`). One or two Cancelled ones were paid and are refunded. None are paid by card, because no Stripe session could stand behind them.
  - There is a made-to-order cake every few days, with a note.
  - The channels are web and phone.
- The e2e global setup keeps seeding only the story, so that the numbers the e2e tests pin stay. Vitest covers the full seed.
- Nightly reset:
  - Vercel Cron calls a route handler, `GET /api/cron/reset`, once a night (`vercel.json`: `0 2 * * *` UTC, which is 3:00 in Prague in winter and 4:00 in summer; on the Hobby plan Vercel may call it at any minute of that hour).
  - It needs `Authorization: Bearer <CRON_SECRET>`, which Vercel sends when the variable is set. Without it, or with a wrong one, it answers 401. When `CRON_SECRET` isn't set, it refuses to run.
  - It runs the same seed as `npm run db:seed`, in one transaction, so it puts back everything the seed owns. That includes removing owner-made Products and uploaded photos.
- The footer's demo note says that the data return to their starting state every night, in all five languages. The README says it too.

### Status colours
- New colour tokens in `globals.css` and `DESIGN.md`: a light tint for each status, plus a blue text colour for the Potvrzeno label. Body text and `muted` text on every tint keep a contrast of at least 4.5:1.
- One pure function maps a derived status to its tint. The desk card and the Packing List card both use it.
- The whole card is tinted. The desk's `opacity-70` on closed cards goes, because the tint now says it.
- The Packing List shows only open Reservations, as now. So it shows yellow and blue.

### Date picker
- `StaffDayNav` gets a GET form with `<input type="date" name="den">`, its `min` and `max` from the screen's `first` and `last`, and a "Zobrazit" button. It sits next to the day links.
- All six screens get the picker from `StaffDayNav`. The separate forms of Pult na jeden den and Návrhy go.
- It works without JavaScript. A day that is out of range or not a date is handled as each screen handles it today.

### Phone entry
- `PhoneMenuPicker` becomes a search field over a list. Each row has the name, the price and "+", which adds 1 piece (`onAdd(id, 1)`).
- The search matches the name, case- and diacritics-insensitive (`fold` from `src/lib/fold.ts`). An empty search lists every Product by Category, in menu order.
- The list has a fixed height and scrolls.
- A Product that can't be reserved is greyed out, says why, and has no "+".
- The quantity field goes. Staff change quantities in the draft's lines.
- The assistant and "Přidat z menu" get the same gap as the rest of the page.

### Recipe rows
- `RecipeForm` becomes a client component that keeps its rows in state.
- Each row has "+" and "−". "+" inserts an empty row below and moves the focus to it. "−" removes the row, and on the only row it empties it.
- A Product without a recipe starts with one empty row.
- The form posts the same fields as now, so saving and skipping empty rows work as before.
- The rows fit a Pixel 7.

### Photo upload
- A new table, `product_photos`, holds the WebP bytes (`bytea`), the width, the height and the creation time. `products.photo` stays a text path: `/products/<slug>.webp` for a stock photo, or `/photos/<id>.webp` for an upload.
- A route handler at `/photos/[file]` serves an upload from Postgres, with `Content-Type: image/webp` and `Cache-Control: public, max-age=31536000, immutable`. A new upload is a new row, so a URL never changes its picture.
- The browser draws the chosen file centre-cropped to 4:3 at 800×600, encodes it as WebP, and shows the preview. Only that is sent. Some browsers (Safari) can't encode WebP from a canvas, and those send JPEG.
- The server takes JPEG, PNG or WebP up to 1 MB, the default body limit of Server Actions. It decodes the picture with sharp, crops and resizes it to 800×600, and re-encodes it as WebP. Re-encoding also drops EXIF data such as the location. Anything else is the photo error. sharp moves to `dependencies`.
- The photo field offers no photo, a stock photo, or "Nahrát vlastní" with a file input. It works on the new Product page and in the editor. Replacing or removing an upload deletes its row.
- `ProductPhoto` shows the "ilustrační foto" badge only for stock photos, decided by the path. The photo credits page is unchanged: it lists the stock photos.
- The seed, and so the nightly reset, deletes every uploaded photo.

### The assistant's cards
- The card limits stay: one or two named requests give up to 4 cards, three or more give up to 10 (`pickCards` in `src/assistant/cards.ts`).
- The prompt (`src/assistant/prompt.ts`) always asks for alternatives, so the cards fill up to the limit with the nearest ones. The rule "Only one when the customer used the product's name" goes.
- A vague word ("chleba") gets a low certainty on each of its matches, so the free places go to it.
- Exceptions:
  - a quantity change, a removal, or a pick of one shown card gives just that card;
  - something the bakery doesn't bake gives no cards;
  - refused and unavailable Products stay out, as now.
- "No" with a new wish ("no, a whole cake for 8") is a refinement. It refuses only the shown cards that don't fit the wish. "Nic z toho" ("none of these") is still a reject and refuses all of them.
- There is no server-side top-up by Category, because it could go against a wish such as "bez masa" (without meat).

### Golden Set eval
- `src/eval/cases.ts` holds the 49 cases of `golden-set.md` as data. Each case has an id, a language, a kind (the section it is in), its messages, an optional Cart with a pickup, and three lists of criteria.
- A criterion is a small typed check on the answer. For example:
  - the best card is X (with a quantity);
  - exactly n cards, or at least n cards;
  - card X is among the cards;
  - a card that the first answer showed (G33);
  - every card is "add" with at most 100 pieces;
  - every card is from Category C;
  - a notice of a kind, for a Product, with a later time;
  - a question with 2–6 options (G37);
  - the reply language is L: the model reports L, and the reply text is in L's script;
  - the reply contains a word or a word stem.
- The scoring is pure (`src/eval/score.ts`):
  - a case passes when every required criterion holds and no forbidden one does;
  - an error or a timeout fails the case;
  - the desirable share is the desirable criteria met, over all desirable criteria.
- The runner (`scripts/ai-eval.mts`) runs each conversation through the engine:
  - with the fixed clock (Tuesday 1 December 2026, 10:00 Prague), the case's Cart and the Czech page, on the eval database;
  - it keeps the answer to every message, because G33 needs the first one;
  - from each answer it keeps the reported language, the card actions, the notices, the question and the reply;
  - it prints the report for each model, per language and per kind, with each failed case and the criteria that failed.
- `cases.test.ts` drops its 35–45 bounds. It checks that every Product and Category in a criterion exists in the demo catalog, that the ids are unique, and that every case has a required criterion.
- The old top-1/top-4 scoring goes.
- Runs:
  - Models: `openai/gpt-4.1-mini`, the default `AI_MODEL`, and `google/gemini-2.5-flash-lite`, both through the AI Gateway.
  - Each model runs once before the prompt change (the baseline) and once after it.
  - The owner enters the AI Gateway key in the secure credential form. It never goes into the chat or the repo. The runs cost about $0.5 in all.
  - The results, with the date and the models, go in `docs/ai-eval.md`.

### README and hand-in
- README.md, in English, starts with a "Česky" link and a section for reviewers:
  - the live link, https://bakery8.vercel.app;
  - the two demo accounts, `majitel@bakery8.test` and `pekar@bakery8.test`, both with the password `bakery8-demo`;
  - the Stripe test card 4242 4242 4242 4242;
  - a 10-minute tour;
  - what is on: the AI assistant, voice, Stripe in test mode, QR Platba with a simulated bank, and Turnstile;
  - what is off and why: Google sign-in unless it is configured, and Telegram, which was built and tested against fakes, then removed (the last version is commit fcbe214);
  - the nightly reset;
  - the limits: free tiers, the AI budget, and rate limits.
- README.cs.md says the same in Czech.
- The stale lines go: Stripe and voice "not live", tickets 12 and 23–26 "not built", the photos "placeholders".
- A short "How it was built" section links the specs, tickets and ADRs in `.scratch/` and `docs/`. The repo stays public with all of them.
- `done` becomes a status in `docs/agents/triage-labels.md`, and every finished ticket and spec gets it.
- `docs/features.md` and `docs/testing.md` follow the code.
- The cover letter (`.scratch/hand-in/cover-letter.cs.md`) is in Czech. It links the live demo and README.cs.md.
- The checklist (`.scratch/hand-in/checklist.md`) lists what only the owner can do:
  - set `CRON_SECRET` in Vercel;
  - reset the demo by hand before sending the link;
  - make a Stripe test payment, then cancel the Reservation and check the refund;
  - make four voice recordings (Czech, Czech mixed with Slovak, Ukrainian, Vietnamese);
  - turn on Google sign-in, if wanted (an OAuth client through `scripts/setup.sh`);
  - scan a Pickup Code's QR on Výdej with a phone.

### Order and commits
- Twelve tickets, in the order of their numbers. Each is committed to `main` when it is done, so each one deploys.
- The baseline run found a privacy leak, so ticket 13 masks a name after "Jsem" and the like. It goes with ticket 10, before the second run.
- Ticket 09's baseline run comes before ticket 10 changes the prompt.

## Testing Decisions

- Test-driven, ticket by ticket (the `tdd` skill).
- Unit and integration tests (Vitest on Postgres) cover:
  - the trust rule without Telegram;
  - the generated Reservations: counts per day, statuses, payments, capacity and determinism;
  - the auth of the cron route;
  - the status-to-tint map and the contrast of the tints;
  - the phone entry search;
  - the recipe row operations;
  - the photo pipeline (crop, size, type, too big, EXIF gone), its route, and the badge rule;
  - the Golden Set cases and their scoring.
- End-to-end tests (Playwright) cover:
  - picking a day with the date picker;
  - searching in phone entry and adding with "+";
  - recipe "+" and "−" on a Pixel 7;
  - uploading a photo for a new Product and seeing it on the menu;
  - the status tints on the desk, checked by attribute or class, not by screenshot.
- The existing specs keep passing. The Mini App spec and the Telegram tests go with their code.
- The Golden Set is not part of CI, because it costs money and depends on the model. It runs by hand.
- No markup snapshots.

## Out of Scope

- A "declined" status apart from Cancelled. GLOSSARY: **Cancelled** covers both.
- Changing the card limits.
- A server-side top-up of cards.
- An AI judge in the eval.
- Photo storage outside Postgres (Vercel Blob, S3), several photos per Product, and any editing beyond the centre crop.
- Telegram in any form, including Telegram voice messages.
- Seeded Reservations paid by card.
- Paid plans: the demo stays on free tiers.
