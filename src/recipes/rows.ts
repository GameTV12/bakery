import type { RecipeEntry } from "./service";

/** One row of the recipe form: an id made when the row is created (the React key) and the values the row starts with. */
export type RecipeRow = { id: string; name: string; amount: string; unit: string };

/** Makes an id that no other row has. */
export type NewId = () => string;

const emptyRow = (id: string): RecipeRow => ({ id, name: "", amount: "", unit: "g" });

/** The rows a form starts with: the recipe's lines (amounts with a decimal comma), or one empty row. */
export function initialRows(lines: RecipeEntry[], newId: NewId): RecipeRow[] {
  if (lines.length === 0) return [emptyRow(newId())];
  return lines.map((line) => ({ id: newId(), name: line.name, amount: String(line.amount).replace(".", ","), unit: line.unit }));
}

/** "+": an empty row right below the row `id`. The other rows are the same objects. */
export function insertBelow(rows: RecipeRow[], id: string, newId: NewId): RecipeRow[] {
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) return rows;
  return [...rows.slice(0, index + 1), emptyRow(newId()), ...rows.slice(index + 1)];
}

/** "−": the row `id` goes; the only row is replaced by an empty one, so the form is never without a row. */
export function removeRow(rows: RecipeRow[], id: string, newId: NewId): RecipeRow[] {
  if (!rows.some((row) => row.id === id)) return rows;
  if (rows.length === 1) return [emptyRow(newId())];
  return rows.filter((row) => row.id !== id);
}
