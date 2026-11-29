# Spec: Bakery8, reservations and the Bake Plan

**Status:** ready-for-agent

The design was settled in a grilling session on 2026-11-26. Terms follow `GLOSSARY.md`. Two decisions have ADRs: Bake Runs (ADR 0001) and the trust rule (ADR 0002). Facts about outside services are in the research notes under `docs/research/`.

## Problem Statement

The owner of a small takeaway bakery in Prague says people phone in to reserve bread and pastry, and that managing those reservations and working out what to bake takes a lot of time.

- One person answers the phone, so callers wait and five people can't reserve at once.
- Reservations are written down by hand. Every day someone adds them up and decides how much to bake for walk-in customers and for Bolt and foodora as well.
- About a third of the people around Jiřího z Poděbrad are foreigners, and many of them would rather not phone in Czech.

## Solution

Bakery8, a fictional bakery for this demo, lets **Customers** make **Reservations** themselves, in their own language, on the website or in Telegram:
- An AI assistant finds **Products** from loose descriptions such as "triangular bun with meat and a hole in the middle". Nothing goes into the cart until the Customer clicks.
- **Staff** use the same assistant to enter phone Reservations in seconds, and they scan a QR **Pickup Code** at the counter.
- Every Reservation lands in a **Bake Run**, so each day's **Bake Plan** builds itself: how many of each Product come out of the oven and when, covering Reservations plus **Counter Stock**. Bakers see which numbers are final.
- Limits, plus an optional prepayment, protect the bakery from fake bulk Reservations.

## User Stories

### Customer on the website

1. As a Customer, I want to browse the menu by category with photos and prices, so that I can see what the bakery bakes.
2. As a Customer, I want the website in Czech by default and switchable to English, Vietnamese, Ukrainian or Russian, so that I understand it without knowing Czech.
3. As a Customer, I want the site to open in my browser's language, so that I don't have to look for the switcher.
4. As a Customer, I want to add Products to a cart and change quantities, so that I can set aside everything I need in one Reservation.
5. As a Customer, I want to choose a pickup date and time within opening hours, so that my Products are ready when I come.
6. As a Customer, I want to see the earliest time each Product can be ready, so that I don't pick a time the bakery can't meet.
7. As a Customer, I want the cart to default to the earliest time everything is ready and to tell me which item sets that time, so that I understand why.
8. As a Customer, I want to split my cart into two Reservations with one click when items are ready on different days, so that I can pick up the quick items sooner.
9. As a Customer, I want to see when a Product is no longer available for my time, and the next possible time, so that I can adjust.
10. As a Guest, I want to reserve with just my name and phone number, so that I don't have to create an account.
11. As a Customer, I want to add a note to my Reservation, so that I can mention wishes such as sliced bread.
12. As a Customer, I want a Pickup Code (QR code and short code) after reserving, so that I can pick up without explaining anything.
13. As a Customer who doesn't speak Czech, I want to pick up by showing the QR code and paying, so that I don't need to talk.
14. As a Customer, I want to cancel my Reservation from its confirmation page, so that the bakery doesn't bake for nothing.
15. As a Customer, I want to know that cancelling before the **Cutoff** is free, so that I can cancel without worry.
16. As a Customer whose Reservation is over the limit, I want to be told the bakery will call me to confirm, so that I know what happens next.
17. As a Customer with a very large order, I want to be told to call the bakery, so that we can agree on it by phone.

### AI assistant

18. As a Customer, I want to describe what I want in my own words, so that I can find a Product whose name I don't know.
19. As a Customer, I want to write in Czech, Slovak, English, Ukrainian, Russian or Vietnamese, even mixed, so that I can use my own language.
20. As a Customer, I want the assistant to answer in the language of my last message, so that I understand the reply.
21. As a Customer, I want up to 4 matching Product cards with photo, name and short description, so that I can recognise the right one.
22. As a Customer, I want to name several Products in one message and get up to 10 cards with the best match for each first, so that I can reserve a whole list quickly.
23. As a Customer, I want each card to show which of my phrases it answers, so that I know which card is which in a long list.
24. As a Customer, I want the quantities from my message ("2 rohlíky") prefilled on the cards, so that I add the right amount in one click.
25. As a Customer, I want nothing added to my cart until I press "+", so that the assistant never reserves for me.
26. As a Customer, I want to refine a request ("no, bigger, with poppy seeds") without repeating everything, so that the conversation feels natural.
27. As a Customer, I want the assistant not to show me the same wrong Products again, so that it doesn't go in circles.
28. As a Customer, I want to move on to another Product in the same chat ("now a potato bun"), so that I don't have to clear anything.
29. As a Customer, I want to change quantities by message ("make the first one 3"), so that I can edit the cart from the chat.
30. As a Customer, I want the assistant to ask a simple question with buttons when it can't find a match, so that we narrow it down together.
31. As a Customer, I want the assistant to tell me honestly when the bakery doesn't bake something, so that I don't waste time.
32. As a Customer, I want only Products available for my pickup time suggested, so that I don't add impossible items.
33. As a Customer, I want the menu and cart to keep working when the assistant is unavailable, so that I can still reserve.
34. As a Customer, I want to dictate my request and correct the recognised text before sending, so that I don't have to type.

