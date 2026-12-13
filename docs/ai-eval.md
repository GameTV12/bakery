# AI eval set

How well do real models find the right Products? `src/eval/cases.ts` has 45 realistic Customer messages against the demo catalog, and `scripts/ai-eval.mts` runs them through the real assistant engine against the models of the Vercel AI Gateway. It calls real models and spends credit, so it is not part of `npm test` or CI.

## What the set covers

| Kind | What it tests |
|---|---|
| odd | a described Product, not a named one ("trojúhelníková buchta s masem a dírou uprostřed") |
| mixed | Czech mixed with another language in one message: English, Slovak, or the way a Ukrainian, Russian or Vietnamese Customer in Prague writes (Czech product names inside their own language, or the reverse) |
| typo | typos and no accents ("makovy kolac prosim", "banh mi hat huong duong") |
| multi | several Products with quantities in one message |
| refinement | several messages ("něco sladkého", then "s mákem"); only the last turn is scored |
| not_baked | something the bakery does not bake; the right answer is "not found" |

Most cases are Czech (20 of 45); the rest are Slovak, Ukrainian, Russian, Vietnamese and English. Each case lists the acceptable Product slugs for every expected request in its last message. Where a name is ambiguous the list is loose on purpose ("rolls" accepts every roll of the demo catalog, a sunflower bread accepts the multigrain bread too), and the "odd" cases are worded as a Customer who does not know the name would say it, not in the menu's words.

## The scoring

`src/eval/score.ts`, unit-tested with canned answers. The cards of the last turn are grouped by `phrase` in order of first appearance; the first card of a group is its best match. For each expected request:

- top-1 hit: some group's first card is an acceptable Product;
- top-4 hit: an acceptable Product is among the first four cards of some group;
- "not baked": a hit (both) exactly when the turn has a `not_found` notice;
- an overloaded turn (the model failed) misses everything.

Top-1 and top-4 are often equal because the engine shows one card when the model is certain of one Product.

Known limit: a request counts as found when the best card of any phrase matches it. The cards are not tied to the request they were found for, so in a multi-request message a card for one request can satisfy another.

The percentages are over all expected requests, so a case that failed counts as a miss. The report has, per model and language and per model overall: top-1 %, top-4 %, average latency per model call (the sum of the latencies over the number of calls, so refinement cases do not inflate it), estimated cost at list prices (`PRICES` in `src/insights/usage.ts`; "—" for a model with no price), the number of rate-limited cases (HTTP 429) and the number of cases that failed for another reason. Read the accuracy together with the rate-limited count: on the free tier a 429 is a lost answer, not a wrong one.

## How to run

```bash
npm run test:db                  # the throwaway Postgres
npm run eval:ai                  # the set on the three models
npm run eval:ai -- --models openai/gpt-4.1-mini,google/gemini-2.5-flash-lite
npm run eval:ai -- --pause-ms 6000   # the pause before every request, default 13000
npm run eval:ai -- --burst       # 10 real-size requests, one every 6 s (add a model ID to pick one)
```

The script needs `AI_GATEWAY_API_KEY` in `.env.local` (or a Vercel team with a card on file for the free credits). It seeds the demo into its own database, `EVAL_DATABASE_URL` (default `bakery_eval_test` on the Docker server), with the clock fixed at 2026-12-01 10:00 Prague time, so it never touches the app's database. The models are `openai/gpt-4.1-mini`, `google/gemini-2.5-flash-lite` and `alibaba/qwen3.7-flash`. Raw rows go to `eval-results/<timestamp>.json` (git-ignored; each row has its `caseId`, and `answers` has per case and model the last turn's `kind`, `reply`, cards with their phrase, and notice kinds) and the tables to the console; paste them into Results below.

The free tier answers 429 "limit of 5 requests per minute reached. Retry after 60s" for a model on one provider behind the Gateway (the first run, with a 2 s pause, hit it on `openai`, `azure`, `vertex` and `google`). So the script pauses 13 s before every request (`--pause-ms`, default 13000): that is under 5 requests a minute, and the run sees no 429s. A run of the whole set takes about 15–20 minutes per model. Models can run in parallel in separate processes, each with `--models x` and its own `EVAL_DATABASE_URL` ending in `_test` (each process seeds its own database), for example:

```bash
EVAL_DATABASE_URL=.../bakery_eval_a_test npm run eval:ai -- --models openai/gpt-4.1-mini
EVAL_DATABASE_URL=.../bakery_eval_b_test npm run eval:ai -- --models google/gemini-2.5-flash-lite
```

The burst test sends the real prompt (the full catalog, about 17,200 input tokens) with no retry, so every 429 shows. It records for each request the outcome, the HTTP status, the latency and the tokens, and the Gateway's credit balance before and after (`gateway.getCredits()`; the script says so when that call fails). When it works both times the script prints the credit used (the rise of the total used and the fall of the balance) next to the estimate from the tokens. A request that was never sent because an earlier one was refused (401 or 403) has the outcome `not_sent`. If the free tier refuses the prompt, send fewer descriptors per language in `catalogMessage` (`src/assistant/prompt.ts`) first.

When the Gateway refuses the key or the team (401 or 403), the script stops and says that the team needs a card or an `AI_GATEWAY_API_KEY`.

## Results

Run on 2026-12-13 on the Gateway's free tier (a card on the Vercel team, no credits bought), 45 cases, the three models in parallel with the 13 s pause. Top-1 and top-4 are the same for every model: the engine showed one card per request.

| Model | Top-1 | Avg latency per call | Est. cost of the run | Rate-limited | Failed |
|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | **96.3 %** | 3.3 s | $0.36 | 0 | 0 |
| `google/gemini-2.5-flash-lite` | 85.2 % | 1.5 s | $0.09 | 0 | 0 |
| `alibaba/qwen3.7-flash` | 88.9 % | 22.3 s | $0.04 | 0 | 4 (timeouts) |

Top-1 per language:

| Model | cs (20) | sk (4) | uk (6) | ru (5) | vi (5) | en (5) |
|---|---|---|---|---|---|---|
| `openai/gpt-4.1-mini` | 100 % | 100 % | 85.7 % | 100 % | 83.3 % | 100 % |
| `google/gemini-2.5-flash-lite` | 87.5 % | 100 % | 85.7 % | 80 % | 83.3 % | 71.4 % |
| `alibaba/qwen3.7-flash` | 95.8 % | 60 % | 71.4 % | 80 % | 100 % | 100 % |

What the misses were:
- `gpt-4.1-mini` missed only two "not baked" cases (borsch in Ukrainian, phở in Vietnamese): it said in its reply that the bakery does not have it, but made no request, so there is no `not_found` notice and the owner's list of unmet requests does not get it.
- `gemini-2.5-flash-lite` missed odd descriptions (šnek, klobásník, bábovka, bánh mì), a mixed Ukrainian message and a refinement.
- `qwen3.7-flash` is a reasoning model: 20–55 s per call, and four calls ran past the app's 30 s timeout. That is too slow for a chat.

The first run found a gap in the prompt: for "máte sushi?" every model answered "we don't have it" without a request, so the "not baked" cases scored almost nothing. The rule for `requests` in `src/assistant/prompt.ts` now says that anything to eat or drink the Customer asks for is a request, also what a bakery does not sell. After that change `gpt-4.1-mini` got 4 of the 6 "not baked" cases; it is still not reliable.

**Burst** (`openai/gpt-4.1-mini`, 10 requests of 17,200 input tokens, one every 6 s): 10 answered, no 429, 1.5–5.3 s each. The Gateway's credit fell by $0.0504 (the estimate from list prices was $0.0709). So one chat message costs about half a cent, and the free $5 a month covers about 1,000 messages. The first run's 429s at 5 requests a minute did not show at 10 a minute here. My guess is that the limit counts per provider and that `gpt-4.1-mini` is served by two (`openai` and `azure`), but the Gateway does not document this. A busy demo may still meet the limit; the chat then answers with its "overloaded" text, and the menu and cart keep working.

**Default model:** `openai/gpt-4.1-mini` stays `DEFAULT_MODEL_ID`. It is the most accurate overall and in every language but Vietnamese (tied with Gemini in Ukrainian), it answers in about 3 s, and it costs the most of the three but well within the free credit. `gemini-2.5-flash-lite` is the fallback if the credit runs short: a quarter of the cost and twice as fast, but weaker on odd descriptions.
