[Česky](README.cs.md)

# Bakery8

Bakery8 is a fictional takeaway bakery in Prague. Customers reserve bread and pastry on the website or by phone, and every Reservation lands in a Bake Run, so the Bake Plan of each day builds itself. It is a demo: nothing here is a real business. Do not enter real data.

Words with a capital letter (Reservation, Bake Run, Cutoff, Guest...) are defined in the [glossary](GLOSSARY.md).

## For reviewers

- **Live site:** https://bakery8.vercel.app. Staff sign in at [bakery8.vercel.app/staff/prihlaseni](https://bakery8.vercel.app/staff/prihlaseni).
- **The two accounts.** They are public on purpose, because this is a test site.
  - **Staff (the owner):** e-mail `majitel@bakery8.test`, password `bakery8-demo`. It sees every Staff screen.
  - **Baker:** e-mail `pekar@bakery8.test`, password `bakery8-demo`. It sees only the Bake Plan and its print view.
- **Paying in advance:** by QR Platba. Its bank account is fictional, so never send money: in the demo, Staff stand in for the bank. Card payment is built but off ([why](#what-is-off-and-why)).
- **The nightly reset.** The demo goes back to its seed every night, at about 3:00 Prague time (Vercel Cron, `0 2 * * *` UTC; on the Hobby plan it can come at any minute of that hour). Whatever you change is gone the next day, and nothing you do breaks it for the next reviewer.

### A 10-minute tour

1. **The menu in five languages.** Change the language in the header: Czech, English, Vietnamese, Ukrainian and Russian.
2. **The AI assistant.** Open "AI asistent" in the header. "chleba" gives four breads; "2 rohlíky a koláč s mákem" gives cards, and "+" on a card adds it to the Cart. The microphone is for voice, and it hears the language of the interface.
3. **Reserve as a Guest.** Add a few Products, then open "Košík". The Cart picks the earliest time when everything is ready and says which Product sets it. Fill in a name and any valid Czech phone number, such as 777 123 456, and press "Rezervovat". You get a Pickup Code as a QR code and a short code, and a link to cancel.
4. **Pay in advance.** On the Reservation's page open "Zaplatit předem převodem (QR Platba)". Its bank account is fictional: never send money. Staff simulate the payment in step 6.
5. **Go over a limit.** Reserve for more than 500 Kč, or more than 10 pieces of one Product: the Reservation waits for a call. Above 2,500 Kč the page asks you to call.
6. **Staff, signed in as the owner** at `/staff/prihlaseni`:
   - **Rezervace:** the cards are coloured by status, and a date picker with "Zobrazit" shows another day. Confirm the waiting Reservation with "Potvrdit". On your Reservation from step 3, "Simulovat příchozí platbu" stands in for the Customer's bank and marks it paid by transfer.
   - **Výdej:** find a Reservation by its code, or scan its QR code with a phone.
   - **Balení:** what is still to prepare, by pickup hour.
   - **Plán pečení:** today's 14:30 Rohlík run is 60 + 8 = 68, the example of [ADR 0001](docs/adr/0001-bake-in-runs.md).
   - **Telefon:** the search in "Přidat z menu", and the assistant, which Staff use during a call.
   - **Nastavení:** add a new Product ("Výrobky") with your own photo ("Nahrát vlastní"), and give it a recipe with "+" and "−".
7. **Cancel the paid Reservation** with its link. If its page promised the money back, the desk of **Rezervace** asks Staff to send it back by transfer, and "Peníze vráceny převodem" records it.

### What is on

Live on 20 December 2026:

- the AI assistant, on the Vercel AI Gateway (`openai/gpt-4.1-mini`);
- voice input (Deepgram);
- QR Platba, with a simulated bank feed;
- the Turnstile bot check;
- five languages;
- every Staff screen, and the Baker account;
- the nightly reset.

### What is off, and why

- **Card payments (Stripe).** Built, and tested against a fake Stripe, but off on the live site because they are redundant: QR Platba already covers paying in advance, and a QR code costs nothing, while each card payment would cost the bakery a fee. The code and its tests stay. With the two Stripe keys, which [scripts/setup.sh](scripts/setup.sh) walks through, the card option appears and the [test cards](#stripe-test-cards) work, such as 4242 4242 4242 4242.
- **Sign-in with Google.** The code is done and tested against fakes, but off on the live site on purpose. Reviewers would sign in with their real Google accounts, in a demo that asks for no real data, and the nightly reset does not delete accounts. A new account would also change little: until it has a picked-up Reservation, it has the same 500 Kč limit as a Guest. [scripts/setup.sh](scripts/setup.sh) walks through the OAuth client that turns it on. Without the keys the website shows no sign-in at all: `src/components/customer-sign-in.tsx` renders nothing when there is no provider.
- **Telegram:** the bot, the Mini App and sign-in with Telegram. They were built and tested against fakes, then removed before the hand-in, because a reviewer would need their own bot from BotFather to try them. [ADR 0003](docs/adr/0003-drop-the-telegram-channel.md) has the reasons, and [commit fcbe214](https://github.com/GameTV12/bakery/commit/fcbe214) is the last version with Telegram.
- **WhatsApp, Bolt and foodora, and a real bank feed** are next steps: see [Next steps](#next-steps).

### Limits

- **Free tiers.** The AI Gateway's free monthly credit: when it runs out, the chat says so, and the menu and the Cart keep working. Deepgram's signup credit. Neon free, which scales to zero, so the first request after a quiet while can take a few seconds. Vercel Hobby.
- **Per IP:** 30 assistant messages per 10 minutes, 5 voice clips per minute, 10 checkouts per hour and 20 Staff sign-ins per 15 minutes (`src/lib/rate-limit.ts`).
- **The trust limits:** without paying, a Guest or a new Customer may reserve up to 500 Kč and 10 pieces of a Product, a Regular up to 1,000 Kč, and whoever pays in advance up to 2,500 Kč. Over the limit the bakery calls back ([why](#trust-belongs-to-verified-identities)).

## Run it locally, with no keys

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

## Stripe test cards

Card payments are off on the live site ([why](#what-is-off-and-why)). With `BAKERY_FAKES=1` the fake pays at once and never shows the card form. With `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from a Stripe sandbox ([how](docs/features.md#card-prepayment)) they run in Stripe's test mode, where nobody is ever charged. Use any future expiry date and any CVC.

| Card | What happens |
| --- | --- |
| 4242 4242 4242 4242 | Succeeds |
| 4000 0020 3000 0002 | Succeeds (a Czech Visa) |
| 4000 0000 0000 9995 | Is declined |
| 4000 0025 0000 3155 | Asks for 3-D Secure |
| 4000 0000 0000 7726 | The refund is pending first, then succeeds |
| 4000 0000 0000 5126 | The refund fails later, and Staff refund by hand |

## What it does

- **Website** (mobile first; Czech, English, Vietnamese, Ukrainian, Russian): the menu, a Cart page (`/kosik`) that knows when everything is ready, reserving without an account, a Pickup Code, cancelling, paying in advance, sign-in with Google when it is configured, voice input.
- **Staff** (Czech): the reservations desk, phone entry with the same assistant, pickup by QR code, the packing list, the Bake Plan with a print view, a 14-day overview, recipes with a shopping list for the next days, what Customers asked for but we do not bake, AI usage with an estimated cost, and the owner's settings (catalog with the bakery's own photos, Standard Schedule, Counter Stock, limits).
- **Baker** (Czech): the Bake Plan and its print view, nothing else.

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

Being a Regular is tied to a Google account or to a phone number that Staff entered after a call, never to a number typed into the website. Otherwise anyone could type a Regular's number and get their limits, or spoil their record with No-shows. See [ADR 0002](docs/adr/0002-trust-belongs-to-verified-identities.md), and [ADR 0003](docs/adr/0003-drop-the-telegram-channel.md) for why Telegram is no longer one of the identities.

### How the AI assistant works

```mermaid
flowchart LR
  web["Website"] --> engine
  staff["Staff phone entry"] --> engine
  whatsapp["WhatsApp (next step)"] -.-> engine
  engine["One assistant engine"] -->|"cards that a person adds with +"| core["Reservation and Bake Plan core"]
  style whatsapp stroke-dasharray: 5 5
```

One engine serves every channel. A channel only draws its answer: cards on the website and for Staff. The menu and the cart also reach the core without the assistant, so reserving works when the AI does not.

- **The model only interprets.** It gets the whole catalog (42 Products, so there is no vector search) with search words in five languages, the state of the conversation and the message. It returns a flat structure: what is asked for, which Products could match, how many pieces.
- **The code decides.** The engine drops unknown and unavailable Products, clamps quantities, chooses the cards and remembers what was refused. After three failed attempts it asks a question with buttons.
- **Nobody reserves by accident.** The assistant has no way to write the cart: only a press of "+" does. A prompt injection can at worst show the wrong cards.
- **Privacy.** The engine has no input for a name or a phone number. Phone numbers, e-mails and introduced names typed into the chat are masked before they reach the model, as well as patterns can do it.
- **It may fail.** When the model is down, slow or out of credit, the chat says so, and the menu and the cart keep working.

### Zero cost

A small bakery should be able to try this for nothing, and so should we.

| Need | Choice | Why |
| --- | --- | --- |
| Hosting | Vercel Hobby | Free for a demo. Its cron runs once a day, and that run is the nightly reset of the demo. Locked runs and No-shows are derived when data is read, never by a job. |
| Database | Neon free (Postgres) | Scales to zero. The tests run on the same Postgres in Docker. |
| AI | Vercel AI Gateway free credit | It needs a card on file, which is not charged. Google's free Gemini tier is ruled out: its terms forbid it for apps used from the EEA. See [free LLM APIs](docs/research/free-llm-apis.md). |
| Speech | Deepgram's signup credit | Nova-3 hears each language of the interface on its own, and Slovak with the Czech model. See [speech research](docs/research/llm-and-speech-free-tiers.md). |
| Card payments | Stripe sandbox, off on the live site | Test mode only. QR Platba already covers paying in advance. See [payments research](docs/research/payments-and-sign-in.md). |
| Bank transfer | QR Platba | A QR code costs nothing. The bank feed is simulated. |
| Bots | Cloudflare Turnstile | Free, and it usually asks the person nothing. |
| Phone numbers | A call | Staff enter the number after a call. An SMS code costs money for every message. |

### What we know it does not prove

- **The AI meets a real model in the eval, and by hand on the live site.** The tests use a fake model. The [Golden Set](.scratch/hand-in/golden-set.md) is 49 conversations in six languages, each with required, forbidden and desirable criteria that code scores, with no second model to judge. `openai/gpt-4.1-mini`, the default, passed 46 of the 49 in the last run on 19 December 2026: 22 before the prompt change, 45 and 44 after it, and 46 after the conversation fixes. [docs/ai-eval.md](docs/ai-eval.md) has the runs of two models and the known gaps:
  - "bez masa" can still get a meat alternative;
  - the model's answers vary from run to run, also at temperature 0: in the last run two cases that had always passed failed, and passed when probed right after;
  - a vague word such as "chleba" gets a certainty like a named Product, so its free cards are shared instead of all going to the bread;
  - a Slovak message without Slovak letters may get a Czech reply.
- **Deepgram now runs for real on the live site**, on the signup credit. The automated tests still use only fakes, signed or recorded payloads. Card payments and Google sign-in are off on the live site and have been tested only against fakes.
- **Dictation hears the language of the interface.** On a real phone, Czech, Czech mixed with Slovak, Ukrainian and Vietnamese came out about right. Czech names inside an English sentence do not: "makový koláč" came out as "McAfee Collage", although Deepgram gets the words of the menu as keyterms. Type them, or switch to the Czech interface.
- **The camera scanner** works in Chromium with a fake camera that sees the QR code, and on a real Android phone it read a Pickup Code and opened its Reservation. An iPhone was not tried.
- **The demo Products still use credited stock photos** of similar pastries, not photos of this bakery's own goods. Pexels and Wikimedia Commons are credited with author and license at `/zdroje-fotografii`. The owner can now upload the bakery's own, and the nightly reset removes them.
- **No native speaker has read the translations.** AI wrote them and a second AI pass checked them.

## How this was built

One developer built this with Claude Code. The developer made the decisions, and what was decided is in the repo.

1. **Three grilling sessions**, each ending in a spec and tickets under `.scratch/`. In each, Claude interviewed the developer round by round until the design was settled, with the [grill-with-docs](.claude/skills/grill-with-docs/SKILL.md) skill. Each ticket is a vertical slice with acceptance boxes, and its comments say what was built and what the next ticket needs to know.
   - `bakery8`, 26 November 2026: [spec.md](.scratch/bakery8/spec.md) and [26 tickets](.scratch/bakery8/issues). The first transcript was not kept; what it produced is one commit: [c82ea55](https://github.com/GameTV12/bakery/commit/c82ea55d9f11bd8b2e63d9df4e2c9c64fa6271ed).
   - `redesign`, 13 and 14 December 2026: [spec.md](.scratch/redesign/spec.md) and [8 tickets](.scratch/redesign/issues).
   - `hand-in`, ending 19 December 2026: [spec.md](.scratch/hand-in/spec.md) and [13 tickets](.scratch/hand-in/issues), among them this README.
2. **The glossary**: [GLOSSARY.md](GLOSSARY.md). One word for one thing, in the code, the tickets and the conversation.
3. **The decisions**: [ADR 0001, Bake Runs](docs/adr/0001-bake-in-runs.md), [ADR 0002, the trust rule](docs/adr/0002-trust-belongs-to-verified-identities.md) and [ADR 0003, dropping Telegram](docs/adr/0003-drop-the-telegram-channel.md), with the options that lost.
4. **The research notes**, with sources and marks for what is a fact and what an inference:
   - [the audience and messaging apps](docs/research/audience-and-messaging.md)
   - [the bakery market and the location](docs/research/bakery-market-and-location.md)
   - [integrations and services](docs/research/integrations-and-services.md)
   - [LLM and speech free tiers](docs/research/llm-and-speech-free-tiers.md)
   - [free LLM APIs](docs/research/free-llm-apis.md)
   - [payments and sign-in](docs/research/payments-and-sign-in.md)
5. **Test-first work.** The main session reads a ticket, decides the design and writes a brief; a fresh [coder subagent](.claude/agents/coder.md) for each ticket writes the failing tests first and then the code; the main session reviews the result against the standards and the ticket, and the ticket is committed to `main`. The [rules](CLAUDE.md) are short.
6. **The tests**: [docs/testing.md](docs/testing.md). Vitest on a real Postgres, Playwright on a build with fakes, no call to any outside service but Postgres. [CI](.github/workflows/ci.yml) runs them all on every push.
7. **The Golden Set as the AI eval.** The owner approved its 49 cases ([golden-set.md](.scratch/hand-in/golden-set.md)). It ran before the change of the prompt and after each change since, and [docs/ai-eval.md](docs/ai-eval.md) shows every run.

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
- **SMS and other notifications.** Reminders and status changes by SMS or e-mail. Today Staff call when something unusual happens, which costs nothing and suits a small bakery.
