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

- [x] The `matches` rules in `src/assistant/prompt.ts`:
  - give the best match and then the nearest alternatives, enough to fill the cards (4 for one or two requests, 10 for three or more);
  - a vague word gets a low certainty on every match, so that the free places go to it.
- [x] Exceptions stay explicit:
  - a quantity change, a removal, or a pick of one shown card gives exactly that Product;
  - something the bakery doesn't bake gives no match;
  - refused and unavailable Products stay out, as now.
- [x] "No" with a new wish for the same request is a "refine". Its `refused` lists only the shown Products that don't fit the wish. "Nic z toho" and the like stay a "reject".
- [x] The card limits in `pickCards` don't change, and there is no server-side top-up.
- [x] Main session, after the coder: run the Golden Set on both models and add the run to `docs/ai-eval.md`, with a short comparison to the baseline. If a kind of case gets worse, look at its failures and adjust the prompt once, then run again.
- [x] If the other model clearly beats `openai/gpt-4.1-mini`, the comparison says so. Switching `AI_MODEL` in Vercel is the owner's choice.

Found by the baseline run (`docs/ai-eval.md`):

- [x] The reply is in the Customer's language. `language` comes first in the answer. It is the language of the Customer's last message alone, because the catalog and the state are not the Customer's words, and the reply is written in it.
- [x] Every food or drink the Customer asks for or asks about gets a request, also what a bakery doesn't sell. Without the request the app can't show "we don't bake it" (G39, G40, G42).
- [x] A Product in `not_available` that the Customer names is still a match, so that the app can say when it can be had (G48).
- [x] The state gives the Czech name next to each id in `cart` and `last_cards`, so that "housky už nechci" finds the Houska in the Cart (G36).
- [x] The Golden Set's language check also reads the reply text:
  - Cyrillic for uk and ru;
  - a Vietnamese letter for vi;
  - fewer than three Czech or Slovak letters for en.
- [x] `npm run eval:ai -- --rescore <file>` scores the saved answers of a run again with no model call. The baseline is re-scored with the stricter check.

## Comments

- The prompt: `src/assistant/prompt.ts`, especially the `requests`, `refused` and `matches` sections. Cards: `src/assistant/cards.ts`. Post-processing: `src/assistant/interpret.ts` (`search` with `"new" | "refine" | "reject"`).
- G32 checks "no" with a wish ("no, a whole cake for 8 people" keeps Čokoládový dort). G33 checks that "nic z toho" still refuses everything. G01–G28 and G34 check the fill rule.
- Done on 2026-12-19. The runs are in `docs/ai-eval.md`. `gpt-4.1-mini` went from 22 of 49 (the baseline, re-scored) to 39 after this ticket, and 45 after the one prompt adjustment. The adjustment gave one new failure, G19: meat alternatives for "bez masa". A sentence against it followed, beyond the one adjustment, and it didn't help: 44 in run 4. Gemini stays far behind, so `gpt-4.1-mini` stays the default.
- Still failing, and probed with the raw answers: the model gives no Product for a removal from the Cart (G36), and no new products after "nic z toho", asking its own question instead (G33, G37). Both need a change in the code, not in the prompt: a `product_id` on the request for removals, or showing the model's question earlier. They are follow-ups, not part of this ticket.
