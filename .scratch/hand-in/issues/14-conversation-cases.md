# 14: Fix the conversation cases of the Golden Set

**What to build:** The last two Golden Set runs on `openai/gpt-4.1-mini` passed 45 and 44 of 49. What still fails is the conversation: taking a Product out of the Cart (G36) and refusing everything shown (G33, G37). Two desirable criteria are also missed: the free cards of a vague request (G07, G08) and a Slovak reply (G09, G11). The raw answers of runs 3 and 4 show where each one goes wrong.

The engine also has two faults of its own:
- After a "reject" with no new matches, the notice says "Nic jako „dort“ nepečeme", right after four cakes. "dort" then also lands in the owner's "Co hledali, ale nepečeme".
- One message that refuses the cards and finds nothing new counts as two failed attempts, so the question comes one message early.

Fix in code what the code decides, and in the prompt what the model decides. Then run the Golden Set once.

**Blocked by:** none

**Status:** done

## Tests first

### 1. A change or a removal by id (G36)

In `src/assistant/prompt.ts` and `src/assistant/interpret.ts`.

- [x] Each request of the answer schema gets `product_id`, a number or null. Like the other fields it is required and nullable.
- [x] The prompt describes it: for a "quantity" or a "remove", the id of that product from cart or last_cards; null otherwise.
- [x] `removeEntry` uses the entry's `product_id` when the matches give no cart line. The id must be a known Product in a cart. The open request's shown Products come only after it.
  - Example: "housky už nechci", with `product_id` the Houska, no matches and Houska 3 ks in the cart, gives one card: Houska, 3 ks, "remove".
- [x] `changeQuantity` uses the entry's `product_id`, when it is known, if there is no match.
- [x] The matches still come first, so G35 ("ten první dej 5") works as before.
- [x] An unknown `product_id` is ignored, and so is one on a "new", "refine" or "reject".

### 2. Refusing everything shown (G33, G37)

In `src/assistant/interpret.ts` and `src/assistant/engine.ts`.

- [x] A "reject" that gets no new matches gives the notice `no_more` ("Nic dalšího jako „dort“ už nemáme"), never `not_found`. It adds nothing to the owner's unmet list.
  - A "refine" with no matches still gives `not_found`, because its new wish may be something the bakery doesn't bake.
- [x] A message counts as at most one failed attempt. Refusing all that was shown and finding nothing new, in the same message, are one.
- [x] A "reject" is a failed attempt also when nothing was shown for its request since the last refusal: "ani tohle ne" after a turn without cards.
- [x] With a scripted model, "něco na svačinu" → "ne, nic z toho" → "ani tohle ne" → "pořád nic" asks the question at the fourth message. This holds whether the model gives new cards on the way or not.
- [x] The test "says that nothing more is left when everything that matches was refused, and counts it as a miss" now expects one failed attempt.

### 3. The free cards of a vague request (G07, G08)

In `src/assistant/cards.ts`.

- [x] A request whose best match has a certainty below 90 is vague. The prompt gives a Product named outright 90 to 100.
- [x] The free cards go first to the vague requests and are shared among them by today's rule: the lowest total certainty takes the next.
- [x] A request named outright takes alternatives only when no vague request has candidates left. Such requests share them by the same rule.
- [x] `[[c(1, 100), c(2, 70)], [c(3, 60), c(4, 55), c(5, 50)]]` gives cards 1, 3, 4, 5.
- [x] Two vague requests share the free cards as today, and so do two requests named outright.
- [x] The tests that pinned the old order change with it. These are "gives a certain Product an alternative only after the vague one has caught up" and the one with 10 cards.
- [x] The rule's comment changes with them.

### 4. The prompt (G09, G11, G33)

In `src/assistant/prompt.ts`, with each sentence pinned in `prompt.test.ts`.

- [x] **Action rule.** A refusal together with a new wish is a "refine", whatever words it starts with. "reject" is only for when they say nothing about what they want instead.
  - "nic z toho" is no longer among the examples of "reject". In G33 the model followed those words and ignored the wish.
- [x] **Language rule.** The Slovak letters ä, ô, ľ, ĺ and ŕ, and Slovak words such as chlieb, rožok and mäso, make the language sk. Then the reply is in Slovak too.
- [x] **`product_id`.** The prompt describes the new field, as in item 1.

### 5. Temperature 0

In `src/lib/model.ts`.

- [x] Every call passes `temperature: 0`. Then the same message gets the same answer more often, and the runs can be compared.

### 6. One Golden Set run

The main session does this, not the coder.

- [x] One run of `openai/gpt-4.1-mini`, about $0.43 at list prices.
- [x] Its results go into `docs/ai-eval.md`, and the known gaps into both READMEs.
- [x] G36 and G37 pass.
- [x] No answer of G33 or G37 says "nepečeme" after a refusal.
- [x] Nothing that passed in both runs 3 and 4 fails, unless the raw answers show model variance.

## Comments

- Decided with the owner on 2026-12-19, after the analysis of runs 3 and 4.
- G19 ("kapsičky bez masa") stays a known gap. It would need a meat flag on Products, or a field for what the Customer doesn't want.
- Newer models on the Gateway may be compared later, in a run of their own.
- Done on 2026-12-19. Run 5 passed 46 of 49, up from 45 and 44, and every conversation case passed. The details are in `docs/ai-eval.md` under "Ticket 14".
  - G08 and G12 failed by the model's variance. A probe with the same messages passed them right after.
  - G19 is the known gap.
- After run 5, "ne, nic z toho" still said "nepečeme" in G37: the model had sent it as a "refine" with the same phrase and no matches. Such a refine now gives `no_more` too, and nothing goes to the unmet list. A refine with a new phrase still gives `not_found`.
- **Follow-up, not done.** The free cards still don't go to the bread (G07, G08), because the model gives "chleba" a certainty of 90, as for a Product named outright. A yes-or-no field in which the model says that a request is vague would not depend on those numbers.
