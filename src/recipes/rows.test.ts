import { describe, expect, it } from "vitest";
import { initialRows, insertBelow, removeRow } from "./rows";

/** A counter for the ids, as the form makes them. */
function ids() {
  let next = 0;
  return () => `new-${next++}`;
}

const EMPTY = { name: "", amount: "", unit: "g" };

describe("the rows of the recipe form", () => {
  it("starts with the rows of the recipe, the amounts with a decimal comma", () => {
    const rows = initialRows(
      [
        { name: "Mouka hladká", amount: 35, unit: "g" },
        { name: "Mléko", amount: 2.5, unit: "ml" },
      ],
      ids(),
    );
    expect(rows).toEqual([
      { id: "new-0", name: "Mouka hladká", amount: "35", unit: "g" },
      { id: "new-1", name: "Mléko", amount: "2,5", unit: "ml" },
    ]);
  });

  it("starts with one empty row for a Product without a recipe", () => {
    expect(initialRows([], ids())).toEqual([{ id: "new-0", ...EMPTY }]);
  });

  it('"+" inserts an empty row right below the row, and keeps the others as they were', () => {
    const newId = ids();
    const rows = initialRows(
      [
        { name: "A", amount: 1, unit: "g" },
        { name: "B", amount: 2, unit: "g" },
      ],
      newId,
    );
    const after = insertBelow(rows, "new-0", newId);
    expect(after.map((row) => row.name)).toEqual(["A", "", "B"]);
    expect(after[1]).toEqual({ id: "new-2", ...EMPTY });
    expect(after[0]).toBe(rows[0]);
    expect(after[2]).toBe(rows[1]);
    expect(rows).toHaveLength(2);
  });

  it('"+" on the last row adds the new row at the end', () => {
    const newId = ids();
    const rows = initialRows([{ name: "A", amount: 1, unit: "g" }], newId);
    expect(insertBelow(rows, "new-0", newId).map((row) => row.name)).toEqual(["A", ""]);
  });

  it('"+" on a row that is not there changes nothing', () => {
    const newId = ids();
    const rows = initialRows([], newId);
    expect(insertBelow(rows, "nope", newId)).toBe(rows);
  });

  it('"−" removes the row', () => {
    const newId = ids();
    const rows = initialRows(
      [
        { name: "A", amount: 1, unit: "g" },
        { name: "B", amount: 2, unit: "g" },
        { name: "C", amount: 3, unit: "g" },
      ],
      newId,
    );
    expect(removeRow(rows, "new-1", newId).map((row) => row.name)).toEqual(["A", "C"]);
  });

  it('"−" on the only row leaves one empty row, a new one', () => {
    const newId = ids();
    const rows = initialRows([{ name: "A", amount: 1, unit: "g" }], newId);
    const after = removeRow(rows, "new-0", newId);
    expect(after).toEqual([{ id: "new-1", ...EMPTY }]);
  });

  it('"−" on a row that is not there changes nothing', () => {
    const newId = ids();
    const rows = initialRows([{ name: "A", amount: 1, unit: "g" }], newId);
    expect(removeRow(rows, "nope", newId)).toBe(rows);
  });
});
