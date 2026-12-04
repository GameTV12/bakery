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

Known limit: a request counts as found when the best card of any phrase matches it. The cards are not tied to the request they were found for, so in a multi-request message a card for one request can satisfy another.

The percentages are over all expected requests, so a case that failed counts as a miss. The report has, per model and language and per model overall: top-1 %, top-4 %, average latency per model call (the sum of the latencies over the number of calls, so refinement cases do not inflate it), estimated cost at list prices (`PRICES` in `src/insights/usage.ts`; "—" for a model with no price), the number of rate-limited cases (HTTP 429) and the number of cases that failed for another reason. Read the accuracy together with the rate-limited count: on the free tier a 429 is a lost answer, not a wrong one.

## How to run

```bash
npm run test:db                  # the throwaway Postgres
npm run eval:ai                  # the set on the three models
npm run eval:ai -- --models openai/gpt-4.1-mini,google/gemini-2.5-flash-lite
npm run eval:ai -- --pause-ms 4000   # the pause before every request, default 2000
npm run eval:ai -- --burst       # 10 real-size requests, one every 6 s (add a model ID to pick one)
```

The script needs `AI_GATEWAY_API_KEY` in `.env.local` (or a Vercel team with a card on file for the free credits). It seeds the demo into its own database, `EVAL_DATABASE_URL` (default `bakery_eval_test` on the Docker server), with the clock fixed at 2026-12-01 10:00 Prague time, so it never touches the app's database. The models are `openai/gpt-4.1-mini`, `google/gemini-2.5-flash-lite` and `alibaba/qwen3.7-flash`. Raw rows go to `eval-results/<timestamp>.json` (git-ignored) and the tables to the console; paste them into Results below.

The burst test sends the real prompt (the full catalog, about 13,000 tokens) with no retry, so every 429 shows. It records for each request the outcome, the HTTP status, the latency and the tokens, and the Gateway's credit balance before and after (`gateway.getCredits()`; the script says so when that call fails). When it works both times the script prints the credit used (the rise of the total used and the fall of the balance) next to the estimate from the tokens. A request that was never sent because an earlier one was refused (401 or 403) has the outcome `not_sent`. If the free tier refuses the prompt, send fewer descriptors per language in `catalogMessage` (`src/assistant/prompt.ts`) first.

When the Gateway refuses the key or the team (401 or 403), the script stops and says that the team needs a card or an `AI_GATEWAY_API_KEY`.

## Results

Not run yet. The Gateway refuses until the Vercel team has a card on file, and the zero-cost rule is never to buy credits. Until the run happens `DEFAULT_MODEL_ID` stays `openai/gpt-4.1-mini` (`src/lib/model.ts`). When it has run, put here the tables, the burst's 429s and credit used, and the chosen default.
