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
- the language the model reported for its reply, not the one the app's own sentences use (Slovak stays "sk");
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
```

One model per run, so each run can be compared with the others. The key is `AI_GATEWAY_API_KEY`, in `.env.local` or in the environment; never put it in the repo or the chat. The script seeds the demo into its own database, `EVAL_DATABASE_URL` (default `bakery_eval_test` on the Docker server), so it never touches the app's database.

- **The pause.** The free tier answers 429 "limit of 5 requests per minute reached" for a model on one provider behind the Gateway, so the script pauses 13 s before every message. A run takes about 15 minutes. With a paid key the pause can go down.
- **The cost.** A run is about 60 model calls of about 17,000 input tokens each (the whole catalog is in the prompt): roughly $0.4 for `openai/gpt-4.1-mini` and $0.1 for `google/gemini-2.5-flash-lite` at list prices. Set a budget on the key first, and never buy credits for this.
- **The raw answers.** Every answer of the run goes to `eval-results/<timestamp>.json` (git-ignored). The report is printed to the console: paste it into Results below, with the date and the model.
- **A refusal.** When the Gateway refuses the key or the team (401 or 403), the script stops and says that the team needs a card on file or an `AI_GATEWAY_API_KEY`.
- **The burst.** It sends the real prompt with no retry, so every 429 shows, and prints the Gateway's credit before and after next to the estimate from the tokens.

## Results

Not run yet.

The old set (45 cases, scored by the top-1 Product, run on 2026-12-13): `openai/gpt-4.1-mini` 96.3 %, `google/gemini-2.5-flash-lite` 85.2 %, `alibaba/qwen3.7-flash` 88.9 % with 4 timeouts; `gpt-4.1-mini` stayed the default model.