### Customer in Telegram

35. As a Customer, I want to reserve by chatting with the bakery's Telegram bot, so that I don't have to open a website.
36. As a Customer, I want the bot to show Product cards with photos and "+" buttons, so that I can choose the same way as on the website.
37. As a Customer, I want one cart message in the chat that updates in place, so that the chat doesn't fill up.
38. As a Customer, I want to share my phone number with one button, so that I don't have to type it.
39. As a Customer, I want the bot to send me the Pickup Code, so that I have it in my chat.
40. As a Customer, I want to send the bot a voice message, so that I can reserve by speaking.
41. As a Customer, I want the bot to use my Telegram language, so that I understand it.
42. As a Customer, I want to open the full menu inside Telegram, so that I can browse comfortably without leaving the app.

### Sign-in, trust and payment

43. As a Customer, I want to sign in with Google or Telegram, so that my history and trust build up over time.
44. As a Regular, I want higher limits without paying in advance, so that I can reserve more.
45. As a Customer, I want to pay online by card, Apple Pay or Google Pay when reserving, so that I can reserve more than the unpaid limit.
46. As a Customer, I want to pay by QR Platba from my banking app, so that I can pay in advance without a card.
47. As a Customer who paid in advance, I want an automatic refund when I cancel before the Cutoff, so that I get my money back.

### Staff

48. As a Staff member taking a call, I want to type the caller's order into the assistant and add the right Products with a click, so that a phone Reservation takes seconds.
49. As a Staff member, I want alternatives for Products the caller described vaguely, so that I can clarify on the phone.
50. As a Staff member, I want to create a Reservation for a caller without limits, so that customers I talk to aren't blocked.
51. As a Staff member, I want a list of Reservations waiting for confirmation, so that I can call those Customers and confirm or decline.
52. As a Staff member, I want to scan a Pickup Code with the tablet's camera, so that I find the Reservation instantly.
53. As a Staff member, I want to find a Reservation by code, name or phone, so that I can serve a Customer who has no QR code.
54. As a Staff member, I want to see the items and total at pickup and mark the Reservation picked up, so that paying at the counter is quick.
55. As a Staff member, I want a packing list per hour, so that I can prepare Reservations before Customers arrive.
56. As a Staff member, I want Reservations nobody picked up by closing to become No-shows, so that unreliable Customers are tracked.
57. As a baker, I want the day's Bake Plan as a list of Bake Runs with totals (Counter Stock plus reserved), so that I know exactly how much to bake.
58. As a baker, I want Bake Runs past their Cutoff marked as final, so that I know those numbers won't change.
59. As a baker, I want to see what changed since I last looked, so that I don't miss new Reservations.
60. As a baker, I want to print the Bake Plan, so that I can hang it in the kitchen.
61. As the owner, I want a 14-day overview of reserved quantities with big orders highlighted, so that I can buy ingredients in time.
62. As the owner, I want to edit Products in Czech and get the other languages automatically, so that the menu stays multilingual without extra work.
63. As the owner, I want to edit the **Standard Schedule** (Bake Run times, Cutoffs, Counter Stock per weekday), so that the plan matches how we bake.
64. As the owner, I want to set the limits and how much Counter Stock Reservations may take after the Cutoff, so that walk-in customers and delivery platforms still get Products.
65. As a Staff member, I want to record that a QR Platba payment arrived (simulated in the demo), so that prepaid Reservations show as paid.

### Later (Could)

66. As the owner, I want to record leftovers or "sold out at" each evening and get suggested Counter Stock from the last four same weekdays, so that we bake closer to demand.
67. As the owner, I want recipes per Product and a shopping list for the coming days, so that buying ingredients is easy.
68. As the owner, I want a list of what Customers asked for that we don't bake, so that I can see unmet demand.
69. As the owner, I want to see how many AI calls were made and what they cost, so that costs stay under control.
70. As a baker, I want an account that shows only the Bake Plan, so that my screen stays simple.

