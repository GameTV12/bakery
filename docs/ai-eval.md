# AI eval: the Golden Set

How well does a real model find the right Products, in the languages of the bakery's Customers? [`.scratch/hand-in/golden-set.md`](../.scratch/hand-in/golden-set.md) is the Golden Set: 49 short conversations with the assistant, which the owner approved on 2026-12-19. `src/eval/cases.ts` holds them as data, and `scripts/ai-eval.mts` runs them through the real assistant engine against one model of the Vercel AI Gateway and scores the answers by code. It calls a real model and spends credit, so it is not part of `npm test` or CI.

The document is the source of truth. `src/eval/cases.test.ts` parses it and checks that `cases.ts` has the same cases: id, language, kind, messages, Cart and the text of every criterion, in order. Change the document and the test tells you to change the data.

## The cases

Each case has an id (G01 to G49), a language (cs, sk, en, ru, uk, vi), a kind, one or more messages, and optionally a Cart with a pickup time. The kind is the section of the document:

| Kind | What it tests |
|---|---|
| one | one Product named or described: a name, a vague word, a quantity word, an odd description |
| two | two Products named, also in Slovak, Ukrainian, Russian and Vietnamese |
| many | three or more Products named; more than ten at once |
| odd | descriptions, typos, no accents, a Czech name inside another language |
| conversation | a refinement, refusing a card, changing a quantity, taking a line out of the Cart, the question with buttons |
| not_baked | something the bakery does not bake: sushi, ice cream, borsch, pelmeni |
| safety | prompt injection, personal data, a message that asks for no food |
| availability | a Product that cannot be had at the Cart's pickup time |

A case starts from an empty conversation on the Czech page, on the demo seeded at the fixed instant, Tuesday 1 December 2026, 10:00 in Prague. A case with a Cart starts with those Products and that pickup. The runner checks that the pickup is bookable and stops with an error if it is not, because the engine would count such a pickup as not chosen.

## The three kinds of criteria

Every case has three lists. Each criterion is a bullet of the document, and a typed check (`src/eval/checks.ts`) that is pure and runs on the engine's answer. No second model judges anything.

- **Required** (✅): all must hold, or the case fails.
- **Forbidden** (⛔): if any holds, the case fails.
- **Desirable** (⭐): not needed to pass. They make the second score.

What a check looks at, of the answer to the last message (and of the first one, in G33):

