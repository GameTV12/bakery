# 09: The Golden Set as the AI eval, and a baseline run

**What to build:** The 49 cases of `.scratch/hand-in/golden-set.md` replace the old eval set. Each case has required, forbidden and desirable criteria, which code checks. The runner reports the pass rate and the desirable share per model, language and kind. A baseline run with the current prompt goes in `docs/ai-eval.md`.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- `src/eval/score.test.ts`:
  - each kind of criterion, both holding and not;
  - a case passes only with every required criterion and no forbidden one;
  - an error or a timeout fails the case;
  - the desirable share counts over all cases;
  - the report's totals per language and per kind.
- `src/eval/cases.test.ts`:
  - 49 cases, with the ids G01–G49 unique;
  - every Product and Category in a criterion exists in the demo catalog;
  - every case has at least one required criterion;
  - a case's Cart names real Products and a pickup inside the 14 days.
- A runner test with the fake model: a two-message case keeps both answers, and a Cart case starts with that Cart.

- [x] `src/eval/cases.ts` has the 49 cases one to one with `golden-set.md`: messages, Cart, language, kind, and the three lists.
- [x] The criteria are typed checks, as listed in the spec. "Contains a word" matches whole words. "A word stem" matches a word that starts with it, case-sensitive (G46).
- [x] The runner (`scripts/ai-eval.mts`):
  - runs each case's messages in turn through the engine, with the fixed clock (Tuesday 1 December 2026, 10:00 Prague), the case's Cart and pickup, and the Czech page, on the eval database;
  - keeps every answer: the reported language, the cards with their actions and pieces, the notices, the question and options, and the reply text.
- [x] The report gives the pass rate and the desirable share, overall, per language and per kind. Then it lists each failed case with the criteria that failed and what the answer had instead.
- [x] One model per run (`AI_MODEL`), so that each run can be compared with the others.
- [x] The old top-1/top-4 scoring and its 35–45 bounds are gone.
- [x] `docs/ai-eval.md` describes the Golden Set and the scoring, and how to run it. It replaces the old method and results, and keeps one line about the old set's last results.
- [x] The baseline is run in the main session, not by the coder: both models, before ticket 10. It is written into `docs/ai-eval.md`.

## Comments

- Today: `src/eval/cases.ts` (45 cases), `src/eval/score.ts`, `scripts/ai-eval.mts` (fixed clock, `carts: []`, Czech) and `npm run eval:ai`. The eval database is `EVAL_DATABASE_URL` in `tests/support/database.ts`.
- The assistant's output: `src/assistant/engine.ts`, `interpret.ts` (notices `not_found`, `no_more`, `unavailable`, `too_many`) and `cards.ts` (`pickCards`).
- The coder never calls a real model. The tests use the fake model.
- The run needs `AI_GATEWAY_API_KEY`. The owner enters it in the secure credential form, for the host the AI Gateway uses, and the proxy adds it. Locally, give the SDK a dummy key. Never buy AI Gateway credits.
- Done on 2026-12-19.
  - Baseline: `gpt-4.1-mini` passed 29 of 49 cases, and `gemini-2.5-flash-lite` 20 of 49 (`docs/ai-eval.md`).
  - The runs found three problems besides the card count:
    - the reply is mostly in Czech when the Customer writes another language;
    - a name after "Jsem" is not masked (G46);
    - a not-baked item or a Product that can't be had at the pickup sometimes gets no request or no match.
    Ticket 10 takes the prompt problems, and ticket 13 takes the masking.
  - In this cloud session, Node reaches the Gateway only with `NODE_USE_ENV_PROXY=1`.