## Implementation Decisions

### Platform and cost

- Next.js (App Router, TypeScript) on Vercel Hobby, Postgres on Neon, Drizzle ORM.
- Everything runs on free tiers: Vercel Hobby, Neon free, Vercel AI Gateway free credits, Deepgram's USD 200 signup credit, Stripe sandbox and Cloudflare Turnstile.
- Vercel Hobby runs cron only once a day. So time-based states (No-show, locked Bake Runs) are derived when data is read, never by scheduled jobs.
- All time logic reads "now" from one clock in Europe/Prague that tests can set.
- The bakery is open every day, 9:00–21:00. Pickup times come in 15-minute steps from 9:00 to 20:45.

### Catalog

- A Product has Czech source text (name, short description), translations into en/vi/uk/ru, AI-generated search descriptors in all five languages, a photo, a category, a price in Kč including VAT, and a made-to-order flag.
- The owner writes in Czech. AI translates on save, and the owner can edit the translations.
- The demo has about 40 Products with AI-generated photos labelled "ilustrační foto".

### Availability (Bake Runs, ADR 0001)

- Input: the Standard Schedule (Bake Runs per Product: oven time, weekdays, Cutoff as hours before, Counter Stock), per-day overrides of Counter Stock, existing Reservations, and now.
- Output, per Product and pickup time: the Bake Run that serves it, the quantity still available and the earliest time it can be ready. For a cart, it also gives the earliest pickup for everything and a split suggestion.
- A Reservation for time T takes from the latest Bake Run that comes out at or before T.
- Before a run's Cutoff, reserved quantity is added on top of its Counter Stock. After the Cutoff, Reservations may take at most a configurable share of the run's Counter Stock (default 50%). When that share is used up, the assistant and the cart offer the next run or another day.
- Made-to-order Products (cakes) have no Counter Stock and a Cutoff days ahead, so they can't be reserved after it.
- A pickup exactly at a run's oven time uses that run. The Cutoff moment itself already counts as after the Cutoff.
- The after-Cutoff share is rounded down (50% of 25 = 12). Pieces already reserved after the Cutoff count toward it.
- Cutoffs are elapsed hours before the oven time. On the two days the clocks change, a day-long Cutoff therefore moves by an hour in wall-clock time.

### Reservations

- Statuses: Čeká na potvrzení (pending), Potvrzeno (confirmed), Vyzvednuto (picked up), Zrušeno (cancelled) and Nevyzvednuto (No-show). No-show is derived once closing time passes on the pickup day.
- Payment state is separate from status: unpaid, paid or refunded.
- One pickup date and time per Reservation. The cart defaults to the latest "earliest ready" time among its items and says which item sets it. When items fall on different days, it offers a one-click split into two Reservations.
- The Pickup Code is a short code unique among open Reservations (e.g. R-4821). The QR code encodes that code.
- Cancelling is free until the earliest Cutoff among the Reservation's items, and the items return to Counter Stock. After that Cutoff the Customer can still cancel, but a prepayment is not refunded automatically; Staff may refund by hand.
- Customers get no messages after the confirmation. When something unusual happens, Staff call the Customer.

### Trust and limits (ADR 0002)

- **Guests** and new Customers: up to 500 Kč on the total and 10 pieces per Product without paying.
- **Regulars**: up to 1,000 Kč without paying.
- Two or more No-shows in the last 90 days: every new Reservation becomes pending.
- Paid in advance: up to 2,500 Kč.
- Above 2,500 Kč: "Zavolejte nám". Staff enter it by hand.
- The owner can configure all thresholds. Limits are inclusive: 500 Kč passes, 501 Kč doesn't.
- Over-limit Reservations are created as pending, and the Customer is told the bakery will call.
- Staff-entered Reservations skip limits.
- Regular status belongs to verified identities only: a Google account, a Telegram account, or a phone number entered by Staff after a call. It needs a picked-up Reservation and no No-shows in the last 90 days.
- Guest No-shows are remembered per phone number, but they only count against later Guest Reservations with that number.
- When the same phone number is verified by two sources, the histories merge.

### Assistant

- One channel-agnostic engine serves the web chat, Staff phone entry and Telegram.
- Input: the message text (or a voice transcript), the conversation state and the catalog with availability for the chosen pickup time. Output: the reply text, a flat list of Product cards and changes to the state.
- Conversation state = the cart + open requests + the last 4 messages. Each open request keeps a running description built from all refinements and the list of Products already rejected. Rejected Products are not shown again.
- Card count: up to 4 cards when 1–2 Products are named, up to 10 when 3 or more are named.
  - The best match for each named Product comes first, in the order named.
  - Free slots go to alternatives for the least certain matches.
  - Each card shows the phrase it answers and the quantity taken from the message.
  - At most 10 Products per message; for the rest, the assistant asks for the next message.
