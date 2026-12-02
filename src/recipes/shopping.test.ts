import { describe, expect, it } from "vitest";
import { formatAmount, shoppingLines } from "./shopping";

const ROHLIK = 1;
const KOLAC = 2;
const VAJICKO = 3;

describe("shoppingLines", () => {
  it("sums an ingredient over the Products: 100 rohlíků x 50 g + 20 koláčů x 80 g of flour is 6600 g", () => {
    const result = shoppingLines(
      [
        { productId: ROHLIK, pieces: 100 },
        { productId: KOLAC, pieces: 20 },
      ],
      [
        { productId: ROHLIK, name: "Mouka hladká", amount: 50, unit: "g" },
        { productId: KOLAC, name: "Mouka hladká", amount: 80, unit: "g" },
      ],
    );
    expect(result).toEqual({ lines: [{ name: "Mouka hladká", unit: "g", amount: 6600 }], withoutRecipe: [] });
  });

  it("counts a name once whatever its case and spaces, and keeps the first spelling", () => {
    const { lines } = shoppingLines(
      [
        { productId: ROHLIK, pieces: 10 },
        { productId: KOLAC, pieces: 10 },
      ],
      [
        { productId: ROHLIK, name: "Mouka hladká", amount: 50, unit: "g" },
        { productId: KOLAC, name: "  mouka HLADKÁ ", amount: 80, unit: "g" },
      ],
    );
    expect(lines).toEqual([{ name: "Mouka hladká", unit: "g", amount: 1300 }]);
  });

  it("keeps the same name in another unit as a line of its own", () => {
    const { lines } = shoppingLines(
      [
        { productId: ROHLIK, pieces: 10 },
        { productId: KOLAC, pieces: 10 },
      ],
      [
        { productId: ROHLIK, name: "Mléko", amount: 20, unit: "ml" },
        { productId: KOLAC, name: "Mléko", amount: 5, unit: "g" },
      ],
    );
    expect(lines).toEqual([
      { name: "Mléko", unit: "g", amount: 50 },
      { name: "Mléko", unit: "ml", amount: 200 },
    ]);
  });

  it("sorts by name the Czech way: Č after C, Ch after H", () => {
    const { lines } = shoppingLines(
      [{ productId: ROHLIK, pieces: 1 }],
      ["Sůl", "Čokoláda", "Cukr", "Citron", "Hrozinky", "Chia", "Vejce"].map((name) => ({ productId: ROHLIK, name, amount: 1, unit: "g" as const })),
    );
    expect(lines.map((l) => l.name)).toEqual(["Citron", "Cukr", "Čokoláda", "Hrozinky", "Chia", "Sůl", "Vejce"]);
  });

  it("adds the pieces of a Product that comes twice, and sums decimals without float noise", () => {
    const { lines } = shoppingLines(
      [
        { productId: ROHLIK, pieces: 3 },
        { productId: ROHLIK, pieces: 7 },
      ],
      [
        { productId: ROHLIK, name: "Sůl", amount: 0.1, unit: "g" },
        { productId: ROHLIK, name: "Vejce", amount: 0.5, unit: "ks" },
      ],
    );
    expect(lines).toEqual([
      { name: "Sůl", unit: "g", amount: 1 },
      { name: "Vejce", unit: "ks", amount: 5 },
    ]);
  });

  it("lists the Products with pieces and no recipe, and ignores Products with no pieces", () => {
    const result = shoppingLines(
      [
        { productId: KOLAC, pieces: 5 },
        { productId: ROHLIK, pieces: 0 },
        { productId: VAJICKO, pieces: 2 },
      ],
      [{ productId: VAJICKO, name: "Vejce", amount: 1, unit: "ks" }],
    );
    expect(result).toEqual({ lines: [{ name: "Vejce", unit: "ks", amount: 2 }], withoutRecipe: [KOLAC] });
  });

  it("gives nothing for nothing", () => {
    expect(shoppingLines([], [])).toEqual({ lines: [], withoutRecipe: [] });
  });
});

describe("formatAmount", () => {
  it.each([
    [6600, "g", "6,6 kg"],
    [450, "g", "450 g"],
    [1000, "g", "1 kg"],
    [999.996, "g", "1 kg"],
    [1250, "ml", "1,25 l"],
    [1234.567, "ml", "1,23 l"],
    [200, "ml", "200 ml"],
    [0.5, "g", "0,5 g"],
    [15, "ks", "15 ks"],
    [14.5, "ks", "15 ks"],
    [14.0000001, "ks", "14 ks"],
    [12000, "g", "12 kg"],
  ] as const)("shows %s %s as %s", (amount, unit, text) => {
    expect(formatAmount(amount, unit)).toBe(text);
  });
});
