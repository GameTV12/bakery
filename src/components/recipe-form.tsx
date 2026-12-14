import { getTranslations } from "next-intl/server";
import { saveRecipe } from "@/recipes/actions";
import { INGREDIENT_AMOUNT_MAX, INGREDIENT_NAME_MAX, INGREDIENT_UNITS } from "@/recipes/fields";
import type { RecipeEntry } from "@/recipes/service";
import { ActionForm } from "./action-form";
import { FIELD } from "./staff-look";

/** How many empty rows the form always has, to add ingredients to. */
const EMPTY_ROWS = 3;

const ROW = "grid grid-cols-[minmax(0,1fr)_6rem_5.5rem] gap-2";

/**
 * The recipe of a Product: one row per ingredient (a name, the amount per ONE piece and a unit) and a few empty rows. One
 * save replaces the whole recipe; a row with an empty name and an empty amount is skipped. `names` are the ingredients that
 * other recipes use, offered as suggestions so that the same ingredient is typed the same way and adds up.
 */
export async function RecipeForm({ productId, lines, names }: { productId: number; lines: RecipeEntry[]; names: string[] }) {
  const t = await getTranslations("Recipe");
  const tSettings = await getTranslations("Settings");
  const rows: (RecipeEntry | null)[] = [...lines, ...Array.from({ length: EMPTY_ROWS }, () => null)];

  return (
    <ActionForm
      action={saveRecipe}
      labels={{ submit: t("save"), submitting: t("saving"), saved: t("saved") }}
      errors={{
        name: t("errors.name", { max: INGREDIENT_NAME_MAX }),
        amount: t("errors.amount", { max: INGREDIENT_AMOUNT_MAX }),
        unit: t("errors.unit"),
        duplicate: t("errors.duplicate"),
        notFound: tSettings("notFound"),
      }}
      className="rounded-xl border border-line bg-card p-4"
    >
      {/* A new key after a save: the rows start again from what is stored. */}
      <fieldset key={JSON.stringify(lines)} className="space-y-2">
        <input type="hidden" name="product" value={productId} />
        <datalist id="ingredient-names">
          {names.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div className={`${ROW} text-sm font-semibold text-ink`} aria-hidden="true">
          <span>{t("ingredient")}</span>
          <span>{t("amount")}</span>
          <span>{t("unit")}</span>
        </div>
        {rows.map((line, index) => {
          const row = t("row", { number: index + 1 });
          return (
            <div key={index} className={ROW} data-testid="recipe-row">
              <input
                type="text"
                name="name"
                list="ingredient-names"
                maxLength={INGREDIENT_NAME_MAX * 2}
                defaultValue={line?.name ?? ""}
                aria-label={`${t("ingredient")}, ${row}`}
                className={`${FIELD} mt-0 min-w-0`}
              />
              <input
                type="text"
                inputMode="decimal"
                name="amount"
                defaultValue={line ? String(line.amount).replace(".", ",") : ""}
                aria-label={`${t("amount")}, ${row}`}
                className={`${FIELD} mt-0 min-w-0`}
              />
              <select name="unit" defaultValue={line?.unit ?? "g"} aria-label={`${t("unit")}, ${row}`} className={`${FIELD} mt-0 min-w-0`}>
                {INGREDIENT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </fieldset>
    </ActionForm>
  );
}
