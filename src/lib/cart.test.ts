import { describe, expect, it } from "vitest";
import {
  add,
  type Cart,
  type CartState,
  choosePickup,
  emptyCart,
  keepProducts,
  lastLineOf,
  linesTotal,
  MAX_CARTS,
  parse,
  parseCart,
  pieceCount,
  productPieces,
  remove,
  removeCarts,
  serialize,
  serializeCart,
  setQuantity,
  split,
} from "./cart";

const line = (productId: number, quantity: number) => ({ productId, quantity });
const cartOf = (...lines: [number, number][]): Cart => ({ lines: lines.map(([p, q]) => line(p, q)), pickup: null });
const stateOf = (...carts: Cart[]): CartState => ({ carts });

describe("add", () => {
  it("starts the first cart", () => {
    expect(add(emptyCart(), 1)).toEqual(stateOf(cartOf([1, 1])));
  });

  it("adds a new line, and increments an existing one", () => {
    let state = add(emptyCart(), 1);
    state = add(state, 2);
    state = add(state, 1);
    expect(state).toEqual(stateOf(cartOf([1, 2], [2, 1])));
  });

  it("goes to the first cart when there are several", () => {
    const state = add(stateOf(cartOf([1, 1]), cartOf([2, 1])), 3);
    expect(state.carts.map((c) => c.lines.map((l) => l.productId))).toEqual([[1, 3], [2]]);
  });

  it("stops at 100 pieces of a Product", () => {
    expect(add(stateOf(cartOf([1, 100])), 1).carts[0].lines[0].quantity).toBe(100);
  });

  it("adds the given number of pieces, to a new line or an existing one", () => {
    expect(add(emptyCart(), 1, 3)).toEqual(stateOf(cartOf([1, 3])));
    expect(add(stateOf(cartOf([1, 2])), 1, 4)).toEqual(stateOf(cartOf([1, 6])));
  });

  it.each([
    [0, 1],
    [-4, 1],
    [2.7, 2],
    [500, 100],
  ])("clamps %s pieces to %s", (quantity, expected) => {
    expect(add(emptyCart(), 1, quantity).carts[0].lines[0].quantity).toBe(expected);
  });

  it("does not change the state it was given", () => {
    const before = stateOf(cartOf([1, 1]));
    add(before, 1);
    expect(before).toEqual(stateOf(cartOf([1, 1])));
  });
});

describe("setQuantity", () => {
  it("changes the quantity of a line in the given cart", () => {
    const state = setQuantity(stateOf(cartOf([1, 1]), cartOf([1, 5])), 1, 1, 7);
    expect(state.carts.map((c) => c.lines[0].quantity)).toEqual([1, 7]);
  });

  it.each([
    [0, 1],
    [-4, 1],
    [101, 100],
    [2.5, 2],
  ])("clamps %s to %s", (quantity, expected) => {
    expect(setQuantity(stateOf(cartOf([1, 3])), 0, 1, quantity).carts[0].lines[0].quantity).toBe(expected);
  });

  it("ignores a Product that is not in the cart and a cart that does not exist", () => {
    const state = stateOf(cartOf([1, 3]));
    expect(setQuantity(state, 0, 9, 5)).toEqual(state);
    expect(setQuantity(state, 4, 1, 5)).toEqual(state);
  });
});

describe("remove", () => {
  it("removes one line", () => {
    expect(remove(stateOf(cartOf([1, 1], [2, 2])), 0, 1)).toEqual(stateOf(cartOf([2, 2])));
  });

  it("empties the state when the last line goes", () => {
    expect(remove(stateOf(cartOf([1, 1])), 0, 1)).toEqual(emptyCart());
  });

  it("makes an emptied cart disappear, and keeps the others", () => {
    const state = remove(stateOf(cartOf([1, 1]), cartOf([2, 1], [3, 1])), 1, 3);
    expect(state).toEqual(stateOf(cartOf([1, 1]), cartOf([2, 1])));
    expect(remove(state, 0, 1)).toEqual(stateOf(cartOf([2, 1])));
  });

  it("ignores a line that is not there", () => {
    const state = stateOf(cartOf([1, 1]));
    expect(remove(state, 0, 9)).toEqual(state);
    expect(remove(state, 3, 1)).toEqual(state);
  });
});