- After 3 failed attempts, the assistant asks a question with buttons. If nothing fits, it says so honestly.
- The assistant replies in the language of the last message and understands Czech mixed with Slovak.
- The whole catalog goes in the prompt; there is no vector search. Names and phone numbers are never sent to the model.
- Structured output uses a flat schema: every property is required (nullable instead of optional). The server drops cards with unknown or unavailable Products and clamps quantities to 1–100.
- Customer text always goes to the model as a separate user message, never inside the system prompt.
- Models are called through the Vercel AI SDK and the Vercel AI Gateway free tier. The model ID comes from configuration.
  - Start with `openai/gpt-4.1-mini`; `google/gemini-2.5-flash-lite` and `alibaba/qwen3.7-flash` are candidates. The eval set picks the default.
  - Never buy Gateway credits on this Vercel team, because that ends the free tier. The paid fallback is Gemini 3.5 Flash-Lite bought directly from Google (USD 5 prepay).
  - Google's free Gemini tier is not an option: its terms forbid it for apps used from the EEA.
- When the model fails or the free credit is gone, the chat says "AI pomocník je teď přetížený, vyberte prosím z menu", and the menu and cart keep working.

### Bake Plan

- For a chosen day: Bake Runs sorted by oven time, each with total = Counter Stock + reserved, e.g. "Rohlík 14:30 — 68 (60 + 8 rezervací)".
- Runs past their Cutoff show a lock.
- A Reservation cancelled after its run's Cutoff does not change the run's total (the dough is made): its pieces go to Counter Stock. One cancelled before the Cutoff shrinks the run.
- "New since your last visit" is tracked per Staff member.
- The plan has a print view.
- A 14-day overview shows reserved quantities per day and Product, with when each Reservation came in, big or made-to-order Reservations highlighted, and a "new since yesterday" filter.

### Payments

- Stripe hosted Checkout in CZK (sandbox): card, Apple Pay and Google Pay. It is hidden below 15 Kč.
- An idempotent webhook marks the Reservation paid, and the success page checks too. Cancelling before the Cutoff refunds through the API.
- QR Platba uses the SPAYD format with amount, CZK, the variable symbol (Reservation number) and the message "DEMO NEPLATIT".
- The demo account deliberately fails the IBAN check and the Czech account check, and uses the non-existent bank code 0000, so no real money can move. "DEMO – fiktivní účet" is shown next to the code.
- Incoming payments go through a bank-feed interface. The demo implementation is a Staff button, "Simulovat příchozí platbu". A matcher pairs payments by variable symbol + amount and ignores duplicates. A Fio API implementation is described, not built.

### Identity and sign-in

- Better Auth handles sign-in (Auth.js is now part of it).
- Staff sign in with email and password, with sign-up disabled. Demo accounts come from the seed, and their credentials go in the public README: this is a test site.
- Customers sign in with:
  - Google, using only openid/email/profile with the consent screen in production, so no Google verification is needed;
  - Telegram OpenID Connect with the phone scope, which gives a verified phone number.
- Telegram bot users are identified by their Telegram account. A contact shared via the bot's contact button is accepted only when its user ID equals the sender's and the message isn't forwarded.
- Phone numbers are normalised to E.164, with +420 as the default.

### Channels

- Customer website, mobile-first.
- Staff web app: tablet at the counter, desktop for planning. QR scanning uses the device camera in the browser.
- Telegram bot over a webhook with a secret token:
  - photo cards with inline buttons (callback data ≤ 64 bytes, captions ≤ 1,024 characters);
  - one cart message edited in place;
  - pickup time chosen with inline keyboards;
  - Pickup Code sent as an image, plus a cancel button.
- Telegram Mini App: opens the website inside Telegram. The server validates Telegram's init data and rejects it when it is older than 24 hours.

### Speech

- Deepgram Nova-3 in multilingual mode, opted out of model improvement.
- On the website, a recorder sends WebM/Opus or MP4, and the transcript goes into the chat input for editing.
- Telegram voice notes (OGG/Opus) are transcribed. The bot replies "Rozumím: …" together with the cards.

### Languages

- Czech is the source. UI strings are translated once by AI and committed.
- The site detects the browser language and has a switcher. The bot follows Telegram's language code.
- There is no Slovak UI. A browser that prefers Slovak gets the Czech UI, even when it also lists English, because Slovaks read Czech more easily than English.

