"use client";

import { useEffect, useRef, useState } from "react";
import { saveRecipe } from "@/recipes/actions";
import { INGREDIENT_NAME_MAX, INGREDIENT_UNITS } from "@/recipes/fields";
import { initialRows, insertBelow, removeRow } from "@/recipes/rows";
import type { RecipeEntry } from "@/recipes/service";
import { ActionForm } from "./action-form";
import { FIELD } from "./staff-look";

const ROW = "grid grid-cols-[minmax(0,1fr)_6rem_5.5rem] gap-2";
const ROW_BUTTON = "min-h-11 min-w-11 rounded-xl border border-line px-3 text-xl font-semibold text-ink transition-colors duration-150 hover:bg-soft";

/** A row's id is only its React key, never shown, so one counter for the whole module is enough. */
let lastRowId = 0;
const newId = () => `row-${++lastRowId}`;

export type RecipeFormLabels = {
  ingredient: string;
  amount: string;
  unit: string;
  /** "Řádek {number}": the `{number}` is the place of the row. */
  row: string;
  add: string;
  remove: string;
  save: string;
  saving: string;
  saved: string;
  /** The texts of the errors; `notFound` is the one of the settings. */
  errors: { name: string; amount: string; unit: string; duplicate: string; notFound: string };
};

/**
 * The recipe of a Product: one row per ingredient (a name, the amount per ONE piece and a unit). Every row has "+", which adds
 * an empty row below it, and "−", which removes it. One save replaces the whole recipe; a row with an empty name and an empty
 * amount is skipped. `names` are the ingredients that other recipes use, offered as suggestions so that the same ingredient is
 * typed the same way and adds up.
 */
export function RecipeForm({ productId, lines, names, labels }: { productId: number; lines: RecipeEntry[]; names: string[]; labels: RecipeFormLabels }) {
  const { saving, saved, save, errors } = labels;
  return (
    <ActionForm
      action={saveRecipe}
      labels={{ submit: save, submitting: saving, saved }}
      errors={errors}
      className="rounded-xl border border-line bg-card p-4"
    >
      {/* A new key after a save: the rows start again from what is stored. */}
      <RecipeRows key={JSON.stringify(lines)} productId={productId} lines={lines} names={names} labels={labels} />
    </ActionForm>
  );
}

function RecipeRows({ productId, lines, names, labels }: { productId: number; lines: RecipeEntry[]; names: string[]; labels: RecipeFormLabels }) {
  const [rows, setRows] = useState(() => initialRows(lines, newId));
  // The row whose first field gets the focus after the next render, and the first fields by the row's id.
  const focusId = useRef<string | null>(null);
  const firstFields = useRef(new Map<string, HTMLInputElement>());

  useEffect(() => {
    if (focusId.current === null) return;
    firstFields.current.get(focusId.current)?.focus();
    focusId.current = null;
  }, [rows]);

  function add(id: string) {
    const next = insertBelow(rows, id, newId);
    focusId.current = next[rows.findIndex((row) => row.id === id) + 1].id;
    setRows(next);
  }

  function remove(id: string) {
    const next = removeRow(rows, id, newId);
    const index = rows.findIndex((row) => row.id === id);
    focusId.current = (rows.length > 1 && index > 0 ? rows[index - 1] : next[0]).id;
    setRows(next);
  }

  return (
    <fieldset className="space-y-2">
      <input type="hidden" name="product" value={productId} />
      <datalist id="ingredient-names">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className={`${ROW} text-sm font-semibold text-ink`} aria-hidden="true">
        <span>{labels.ingredient}</span>
        <span>{labels.amount}</span>
        <span>{labels.unit}</span>
      </div>
      {rows.map((row, index) => {
        const place = labels.row.replace("{number}", String(index + 1));
        return (
          <div key={row.id} className="space-y-1" data-testid="recipe-row">
            <div className={ROW}>
              <input
                type="text"
                name="name"
                list="ingredient-names"
                maxLength={INGREDIENT_NAME_MAX * 2}
                defaultValue={row.name}
                ref={(field) => {
                  if (field) firstFields.current.set(row.id, field);
                  else firstFields.current.delete(row.id);
                }}
                aria-label={`${labels.ingredient}, ${place}`}
                className={`${FIELD} mt-0 min-w-0`}
              />
              <input
                type="text"
                inputMode="decimal"
                name="amount"
                defaultValue={row.amount}
                aria-label={`${labels.amount}, ${place}`}
                className={`${FIELD} mt-0 min-w-0`}
              />
              <select name="unit" defaultValue={row.unit} aria-label={`${labels.unit}, ${place}`} className={`${FIELD} mt-0 min-w-0`}>
                {INGREDIENT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => add(row.id)} aria-label={labels.add} className={ROW_BUTTON}>
                +
              </button>
              <button type="button" onClick={() => remove(row.id)} aria-label={labels.remove} className={ROW_BUTTON}>
                −
              </button>
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
