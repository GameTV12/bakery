# 12: AI eval set and model choice

**What to build:** A set of about 40 realistic requests with their expected Products, and a script that runs them against the free Gateway models and reports accuracy per language. A burst test checks the free-tier limits. The winning model becomes the default, and the results are written up for the walkthrough.

**Blocked by:** 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a unit test for the scoring, using canned answers.

- [x] About 40 cases, covering:
  - odd descriptions ("trojúhelníková buchta s masem a dírou uprostřed");
  - Czech mixed with Slovak, Ukrainian, Russian, Vietnamese and English;
  - typos;
  - several Products with quantities in one message;
  - refinements;
  - Products the bakery doesn't bake.
- [x] The script runs the set against `openai/gpt-4.1-mini`, `google/gemini-2.5-flash-lite` and `alibaba/qwen3.7-flash`. It reports top-1 and top-4 accuracy, latency and estimated cost per model and language.
- [x] The scoring (top-1, top-4, per language) is unit-tested with canned answers.
- [x] A burst test sends 10 real-size requests within one minute and records any 429 responses and the credit used.
- [x] The results and the chosen default model go into a short note in the docs.
- [x] The eval is not part of the default test command or CI, because it spends credit.

## Comments

- From ticket 11: the engine is `answerMessage(model, input)` in `src/assistant/engine.ts`; it needs the catalog (`loadAssistantCatalog(db)`), the availability (`loadAvailabilityInput(db, at)`), the Customer's `carts` (a `Cart[]` of `src/lib/cart.ts`, lines and a chosen pickup each; an empty list for none) and a conversation (`emptyConversation()`). The question to the model is `buildAssistantCall` in `src/assistant/prompt.ts` (`ASSISTANT_ANSWER`, the instructions and the flat schema of the answer). To compare models without the container, build one with `createGatewayModel({ model: "google/gemini-2.5-flash-lite" })` from `src/lib/model.ts`. A case with several messages passes the conversation that the last `Turn` returned. The Turn's `cards` are what top-1 and top-4 should score (`cards[i].phrase` says which phrase a card answers, and the first card of a phrase is its best match); a `notices` entry of kind "not_found" means "the bakery does not bake it" ("no_more" is different: there are matches, but the Customer refused all of them). `turn.locale` is the language the model says the Customer wrote in. The demo's search descriptors are in the database after `seedDemo` (`src/db/demo-descriptors.ts`), so the eval sees the catalog the way the site does. The catalog message is about 41,000 characters (a rough estimate: 13,000 tokens, more than the 5,000 of the research note), so run the burst test with the real prompt; if the free tier refuses it, fewer descriptors per language in `catalogMessage` is the first thing to try.
- Built, not run: `scripts/ai-eval.mts` (`npm run eval:ai`) and the burst test (`npm run eval:ai -- --burst`), the 43 cases in `src/eval/cases.ts`, the scoring in `src/eval/score.ts` and the list prices of the three models. Neither has run against a real model: the Gateway refuses until the Vercel team has a card (or there is an `AI_GATEWAY_API_KEY`), and credits are never bought. The three boxes about the run, the burst and the results stay open, and `DEFAULT_MODEL_ID` stays `openai/gpt-4.1-mini`. See `docs/ai-eval.md`.
- Run on 2026-12-13 with an `AI_GATEWAY_API_KEY` on the free tier (no credits bought). `openai/gpt-4.1-mini` won with 96.3 % top-1 at about 3 s per call and stays the default; the burst got no 429 and used $0.05 of credit. The first run found a gap in the prompt ("not baked" requests made no request), now fixed in `src/assistant/prompt.ts`, though `gpt-4.1-mini` still misses 2 of the 6 such cases. Results in `docs/ai-eval.md`.