### Anti-spam

- Turnstile on web checkout.
- Per-IP rate limits: 10 checkouts per hour, 30 assistant messages per 10 minutes and 5 voice clips per minute.
- The limits above.

### Data model (conceptual)

- Product
- Standard Schedule entry (Product, weekdays, oven time, Cutoff offset, Counter Stock), plus Counter Stock overrides for single days
- Reservation, with items referencing their Bake Run (Product + date + oven time)
- Customer and their verified identities (Google, Telegram, Staff-entered phone)
- Staff user
- Settings: limits, the after-Cutoff share, opening hours
- Payment records and simulated bank movements
- Assistant conversation state

Could tickets add evening feedback per Bake Run, recipes, unmatched requests and an AI call log.

### Demo

- Bakery8 is fictional and must not resemble the real bakeries on the square.
- The footer reads "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje."
- There is no exact address: "Vinohrady, 5 min od metra Jiřího z Poděbrad".
- The seed creates Reservations around the day it runs. Re-run it before sending the link.

## Testing Decisions

- Development is test-first (TDD). Each ticket starts with failing tests for its acceptance criteria at the seams below, then the code that makes them pass.
- A good test checks behaviour through a module's public interface, never its internals. Prefer the highest seam.
- Ticket 02 builds the test infrastructure first:
  - a real test Postgres, reset between test files;
  - one clock that tests can set;
  - a dependency container for fakes.
  Each later ticket adds only the fake it needs (model, Telegram, Stripe, Turnstile, Deepgram).
- Tests never call real outside services; only Postgres is real. QR codes are checked by their encoded string, not by pixels.
- Each business rule is tested once, at the service: limits in tickets 06, 17 and 18, the Cutoff refund in 18. The web and Telegram channels each get one smoke test showing they call the service.
- **Availability module:** pure and table-driven (Vitest), with the scenarios from the design discussion:
  - the 14:30 rohlík run with 60 Counter Stock + 8 reserved;
  - 100 rohlíky after the Cutoff capped at 60;
  - a cake four days ahead;
  - a cart that splits across days.
  Plus the boundaries: 9:00–20:45, the exact oven time, the Cutoff minute, the share rounding and the two days the clocks change.
- **Reservation service:** tested against a real Postgres (Vitest):
  - create, cancel, confirm and pick up, with limits and the trust rule;
  - two Reservations racing for the last pieces;
  - Pickup Code uniqueness;
  - phone normalisation.
- **Assistant engine:**
  - state transitions (refine, new Product, change quantity, remove, clarify) with a scripted fake model;
  - server checks on the model's output, the fallback text, prompt injection, and no personal data in the prompt.
  Real model quality is measured by the eval set, which runs on demand and not in CI because it spends credit.
- **Webhooks:** recorded payloads are fed into the handlers:
  - Telegram, with a fake Bot API client that checks the calls;
  - Stripe, with test-signed events.
  Duplicates must have no effect.
- **Security:** each of the following has a test with bad input:
  - Staff route protection;
  - Turnstile;
  - rate limits;
  - the Telegram webhook secret;
  - Mini App init data;
  - Telegram ID tokens;
  - Stripe signatures.
- **End-to-end (Playwright):** three flows, all against a build with fakes and a fixed clock. Bake Plan totals are tested at the service.
  - a smoke test;
  - the guest Reservation with QR code and cancellation;
  - one Staff flow: confirm, search, pick up.
- Prior art: none yet. The repo has no code.

## Out of Scope

- Stock and ERP, and integration with the bakery's POS system.
- Bolt/foodora integration (possible through Deliverect). Their sales stay inside Counter Stock.
- WhatsApp: a good idea in theory, but not for a take-home.
- ML forecasting.
- A real bank feed (Fio API).
- SMS, e-mail, reminders and status-change messages.
- Oven capacity planning, delivery, invoices, several locations, and a Slovak UI.

## Further Notes

- Research behind these decisions:
  - market and location;
  - audience and messaging apps;
  - integrations and services;
  - LLM and speech free tiers;
  - free LLM APIs;
  - payments and sign-in.
- Risks to check early:
  - the Gateway free tier's limits are not published, so ticket 12 includes a burst test;
  - it is unverified whether Telegram's login accepts a `*.vercel.app` URL;
  - it is unverified how banking apps react to the fictional IBAN;
  - Czech mixed with Slovak in voice input is untested.
- Every outside account is set up by the developer, guided by the setup wizard (ticket 01).
