import { describe, expect, it } from "vitest";
import { type Candidate, pickCards } from "./cards";

/** A Product that may be what the Customer means: `[productId, certainty]`. */
const c = (productId: number, certainty: number): Candidate => ({ productId, certainty });
/** The result as `[index, productId]` pairs. */
const pairs = (named: Candidate[][]) => pickCards(named).map((card) => [card.index, card.productId]);

describe("pickCards", () => {
  it("gives nothing when nothing is named", () => {
    expect(pairs([])).toEqual([]);
  });

  it("gives one card for an exact match", () => {
    expect(pairs([[c(7, 100)]])).toEqual([[0, 7]]);
  });

  it("gives at most 4 cards for one request, in order of certainty", () => {
    expect(pairs([[c(1, 90), c(2, 80), c(3, 70), c(4, 60), c(5, 50), c(6, 40)]])).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ]);
  });

  it("ranks unsorted candidates by certainty and keeps the given order of equal ones", () => {
    expect(pairs([[c(1, 40), c(2, 90), c(3, 50), c(4, 50), c(5, 50), c(6, 10)]])).toEqual([
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
    ]);
  });

  it("gives the free slots of two named Products to the vague one", () => {
    expect(pairs([[c(1, 100)], [c(2, 40), c(3, 35), c(4, 30), c(5, 25)]])).toEqual([
      [0, 1],
      [1, 2],
      [1, 3],
      [1, 4],
    ]);
  });

  it("shares the free slots of two equally vague Products, the one named first starting", () => {
    expect(pairs([[c(1, 50), c(2, 40), c(3, 30)], [c(4, 50), c(5, 40), c(6, 30)]])).toEqual([
      [0, 1],
      [1, 4],
      [0, 2],
      [1, 5],
    ]);
  });

  it("gives the free slots to a vague request before a Product named outright takes an alternative", () => {
    expect(pairs([[c(1, 100), c(2, 70)], [c(3, 60), c(4, 55), c(5, 50)]])).toEqual([
      [0, 1],
      [1, 3],
      [1, 4],
      [1, 5],
    ]);
  });

  it("gives a Product named outright an alternative only when no vague request has candidates left", () => {
    expect(pairs([[c(1, 95), c(2, 80), c(3, 70)], [c(4, 60), c(5, 50)]])).toEqual([
      [0, 1],
      [1, 4],
      [1, 5],
      [0, 2],
    ]);
  });

  it("shares the alternatives of two Products named outright by the lowest total, the one named first starting", () => {
    expect(pairs([[c(1, 95), c(2, 90), c(3, 90)], [c(4, 95), c(5, 92), c(6, 91)]])).toEqual([
      [0, 1],
      [1, 4],
      [0, 2],
      [1, 5],
    ]);
  });

  it("gives up to 10 cards when 3 are named: the best matches first, then the vague one's alternatives, then the others'", () => {
    const named = [
      [c(1, 100), c(2, 90), c(3, 80), c(4, 70), c(5, 60)],
      [c(6, 50), c(7, 40), c(8, 30), c(9, 20), c(10, 10)],
      [c(11, 95), c(12, 5)],
    ];
    expect(pairs(named)).toEqual([
      [0, 1],
      [1, 6],
      [2, 11],
      [1, 7],
      [1, 8],
      [1, 9],
      [1, 10],
      [2, 12],
      [0, 2],
      [0, 3],
    ]);
  });

  it("gives the 10 best matches and no alternatives when 10 are named", () => {
    const named = Array.from({ length: 10 }, (_, i) => [c(i + 1, 60), c(i + 101, 50)]);
    expect(pairs(named)).toEqual(Array.from({ length: 10 }, (_, i) => [i, i + 1]));
  });

  it("gives cards for the first 10 when 11 are named", () => {
    const named = Array.from({ length: 11 }, (_, i) => [c(i + 1, 60)]);
    expect(pairs(named)).toEqual(Array.from({ length: 10 }, (_, i) => [i, i + 1]));
  });

  it("lets a named Product without candidates take no slot but count for the limit of 10", () => {
    expect(pairs([[c(1, 90), c(2, 80), c(3, 70), c(4, 60), c(5, 50), c(6, 40)], [], []]).map(([, id]) => id)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    // Two named: the limit stays 4, the empty one does not make it more.
    expect(pairs([[c(1, 90), c(2, 80), c(3, 70), c(4, 60), c(5, 50)], []]).map(([, id]) => id)).toEqual([1, 2, 3, 4]);
  });

  it("gives every named Product its best match, also when another named Product has that one on a card", () => {
    // "2 rohlíky pro mě a 3 pro babičku": the same Product twice, two cards. The alternatives follow.
    expect(pairs([[c(1, 90), c(2, 50)], [c(1, 90), c(3, 40)]])).toEqual([
      [0, 1],
      [1, 1],
      [0, 2],
      [1, 3],
    ]);
  });

  it("lets an alternative that is on a card already count for the certainty but add no card", () => {
    // The second candidate of index 1 is Product 1, which has a card: no card, but its total rises to 70,
    // so the last slot goes to index 0 (and not to a card for Product 1 again).
    expect(pairs([[c(1, 40), c(2, 30), c(3, 20)], [c(4, 60), c(1, 10)]])).toEqual([
      [0, 1],
      [1, 4],
      [0, 2],
      [0, 3],
    ]);
  });

  it("puts the Products in the order they were named, whatever their certainty", () => {
    expect(pairs([[c(1, 30)], [c(2, 90)]])).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });
});