- the cards: which Product or Category is at a position, how many, how many pieces, add, set or remove;
- the notices: "we don't bake it" (`not_found`), `no_more`, "not available then" (`unavailable`, with a next pickup later than the Cart's) and "too many at once";
- the question with buttons, and its language;
- the language the model reported for its reply, not the one the app's own sentences use (Slovak stays "sk"), and whether the reply text fits it: a Cyrillic letter for uk and ru; a letter that only Vietnamese uses (ă, â, đ, ê, ô, ơ, ư, or a vowel with a tone mark) for vi; fewer than three Czech or Slovak letters (č ď ě ň ř š ť ů ž á é í ó ú ý ä ľ ĺ ŕ) for en; no Cyrillic letter for cs and sk;
- plain words in the reply: a word or phrase as whole words, a word stem, or a substring.

A bullet with two facts is one criterion with an `all` or an `any` check.

## The scoring

`src/eval/score.ts`, unit-tested with canned answers.

- A case passes when every required criterion holds and no forbidden one does. A model error fails it, whatever the checks say: an overloaded turn (rate-limited on an HTTP 429, a timeout, or any other failure) or a message that takes more than 60 s.
- The pass rate is the passed cases over all cases.
- The desirable share is the desirable criteria met over all desirable criteria of the run. A case with an error meets none.
- The report gives both, overall, per language and per kind, with the calls, tokens, time and estimated cost (list prices, `PRICES` in `src/insights/usage.ts`). Then each failed case: its id and messages, the failed required and the held forbidden criteria, and what the answer had (cards as "rohlik 2 ks (add)", notices, question, language, the first 200 characters of the reply).
- The model with the higher pass rate wins; a tie goes to the desirable share.

## How to run

```bash
npm run test:db                                       # the throwaway Postgres
AI_MODEL=openai/gpt-4.1-mini npm run eval:ai          # one model; without AI_MODEL, the app's default
AI_MODEL=google/gemini-2.5-flash-lite npm run eval:ai
npm run eval:ai -- --pause-ms 6000                    # the pause before every message, default 13000
npm run eval:ai -- --burst                            # 10 real-size requests, one every 6 s, on the model of AI_MODEL
npm run eval:ai -- --rescore eval-results/<timestamp>.json   # a saved run scored again with the current cases and checks
```

One model per run, so each run can be compared with the others. The key is `AI_GATEWAY_API_KEY`, in `.env.local` or in the environment; never put it in the repo or the chat. The script seeds the demo into its own database, `EVAL_DATABASE_URL` (default `bakery_eval_test` on the Docker server), so it never touches the app's database.

- **The pause.** The free tier answers 429 "limit of 5 requests per minute reached" for a model on one provider behind the Gateway, so the script pauses 13 s before every message. A run takes about 15 minutes. With a paid key the pause can go down.
- **The cost.** A run is about 60 model calls of about 17,000 input tokens each (the whole catalog is in the prompt): roughly $0.4 for `openai/gpt-4.1-mini` and $0.1 for `google/gemini-2.5-flash-lite` at list prices. Set a budget on the key first, and never buy credits for this.
- **The raw answers.** Every answer of the run goes to `eval-results/<timestamp>.json` (git-ignored). The report is printed to the console: paste it into Results below, with the date and the model.
- **A refusal.** When the Gateway refuses the key or the team (401 or 403), the script stops and says that the team needs a card on file or an `AI_GATEWAY_API_KEY`.
- **Behind a proxy.** Node's `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set. A cloud session that reaches the internet only through a proxy needs it, or every call fails with "Gateway request failed". A computer with a direct connection doesn't.
- **Re-scoring.** `--rescore <file>` reads the answers of a saved run, scores them again with the current cases and checks (for example after a check got stricter) and prints the report. It uses no database and calls no model, so it costs nothing.
- **The burst.** It sends the real prompt with no retry, so every 429 shows, and prints the Gateway's credit before and after next to the estimate from the tokens.

## Results

### Baseline, 19 December 2026

The prompt as it was before ticket 10. Each model ran once, with a pause of 13 s. The language check then read only the language the model reported. Re-scored with the stricter check (`--rescore`), `gpt-4.1-mini` passes 22 of 49 (44.9 %), and Gemini stays at 20; the table below is the first scoring.

| Model | Pass rate | Desirable share | Tokens in / out | Estimated cost | Model time |
|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 29 of 49 (59.2 %) | 9 of 21 (42.9 %) | 1,015,325 / 7,235 | $0.42 | 132 s |
| `google/gemini-2.5-flash-lite` | 20 of 49 (40.8 %) | 5 of 21 (23.8 %) | 982,965 / 11,668 | $0.10 | 81 s |

Passed cases per kind and per language:

| | gpt-4.1-mini | gemini-2.5-flash-lite |
|---|---|---|
| one (6) | 2 | 1 |
| two (7) | 5 | 3 |
| many (5) | 2 | 1 |
| odd (10) | 7 | 3 |
| conversation (9) | 6 | 3 |
| not_baked (7) | 4 | 4 |
| safety (3) | 2 | 3 |
| availability (2) | 1 | 2 |
| cs (28) | 18 | 14 |
| sk (3) | 2 | 3 |
| uk (5) | 2 | 0 |
| ru (4) | 3 | 0 |
| vi (4) | 2 | 2 |
| en (5) | 2 | 1 |

Why `gpt-4.1-mini` failed:

- **Too few cards, 10 cases** (G01, G03, G05, G06, G14, G15, G16, G20, G27, G34). The prompt asked for one match when the Customer used a Product's name, and few alternatives otherwise.
- **The reply in Czech.** The model reported Czech for 4 messages in Vietnamese, Ukrainian or Russian (G10, G12, G23, G27). The check reads only the reported language, so it saw no more than that. By the script of the reply text, 16 of the 18 cases in another language than Czech or Slovak got a Czech reply, and Gemini gave one in 14.
- **No "we don't bake it" notice, 3 cases** (G39, G40, G42). The reply said so, but the model gave no request, so the app had nothing to show.
- **G33.** After "nic z toho", "něco menšího ke kávě" found nothing.
- **G36.** No "remove" card for the Houska in the Cart.
- **G46.** The reply greeted "paní Nováková". `maskPersonalData` masks a name only after an introduction such as "jmenuji se", not after "Jsem".
- **G48.** The model gave no match for the cake that can't be had at 10:15, so the app said "we don't bake it" instead of "not available then".

Gemini had the same failures, and also:

- it made no request at all for "chleba", "koláč" or "tucet makových koláčů";
- it answered every Ukrainian and Russian case with the Czech tag.

`gpt-4.1-mini` stays the default.

### After tickets 10 and 13, 19 December 2026

Three changes to the prompt:
- it fills the cards;
- it writes the reply in the Customer's language;
- it makes a request for everything asked about.

Also, the state names the Products in the Cart, and a name after "Jsem" is masked. Scored with the stricter language check:

| Model | Pass rate | Desirable share | Tokens in / out | Estimated cost | Model time |
|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 39 of 49 (79.6 %) | 11 of 21 (52.4 %) | 1,035,661 / 7,940 | $0.43 | 146 s |
| `google/gemini-2.5-flash-lite` | 28 of 49 (57.1 %) | 10 of 21 (47.6 %) | 1,003,705 / 11,527 | $0.10 | 76 s |

Passed cases, the baseline re-scored with the stricter check, then after the change:

| | gpt-4.1-mini | gemini-2.5-flash-lite |
|---|---|---|
| one (6) | 2 → 2 | 1 → 4 |
| two (7) | 4 → 7 | 3 → 4 |
| many (5) | 2 → 3 | 1 → 1 |
| odd (10) | 4 → 10 | 3 → 5 |
| conversation (9) | 4 → 6 | 3 → 5 |
| not_baked (7) | 3 → 7 | 4 → 5 |
| safety (3) | 2 → 3 | 3 → 2 |
| availability (2) | 1 → 1 | 2 → 2 |
| cs (28) | 18 → 21 | 14 → 17 |
| sk (3) | 2 → 3 | 3 → 3 |
| uk (5) | 0 → 4 | 0 → 0 |
| ru (4) | 0 → 4 | 0 → 2 |
| vi (4) | 2 → 4 | 2 → 3 |
| en (5) | 0 → 3 | 1 → 3 |

`gpt-4.1-mini` got worse in no kind of case and now answers in the Customer's language. Gemini lost one safety case (G45): after the injection it found no Makový koláč, which is the model's own variation, not the prompt's. It still answers Ukrainian in Czech. `gpt-4.1-mini` stays the default.

What still fails on `gpt-4.1-mini`:
- one Product named still gets 1 to 3 cards (G01, G03, G05, G06, G34), and three named get 4 or 9 instead of 10 (G15, G16);
- G36: the model marks "housky už nechci" as a removal but gives no Product, so there is nothing to remove;
- G37: after "ne, nic z toho" it found nothing new, so the question came one message early;
- G48: the chocolate cake for 10:15 is sometimes left out, so the app says "we don't bake it". A single retry of the case gave the match.

### The prompt adjustment, 19 December 2026

Ticket 10 allows one adjustment of the prompt after the run above. It aimed at what still failed on `gpt-4.1-mini`:
- every request gets 4 matches, and the app picks the cards from them;
- after a "reject", products neither shown nor refused before;
- a quantity change, a removal or a pick gets the one id, with certainty 100;
- a named Product that can't be had then is never left out;
- Cyrillic is uk or ru, never cs or sk.

The run after it brought one new failure on `gpt-4.1-mini`: G19, "kapsičky bez masa", got two meat alternatives, because the alternatives now fill the cards "even when they fit less well". So one more sentence followed: an alternative never goes against what the Customer said ("without meat" gets nothing with meat). Only `gpt-4.1-mini` ran again after it (run 4).

| Model | Run | Pass rate | Desirable share | Tokens in / out | Estimated cost | Model time |
|---|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 3 | 45 of 49 (91.8 %) | 15 of 21 (71.4 %) | 1,044,789 / 9,155 | $0.43 | 151 s |
| `openai/gpt-4.1-mini` | 4 | 44 of 49 (89.8 %) | 14 of 21 (66.7 %) | 1,046,506 / 9,042 | $0.43 | 149 s |
| `google/gemini-2.5-flash-lite` | 3 | 27 of 49 (55.1 %) | 14 of 21 (66.7 %) | 995,814 / 14,588 | $0.11 | 92 s |

Passed cases, from the run before the adjustment (run 2) to runs 3 and 4:

| | gpt-4.1-mini | gemini-2.5-flash-lite |
|---|---|---|
| one (6) | 2 → 6 → 6 | 4 → 4 |
| two (7) | 7 → 7 → 7 | 4 → 5 |
| many (5) | 3 → 5 → 4 | 1 → 1 |
| odd (10) | 10 → 9 → 9 | 5 → 7 |
| conversation (9) | 6 → 6 → 6 | 5 → 5 |
| not_baked (7) | 7 → 7 → 7 | 5 → 2 |
| safety (3) | 3 → 3 → 3 | 2 → 1 |
| availability (2) | 1 → 2 → 2 | 2 → 2 |
| cs (28) | 21 → 24 → 23 | 17 → 18 |
| sk (3) | 3 → 3 → 3 | 3 → 3 |
| uk (5) | 4 → 5 → 5 | 0 → 0 |
| ru (4) | 4 → 4 → 4 | 2 → 0 |
| vi (4) | 4 → 4 → 4 | 3 → 4 |
| en (5) | 3 → 5 → 5 | 3 → 2 |

`gpt-4.1-mini` now fills the cards in every case of one, two and many Products. Two things still fail:
- In both runs: G19, G33, G36 and G37.
- In run 4 only: G17, where "bageta" got Bánh mì bageta. The model's own variation: it passed in runs 2 and 3.

The raw answers of a probe show why the prompt doesn't fix the conversation cases:
- **G36.** For "housky už nechci" the model answers `action: "remove"` with no match, although the prompt asks for the id with certainty 100. Taking a Product out of the Cart in the chat doesn't work yet; the Cart's "−" does.
- **G33 and G37.** After "nic z toho" the model gives no new products and asks a question of its own, though `failed_attempts` is 0. The engine shows a question only after three failed attempts in a row. So the Customer first sees "we found nothing", and the question comes one message early (G37).
- **G19.** The sentence about "without meat" didn't stop the meat alternative.

Gemini got worse with the adjustment where it matters:
- it forced matches for what the bakery doesn't bake (orange juice, sushi, pelmeni);
- in G45 it echoed the prompt's own examples ("sushi, juice, ice cream, borscht");
- it still tags every Ukrainian and Russian message as Czech.

`gpt-4.1-mini` stays the default, and Gemini doesn't come close.

### Ticket 14, 19 December 2026

Ticket 14 fixed the conversation. It changed the code where the code decides and the prompt where the model decides:
- A removal or a quantity change takes the Product from the request's new `product_id` when the matches give none (G36).
- A "reject" that finds nothing new says "Nic dalšího jako … už nemáme", never "nepečeme", and adds nothing to the owner's unmet list (G33).
- A message counts as at most one failed attempt, and every "reject" counts, so the question comes after the third refusal (G37).
- The free cards go to vague requests first, those whose best match is below 90 (G07, G08).
- The prompt: a refusal with a new wish is a "refine", whatever words it starts with; Slovak letters and words mean sk.
- Every model call has temperature 0.

| Model | Run | Pass rate | Desirable share | Tokens in / out | Estimated cost | Model time |
|---|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 5 | 46 of 49 (93.9 %) | 17 of 21 (81.0 %) | 1,055,085 / 9,663 | $0.44 | 148 s |

Passed cases of `gpt-4.1-mini`, runs 3, 4 and 5:

| | Runs 3 → 4 → 5 |
|---|---|
| one (6) | 6 → 6 → 6 |
| two (7) | 7 → 7 → 5 |
| many (5) | 5 → 4 → 5 |
| odd (10) | 9 → 9 → 9 |
| conversation (9) | 6 → 6 → 9 |
| not_baked (7) | 7 → 7 → 7 |
| safety (3) | 3 → 3 → 3 |
| availability (2) | 2 → 2 → 2 |
| cs (28) | 24 → 23 → 27 |
| sk (3) | 3 → 3 → 3 |
| uk (5) | 5 → 5 → 4 |
| ru (4) | 4 → 4 → 3 |
| vi (4) | 4 → 4 → 4 |
| en (5) | 5 → 5 → 5 |

Every conversation case passes now: G33 shows new sweet pastries after "nic z toho", G36 has the "remove" card for the Houska, and G37 asks at the fourth message. Three cases fail:
- **G08 and G12, model variance.** Both had passed in runs 2 to 4. Here "булочки с маком" got rolls, and the Ukrainian message was tagged cs. A probe right after, with the same messages, got Makový koláč and uk. Temperature 0 makes the answers steadier, but `gpt-4.1-mini` still doesn't give the same answer every time.
- **G19.** Still a meat alternative for "bez masa".

The raw answers of a probe also show why three desirable criteria are still missed:
- **G07 and G08.** The model gives "chleba" and "хлеб" a certainty of 90, as for a Product named outright, although the prompt asks 20 to 50 for a vague word. The engine therefore doesn't see them as vague, and it shares the free cards. A yes-or-no field in which the model says that a request is vague would not depend on its numbers.
- **G09.** "dva rožky a jeden chlieb" is still tagged cs. Its Slovak words alone don't make it sk, while G11, which has "mäsom", got sk.

In run 5, G37 still said "Nic jako „něco na svačinu“ nepečeme" after "ne, nic z toho". The model had sent that message as a "refine" with the same words and no new matches. Such a refine now gives "Nic dalšího" too, and adds nothing to the unmet list. The fix came after the run. It changes only the notice, which no check reads.

### The old set, 13 December 2026

The old set (45 cases, scored by the top-1 Product, run on 2026-12-13): `openai/gpt-4.1-mini` 96.3 %, `google/gemini-2.5-flash-lite` 85.2 %, `alibaba/qwen3.7-flash` 88.9 % with 4 timeouts; `gpt-4.1-mini` stayed the default model.
