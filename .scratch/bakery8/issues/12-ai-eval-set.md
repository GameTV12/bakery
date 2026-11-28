# 12: AI eval set and model choice

**What to build:** A set of about 40 realistic requests with their expected Products, and a script that runs them against the free Gateway models and reports accuracy per language. A burst test checks the free-tier limits. The winning model becomes the default, and the results are written up for the walkthrough.

**Blocked by:** 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a unit test for the scoring, using canned answers.

- [ ] About 40 cases, covering:
  - odd descriptions ("trojúhelníková buchta s masem a dírou uprostřed");
  - Czech mixed with Slovak, Ukrainian, Russian, Vietnamese and English;
  - typos;
  - several Products with quantities in one message;
  - refinements;
  - Products the bakery doesn't bake.
- [ ] The script runs the set against `openai/gpt-4.1-mini`, `google/gemini-2.5-flash-lite` and `alibaba/qwen3.7-flash`. It reports top-1 and top-4 accuracy, latency and estimated cost per model and language.
- [ ] The scoring (top-1, top-4, per language) is unit-tested with canned answers.
- [ ] A burst test sends 10 real-size requests within one minute and records any 429 responses and the credit used.
- [ ] The results and the chosen default model go into a short note in the docs.
- [ ] The eval is not part of the default test command (`npm test`), because it spends credit.