describe("removeCarts", () => {
  it("removes whole carts, as after their checkout, and keeps the others in order", () => {
    const state = stateOf(cartOf([1, 1]), cartOf([2, 1], [3, 4]), cartOf([5, 1]));
    expect(removeCarts(state, [1])).toEqual(stateOf(cartOf([1, 1]), cartOf([5, 1])));
    expect(removeCarts(state, [2, 0])).toEqual(stateOf(cartOf([2, 1], [3, 4])));
  });

  it("empties the state when every cart goes", () => {
    expect(removeCarts(stateOf(cartOf([1, 1]), cartOf([2, 1])), [0, 1])).toEqual(emptyCart());
  });

  it("ignores an index that is not there", () => {
    const state = stateOf(cartOf([1, 1]));
    expect(removeCarts(state, [1, -1])).toEqual(state);
    expect(removeCarts(state, [])).toEqual(state);
  });
});

it("holds at most MAX_CARTS carts when it reads a cookie", () => {
  const raw = JSON.stringify({ c: Array.from({ length: MAX_CARTS + 3 }, () => ({ l: [[1, 1]], p: null })) });
  expect(MAX_CARTS).toBe(10);
  expect(parse(raw).carts).toHaveLength(MAX_CARTS);
});

describe("choosePickup", () => {
  it("sets the pickup of one cart", () => {
    const state = choosePickup(stateOf(cartOf([1, 1]), cartOf([2, 1])), 1, { date: "2026-12-05", time: "09:00" });
    expect(state.carts.map((c) => c.pickup)).toEqual([null, { date: "2026-12-05", time: "09:00" }]);
  });
});

describe("split", () => {
  it("replaces a cart by two, in order, without a chosen pickup", () => {
    const before = stateOf(
      { ...cartOf([1, 2], [3, 1]), pickup: { date: "2026-12-05", time: "09:00" } },
      { ...cartOf([4, 1]), pickup: { date: "2026-12-02", time: "10:00" } },
    );
    const after = split(before, 0, [line(1, 2)], [line(3, 1)]);
    expect(after.carts.map((c) => [c.lines.map((l) => l.productId), c.pickup])).toEqual([
      [[1], null],
      [[3], null],
      [[4], { date: "2026-12-02", time: "10:00" }],
    ]);
  });

  it("ignores a cart that does not exist", () => {
    const state = stateOf(cartOf([1, 1]));
    expect(split(state, 2, [line(1, 1)], [line(2, 1)])).toEqual(state);
  });
});

describe("keepProducts", () => {
  it("drops lines of Products that are not known, and carts that end up empty", () => {
    const state = stateOf(cartOf([1, 1], [2, 1]), cartOf([3, 1]));
    expect(keepProducts(state, new Set([2]))).toEqual(stateOf(cartOf([2, 1])));
    expect(keepProducts(state, new Set([1, 2, 3]))).toEqual(state);
  });
});

describe("pieceCount", () => {
  it("counts the pieces in all carts", () => {
    expect(pieceCount(stateOf(cartOf([1, 2], [2, 1]), cartOf([3, 4])))).toBe(7);
    expect(pieceCount(emptyCart())).toBe(0);
  });
});

describe("linesTotal", () => {
  const prices = new Map([
    [1, { priceMinor: 2500 }],
    [2, { priceMinor: 1000 }],
  ]);

  it("adds the price times the quantity of every line, and counts a Product that is gone as free", () => {
    expect(linesTotal([line(1, 2), line(2, 3), line(9, 4)], prices)).toBe(8000);
    expect(linesTotal([], prices)).toBe(0);
  });
});

