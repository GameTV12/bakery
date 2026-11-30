/** The card-count rule: which Products of a message get a card. Pure. */

import { PRODUCTS_PER_MESSAGE_MAX } from "./fields";

/** A Product that may be what the Customer means, and how certain the model is (0 to 100). */
export type Candidate = { productId: number; certainty: number };
/** `index` is the place of the named Product in the list that was passed in. */
export type PickedCard = { index: number; productId: number };

/** One or two Products named: up to this many cards. */
const CARDS_FEW_NAMED = 4;
/** Three or more named: up to this many cards. */
const CARDS_MANY_NAMED = PRODUCTS_PER_MESSAGE_MAX;

/**
 * Decides the cards of one message. `named` has one list of candidates for each Product the Customer named,
 * in the order named (an entry may be empty: the bakery has nothing like it, but it still counts as named).
 *
 * The limit is 4 cards for 1-2 named Products and 10 for 3 or more. Only the first 10 named get cards. First
 * every named Product gets its best candidate, in the order named; then each free slot goes to the named
 * Product that is least certain so far (the lowest total certainty of the candidates taken), which takes its
 * next candidate. The best candidate always gets its card, also when another named Product has that Product
 * on a card already ("2 rohlíky pro mě a 3 pro babičku" are two cards, each with its own quantity). An
 * alternative that is on a card already counts for the certainty of the Product it was taken for, but adds
 * no card.
 */
export function pickCards(named: Candidate[][]): PickedCard[] {
  const limit = named.length >= 3 ? CARDS_MANY_NAMED : CARDS_FEW_NAMED;
  // Array.prototype.sort is stable: equal certainties keep their order.
  const ranked = named.slice(0, PRODUCTS_PER_MESSAGE_MAX).map((list) => [...list].sort((a, b) => b.certainty - a.certainty));
  const taken = ranked.map(() => 0); // how many candidates of each were taken
  const total = ranked.map(() => 0); // their total certainty
  const cards: PickedCard[] = [];

  /** Takes the next candidate of a named Product. An alternative adds a card unless the Product has one. */
  function take(index: number, alternative: boolean): void {
    const candidate = ranked[index][taken[index]++];
    total[index] += candidate.certainty;
    if (alternative && cards.some((card) => card.productId === candidate.productId)) return;
    cards.push({ index, productId: candidate.productId });
  }

  for (let i = 0; i < ranked.length && cards.length < limit; i++) if (ranked[i].length > 0) take(i, false);

  while (cards.length < limit) {
    let least = -1;
    for (let i = 0; i < ranked.length; i++) {
      if (taken[i] < ranked[i].length && (least === -1 || total[i] < total[least])) least = i;
    }
    if (least === -1) break;
    take(least, true);
  }
  return cards;
}
