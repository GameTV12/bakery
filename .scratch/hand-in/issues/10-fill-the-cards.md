# 10: The prompt fills the cards, and "no" with a wish

**What to build:** The assistant always shows the nearest alternatives up to the card limit, so "chleba" shows four breads. "No" with a new wish refuses only the cards that don't fit it. The Golden Set runs again after the change.

**Blocked by:** 09 The Golden Set as the AI eval, and a baseline run

**Status:** ready-for-agent

**Tests first:**
- Unit tests for any code that changes. For example, if a pick of one shown card is enforced in code, test that it gives one card.
- Prompt tests in the style of the existing ones, if any:
  - the prompt no longer says "Only one when the customer used the product's name";
  - it states the fill rule, its exceptions, and the "no" with a wish rule.
- The real check is the Golden Set run after the change.

- [ ] The `matches` rules in `src/assistant/prompt.ts`:
  - give the best match and then the nearest alternatives, enough to fill the cards (4 for one or two requests, 10 for three or more);
  - a vague word gets a low certainty on every match, so that the free places go to it.
- [ ] Exceptions stay explicit:
  - a quantity change, a removal, or a pick of one shown card gives exactly that Product;
  - something the bakery doesn't bake gives no match;
  - refused and unavailable Products stay out, as now.
- [ ] "No" with a new wish for the same request is a "refine". Its `refused` lists only the shown Products that don't fit the wish. "Nic z toho" and the like stay a "reject".
- [ ] The card limits in `pickCards` don't change, and there is no server-side top-up.
- [ ] Main session, after the coder: run the Golden Set on both models and add the run to `docs/ai-eval.md`, with a short comparison to the baseline. If a kind of case gets worse, look at its failures and adjust the prompt once, then run again.
- [ ] If the other model clearly beats `openai/gpt-4.1-mini`, the comparison says so. Switching `AI_MODEL` in Vercel is the owner's choice.

## Comments

- The prompt: `src/assistant/prompt.ts`, especially the `requests`, `refused` and `matches` sections. Cards: `src/assistant/cards.ts`. Post-processing: `src/assistant/interpret.ts` (`search` with `"new" | "refine" | "reject"`).
- G32 checks "no" with a wish ("no, a whole cake for 8 people" keeps Čokoládový dort). G33 checks that "nic z toho" still refuses everything. G01–G28 and G34 check the fill rule.