describe("serialize and parse", () => {
  it("round-trips a state with several carts and a chosen pickup", () => {
    const state = stateOf(cartOf([1, 2], [2, 1]), { ...cartOf([3, 1]), pickup: { date: "2026-12-05", time: "09:00" } });
    expect(parse(serialize(state))).toEqual(state);
  });

  it.each([
    ["a missing cookie", undefined],
    ["an empty value", ""],
    ["text that is not JSON", "{oops"],
    ["JSON of the wrong shape", '"hello"'],
    ["null", "null"],
    ["carts that are not a list", '{"c":5}'],
  ])("gives an empty state for %s", (_name, raw) => {
    expect(parse(raw)).toEqual(emptyCart());
  });

  it("drops lines that are invalid and carts that end up empty", () => {
    const raw = JSON.stringify({
      c: [
        { l: [[1, 2], [0, 1], [-3, 1], ["x", 1], [2, 1.5], [3], "junk", [4, 2]], p: null },
        { l: [["a", "b"]], p: null },
        { l: [], p: null },
      ],
    });
    expect(parse(raw)).toEqual(stateOf(cartOf([1, 2], [4, 2])));
  });

  it("keeps ids up to 2,147,483,647 (a Postgres integer) and drops larger ones, which would make every query fail", () => {
    const raw = JSON.stringify({
      c: [{ l: [[2_147_483_647, 1], [2_147_483_648, 1], [Number.MAX_SAFE_INTEGER, 1], [1, 2]], p: null }],
    });
    expect(parse(raw)).toEqual(stateOf(cartOf([2_147_483_647, 1], [1, 2])));
    expect(parseCart(JSON.stringify({ l: [[2_147_483_648, 1]], p: null })).lines).toEqual([]);
  });

  it("reads a cookie of many lines at once", () => {
    const lines = Array.from({ length: 2000 }, (_, i) => [(i % 1000) + 1, 1]);
    const started = performance.now();
    expect(parse(JSON.stringify({ c: [{ l: lines, p: null }] })).carts[0].lines).toHaveLength(1000);
    expect(performance.now() - started).toBeLessThan(200);
  });

  it("clamps quantities to 1..100 and keeps the first line of a repeated Product", () => {
    const raw = JSON.stringify({ c: [{ l: [[1, 500], [2, -5], [1, 3]], p: null }] });
    expect(parse(raw)).toEqual(stateOf(cartOf([1, 100], [2, 1])));
  });

  it("drops a pickup that does not look like a date and a time", () => {
    const parsed = (p: unknown) => parse(JSON.stringify({ c: [{ l: [[1, 1]], p }] })).carts[0].pickup;
    expect(parsed(["2026-12-05", "09:00"])).toEqual({ date: "2026-12-05", time: "09:00" });
    expect(parsed(["tomorrow", "09:00"])).toBeNull();
    expect(parsed(["2026-12-05", "9:00"])).toBeNull();
    expect(parsed("2026-12-05 09:00")).toBeNull();
    expect(parsed(42)).toBeNull();
  });

  it("keeps at most 10 carts", () => {
    const raw = JSON.stringify({ c: Array.from({ length: 15 }, (_, i) => ({ l: [[i + 1, 1]], p: null })) });
    expect(parse(raw).carts).toHaveLength(10);
  });
});

describe("serializeCart and parseCart: one cart, as the cookie packs it", () => {
  it("round-trips a cart with a chosen pickup, and keeps the pickup of a cart without lines", () => {
    const cart = { ...cartOf([1, 2], [2, 1]), pickup: { date: "2026-12-05", time: "09:00" } };
    expect(parseCart(serializeCart(cart))).toEqual(cart);
    const noLines: Cart = { lines: [], pickup: { date: "2026-12-05", time: "09:00" } };
    expect(parseCart(serializeCart(noLines))).toEqual(noLines);
  });

  it("packs the cart the way the cookie packs one cart", () => {
    const cart = { ...cartOf([1, 2]), pickup: { date: "2026-12-05", time: "09:00" } };
    expect(serializeCart(cart)).toBe('{"l":[[1,2]],"p":["2026-12-05","09:00"]}');
    expect(serializeCart(cartOf([4, 1]))).toBe('{"l":[[4,1]],"p":null}');
  });

  it.each([
    ["nothing", null],
    ["an empty value", ""],
    ["text that is not JSON", "{oops"],
    ["null", "null"],
    ["a list", "[]"],
    ["lines that are not a list", '{"l":"x","p":null}'],
  ])("gives an empty cart for %s", (_name, raw) => {
    expect(parseCart(raw)).toEqual({ lines: [], pickup: null });
  });

  it("drops invalid lines, clamps quantities and drops a pickup that is not a date and a time", () => {
    const raw = '{"l":[[1,500],[1,2],[0,1],["3",1],[4,1.5],[5,-4],"junk"],"p":["zítra","09:00"]}';
    expect(parseCart(raw)).toEqual({ lines: [line(1, 100), line(5, 1)], pickup: null });
  });
});

describe("lastLineOf", () => {
  it("is null when the Product is in no part", () => {
    expect(lastLineOf(emptyCart(), 1)).toBeNull();
    expect(lastLineOf(stateOf(cartOf([2, 3])), 1)).toBeNull();
  });

  it("gives the only part that holds the Product, with its pieces", () => {
    expect(lastLineOf(stateOf(cartOf([2, 1], [1, 4])), 1)).toEqual({ cart: 0, quantity: 4 });
  });

  it("gives the LAST part that holds the Product", () => {
    const state = stateOf(cartOf([1, 2], [2, 1]), cartOf([3, 1]), cartOf([1, 5]));
    expect(lastLineOf(state, 1)).toEqual({ cart: 2, quantity: 5 });
  });

  it("skips later parts that do not hold the Product", () => {
    expect(lastLineOf(stateOf(cartOf([1, 2]), cartOf([2, 1])), 1)).toEqual({ cart: 0, quantity: 2 });
  });
});

describe("productPieces", () => {
  it("adds the pieces of the Product over all parts", () => {
    expect(productPieces(stateOf(cartOf([1, 2], [2, 1]), cartOf([1, 5])), 1)).toBe(7);
    expect(productPieces(emptyCart(), 1)).toBe(0);
  });
});
