[Česky](README.cs.md)

# Bakery8

Bakery8 is a fictional takeaway bakery in Prague. Customers reserve bread and pastry on the website, in Telegram or by phone, and every Reservation lands in a Bake Run, so the Bake Plan of each day builds itself. It is a demo: nothing here is a real business. Do not enter real data.

Words with a capital letter (Reservation, Bake Run, Cutoff, Guest...) are defined in the [glossary](GLOSSARY.md).

## Getting started

- **Live site:** https://bakery8.vercel.app
- **Telegram bot:** not created yet. The code is finished and tested; the bot's link belongs here once it exists.
- **Staff:** [bakery8.vercel.app/staff/prihlaseni](https://bakery8.vercel.app/staff/prihlaseni), e-mail `majitel@bakery8.test`, password `bakery8-demo`. The account is public on purpose, because this is a test site.
- **Baker:** the same sign-in page, e-mail `pekar@bakery8.test`, password `bakery8-demo`. It sees only the Bake Plan and its print view.

### What is live today

Since 13 December 2026 the live site runs the latest `main`, and every push to `main` deploys it. It has the menu in five languages, Guest Reservations with a Pickup Code, QR Platba, the AI assistant in the chat (on the Gateway's free credit), the Staff screens and the Baker account. Not on the live site yet, because their keys are not set: the Telegram bot and Mini App, sign-in with Google or Telegram, card payments with Stripe, and voice input. They are finished and tested on `main`, and the local fakes below show them with no account and no key.

### Run it locally, with no keys

You need Node.js 24 and Docker.

1. Create `.env.local` in the root of the repo:

   ```
   DATABASE_URL=postgres://postgres:postgres@localhost:54329/postgres
   BETTER_AUTH_SECRET=local-demo-secret-0123456789abcdef0123456789abcdef
   BAKERY_FAKES=1
   ```

2. Install, start Postgres, create the tables, seed the demo and start the app:

   ```
   npm ci
   npm run test:db
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

3. Open http://localhost:3000.

With `BAKERY_FAKES=1` every outside service is a fake. The assistant is a simple word matcher that answers in Czech, dictation always hears the same sentence, a card payment succeeds at once, and the bot check always passes. The database, the availability, the limits and the Bake Plan are the real ones. The seed creates Reservations around the moment it runs (the hand-written story and generated ones, 6 to 12 on each day from 7 days back to 13 days ahead, some paid by QR Platba); run it again to move them to today.

### A ten-minute tour

1. **Reserve as a Guest.** Add a few Products to the cart on the menu, then open "Košík" in the header (on a phone, in the burger menu). The cart page picks the earliest time when everything is ready and says which Product sets it; choose another day or time if you like. Fill in a name and a phone number (any valid Czech one, such as 777 123 456) and press "Rezervovat". You get a Pickup Code as a QR code and as a short code, and the link to cancel.
2. **Go over a limit.** Reserve for more than 500 Kč, or more than 10 pieces of one Product: the Reservation waits for confirmation by phone. Above 2,500 Kč the page asks you to call.
3. **Ask the assistant.** On the "AI assistant" page (`/asistent`, in the header) write "2 rohlíky a koláč s mákem" and press "+" on the cards.
4. **Pay in advance.** Use a Stripe test card (below), or "QR Platba" on the confirmation page. The bank account is a fictional one that fails every check, so do not send the payment.
5. **Work as Staff.** Sign in at `/staff/prihlaseni`. Confirm the over-limit Reservation in **Rezervace** (the first one was confirmed at once), find it in **Výdej** by its code, see it in **Balení**, and see its pieces in **Plán pečení** and **Přehled**. Enter a call in **Telefon**. Change a limit or a Bake Run in **Nastavení**.

### Stripe test cards

Card payments run in Stripe's test mode only: nobody is ever charged. Use any future expiry date and any CVC. (The local fakes pay at once and never show the card form.)

| Card | What happens |
| --- | --- |
| 4242 4242 4242 4242 | Succeeds |
| 4000 0020 3000 0002 | Succeeds (a Czech Visa) |
| 4000 0000 0000 9995 | Is declined |
| 4000 0025 0000 3155 | Asks for 3-D Secure |
| 4000 0000 0000 7726 | The refund is pending first, then succeeds |
| 4000 0000 0000 5126 | The refund fails later, and Staff refund by hand |

## What it does

- **Website** (mobile first; Czech, English, Vietnamese, Ukrainian, Russian): the menu, a cart page (`/kosik`) that knows when everything is ready, reserving without an account, a Pickup Code, cancelling, paying in advance, sign-in with Google or Telegram, dictation.
- **Telegram**: a bot with Product cards, one cart message edited in place, pickup times, the Pickup Code and voice messages, and a Mini App that opens the website inside Telegram.
- **Staff** (Czech): the reservations desk, phone entry with the same assistant, pickup by QR code, the packing list, the Bake Plan with a print view, a 14-day overview, recipes with a shopping list for the next days, what Customers asked for but we do not bake, AI usage with an estimated cost, and the owner's settings (catalog, Standard Schedule, Counter Stock, limits).

Each feature in detail, with its limits and how to connect its service: [docs/features.md](docs/features.md).

## Why

### The owner's problem

Customers phone in to reserve bread and pastry. One person answers, so callers wait. Reservations are written down by hand, and every day someone adds them up and decides how much to bake, for walk-in customers and for delivery platforms as well. Both the phone and the planning cost a lot of time.

So there are two jobs, and they are the same data seen from two sides: let Customers reserve without the phone, and turn the Reservations into a Bake Plan without anyone adding them up.

Around Jiřího z Poděbrad roughly a third of the residents are foreigners ([research](docs/research/audience-and-messaging.md)), and many of them would rather not phone in Czech. That is why there are five languages, an assistant that understands loose descriptions, and a QR code that needs no talking at the counter. Phoning still works: Staff type the call into the same assistant.

### Bake Runs, not one bake per Reservation

A bakery fills the oven at set times. Three rohlíky for 15:30 and five for 15:45 are not two jobs: both come from the 14:30 Bake Run, whose total is 60 for the counter + 8 reserved = 68. A Reservation takes from the latest Bake Run before its pickup time. Until the run's Cutoff, reserved pieces are added on top of its Counter Stock. After it the dough is made, so a Reservation can only take a share of the Counter Stock (half by default). A night shift is a run with an early Cutoff, and a cake is a run with no Counter Stock and a Cutoff days ahead, so neither needs a rule of its own.

The options we rejected are in [ADR 0001](docs/adr/0001-bake-in-runs.md).

### Trust belongs to verified identities

Reserving without paying invites fake bulk Reservations, and every obstacle costs real Customers. The compromise is a limit: a Guest or a new Customer may reserve up to 500 Kč and 10 pieces of a Product without paying, a Regular up to 1,000 Kč, and whoever pays in advance up to 2,500 Kč. Over the limit the bakery calls back.

Being a Regular is tied to a Google account, a Telegram account, or a phone number that Staff entered after a call, never to a number typed into the website. Otherwise anyone could type a Regular's number and get their limits, or spoil their record with No-shows. See [ADR 0002](docs/adr/0002-trust-belongs-to-verified-identities.md).

### How the AI assistant works

```mermaid
flowchart LR
  web["Website and Mini App"] --> engine
  telegram["Telegram bot"] --> engine
  staff["Staff phone entry"] --> engine
  whatsapp["WhatsApp (next step)"] -.-> engine
  engine["One assistant engine"] -->|"cards that a person adds with +"| core["Reservation and Bake Plan core"]
  style whatsapp stroke-dasharray: 5 5
```

One engine serves every channel. A channel only draws its answer: cards on the website and for Staff, photo messages in Telegram. The menu and the cart also reach the core without the assistant, so reserving works when the AI does not.

- **The model only interprets.** It gets the whole catalog (42 Products, so there is no vector search) with search words in five languages, the state of the conversation and the message. It returns a flat structure: what is asked for, which Products could match, how many pieces.
- **The code decides.** The engine drops unknown and unavailable Products, clamps quantities, chooses the cards and remembers what was refused. After three failed attempts it asks a question with buttons.
- **Nobody reserves by accident.** The assistant has no way to write the cart: only a press of "+" does. A prompt injection can at worst show the wrong cards.
- **Privacy.** The engine has no input for a name or a phone number. Phone numbers, e-mails and introduced names typed into the chat are masked before they reach the model, as well as patterns can do it.
- **It may fail.** When the model is down, slow or out of credit, the chat says so, and the menu and the cart keep working.

### Zero cost

A small bakery should be able to try this for nothing, and so should we.

| Need | Choice | Why |
| --- | --- | --- |
| Hosting | Vercel Hobby | Free for a demo. Its cron runs once a day, so locked runs and No-shows are derived when data is read, never by a job. |
| Database | Neon free (Postgres) | Scales to zero. The tests run on the same Postgres in Docker. |
| AI | Vercel AI Gateway free credit | It needs a card on file, which is not charged. Google's free Gemini tier is ruled out: its terms forbid it for apps used from the EEA. See [free LLM APIs](docs/research/free-llm-apis.md). |
| Speech | Deepgram's signup credit | Lists all the languages in one multilingual model. Mixed Czech and Slovak is untested. See [speech research](docs/research/llm-and-speech-free-tiers.md). |
| Card payments | Stripe sandbox | Test mode only. See [payments research](docs/research/payments-and-sign-in.md). |
| Bank transfer | QR Platba | A QR code costs nothing. The bank feed is simulated. |
| Bots | Cloudflare Turnstile | Free, and it usually asks the person nothing. |
| Phone numbers | Telegram contact, or a call | An SMS code costs money for every message. |

### What we know it does not prove

- **The AI meets a real model only in the eval.** Every test uses a fake model. The [eval](docs/ai-eval.md) sent 45 requests in six languages to three models on the Gateway's free tier: `gpt-4.1-mini` found the right Product for 96 % of them in about 3 s and stays the default. It still sometimes answers "we don't bake that" without recording the request for the owner's list.
- **Stripe, Deepgram, Google sign-in, Telegram sign-in and the bot** are tested against fakes and signed or recorded payloads, not against the real services.
- **The camera scanner** works in Chromium with a fake camera that sees the QR code. It has not been tried on a real phone yet.
- **The Product photos are free stock photos of similar pastries**, not of this bakery's own goods. Pexels and Wikimedia Commons are credited with author and license at `/zdroje-fotografii`.
- **No native speaker has read the translations.** AI wrote them and a second AI pass checked them.

## How this was built

One developer built this with Claude Code. The developer made the decisions, and what was decided is in the repo.

1. **The grilling session** (26 November 2026). Before any code, Claude interviewed the developer about the assignment round by round until the design was settled, with the [grill-with-docs](.claude/skills/grill-with-docs/SKILL.md) skill. The transcript was not kept. What it produced is one commit: [c82ea55](https://github.com/GameTV12/bakery/commit/c82ea55d9f11bd8b2e63d9df4e2c9c64fa6271ed).
2. **The glossary**: [GLOSSARY.md](GLOSSARY.md). One word for one thing, in the code, the tickets and the conversation.
3. **The decisions**: [ADR 0001, Bake Runs](docs/adr/0001-bake-in-runs.md) and [ADR 0002, the trust rule](docs/adr/0002-trust-belongs-to-verified-identities.md) and [ADR 0003, dropping Telegram](docs/adr/0003-drop-the-telegram-channel.md), with the options that lost.
4. **The research notes**, with sources and marks for what is a fact and what an inference:
   - [the audience and messaging apps](docs/research/audience-and-messaging.md)
   - [the bakery market and the location](docs/research/bakery-market-and-location.md)
   - [integrations and services](docs/research/integrations-and-services.md)
   - [LLM and speech free tiers](docs/research/llm-and-speech-free-tiers.md)
   - [free LLM APIs](docs/research/free-llm-apis.md)
   - [payments and sign-in](docs/research/payments-and-sign-in.md)
5. **The spec and the tickets**: [spec.md](.scratch/bakery8/spec.md) and [26 tickets](.scratch/bakery8/issues). Each ticket is a vertical slice with acceptance boxes, and its comments say what was built, what is still open and what the next ticket needs to know. Tickets 12 and 23 to 26 are not built.
6. **The code.** One ticket, one fresh session: Claude Opus plans and checks, a [coder subagent](.claude/agents/coder.md) on Claude Sonnet writes the tests first and then the code, a review checks it against the standards and against the ticket, and the ticket is committed to `main`. The [rules](CLAUDE.md) are short.
7. **The tests**: [docs/testing.md](docs/testing.md). Vitest on a real Postgres, Playwright on a build with fakes, no call to any outside service but Postgres. [CI](.github/workflows/ci.yml) runs them all on every push.

## Developer setup

To run the app against the real services, let the setup wizard, [scripts/setup.sh](scripts/setup.sh), walk you through every account and key. It writes them to `.env.local`, skips what is already there, and ends with how to copy them to Vercel. It needs bash; on Windows use Git Bash, because `bash` in PowerShell starts WSL.

```
bash scripts/setup.sh
```

On Windows, from PowerShell:

```powershell
& "C:\Program Files\Git\bin\bash.exe" scripts/setup.sh
```

How to run the tests is in [docs/testing.md](docs/testing.md), and the details of every service in [docs/features.md](docs/features.md). `npm run db:seed` replaces every Reservation and resets the demo in the database of `.env.local`.

## Next steps

- **WhatsApp.** A good idea in theory, because most Czechs use it ([research](docs/research/audience-and-messaging.md)), but not for a take-home: it needs a Meta business account, a phone number of its own, and it is priced per message. The engine does not know its channels, so WhatsApp would be one more of them.
- **Bolt and foodora through Deliverect.** We found no public self-service API for a small merchant at either ([research](docs/research/integrations-and-services.md)), so their sales stay inside Counter Stock for now. Deliverect is the paid middleware that could feed them in.
- **A Fio bank feed.** The matcher of QR payments already takes movements from a `BankFeed` interface. [How to plug in the Fio API](docs/features.md#plugging-in-a-real-bank-feed-the-fio-api-described-not-built) is described step by step.
- **Stock and POS integration.** Counter sales would lower Counter Stock as they happen, and recipes would turn the Bake Plan into ingredients to buy.
- **ML forecasting.** It needs months of sales first. The simple step before it is built: Staff record the leftovers or the sell-out time of each run every evening, and the owner gets a suggested Counter Stock from the last four same weekdays, to accept in one click ([how it works](docs/features.md#evening-results-and-suggestions)).
- **SMS and other notifications.** Reminders and status changes by SMS, e-mail or Telegram. Today Staff call when something unusual happens, which costs nothing and suits a small bakery.
