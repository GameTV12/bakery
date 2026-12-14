"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import type { Cart } from "@/lib/cart";
import { clampQuantity, MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";
import { parseInteger } from "@/lib/form-data";
import type { PhoneProduct } from "./phone-menu-picker";

/**
 * The quantity of a line. While Staff type, a whole number from 1 to 100 applies at once, and the typed text stays as it is
 * (an empty field, or "1" on the way to "12", must not jump). A whole number outside 1 to 100 is brought into it, and a red
 * hint says so while the field is being edited. An empty or unreadable text changes nothing while typing; when the field is
 * left like that, the quantity the line had when the editing began comes back. Enter ends the editing.
 */
function QuantityField({ name, quantity, onChange }: { name: string; quantity: number; onChange: (quantity: number) => void }) {
  const t = useTranslations("PhoneEntry");
  const hintId = useId();
  // Null while the field is not being edited. `began` is the quantity of the line when the editing began.
  const [editing, setEditing] = useState<{ text: string; began: number } | null>(null);

  const pieces = editing === null ? null : parseInteger(editing.text);
  const inRange = pieces !== null && pieces >= MIN_QUANTITY && pieces <= MAX_QUANTITY;
  const hint = editing !== null && editing.text.trim() !== "" && !inRange;

  function type(text: string) {
    setEditing({ text, began: editing?.began ?? quantity });
    const typed = parseInteger(text);
    if (typed !== null) onChange(clampQuantity(typed));
  }

  function finish() {
    if (editing !== null && parseInteger(editing.text) === null) onChange(editing.began);
    setEditing(null);
  }

  return (
    <div>
      <input
        type="number"
        inputMode="numeric"
        min={MIN_QUANTITY}
        max={MAX_QUANTITY}
        value={editing === null ? String(quantity) : editing.text}
        onFocus={() => setEditing({ text: String(quantity), began: quantity })}
        onChange={(event) => type(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
        aria-label={t("lineQuantity", { name })}
        aria-describedby={hint ? hintId : undefined}
        className="min-h-[46px] w-24 rounded-xl border border-line bg-card px-3 py-2"
      />
      {hint && (
        <p id={hintId} className="mt-1 text-sm font-medium text-red-800">
          {t("quantityRange", { min: MIN_QUANTITY, max: MAX_QUANTITY })}
        </p>
      )}
    </div>
  );
}

/** What the plan says about one line, for the line to show. */
export type LineNote = { ok: boolean; note: string };

/**
 * The lines of the Reservation being typed in: the name, a quantity that can be changed, "Odebrat", the price of the line
 * and the server's note about it at the chosen pickup (red when the line does not fit), and the total under them. While the
 * server has not answered for the lines on the screen, the notes are dimmed.
 */
export function PhoneLines(props: {
  draft: Cart;
  products: Map<number, PhoneProduct>;
  notes: Map<number, LineNote>;
  /** The notes are not yet for these lines. */
  stale: boolean;
  onQuantity: (productId: number, quantity: number) => void;
  onRemove: (productId: number) => void;
}) {
  const t = useTranslations("PhoneEntry");
  const priceOf = (productId: number) => props.products.get(productId)?.priceMinor ?? 0;
  const total = props.draft.lines.reduce((sum, line) => sum + priceOf(line.productId) * line.quantity, 0);

  return (
    <div>
      {props.draft.lines.length === 0 && <p className="text-ink">{t("emptyDraft")}</p>}
      <ul className="divide-y divide-line">
        {props.draft.lines.map((line) => {
          const name = props.products.get(line.productId)?.name ?? "";
          const note = props.notes.get(line.productId);
          return (
            <li key={line.productId} data-testid="draft-line" className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <span className="min-w-0 break-words font-semibold">{name}</span>
                <span className="whitespace-nowrap font-semibold">{formatPrice(priceOf(line.productId) * line.quantity, DEFAULT_LOCALE)}</span>
              </div>
              <div className="mt-2 flex items-start gap-3">
                <QuantityField name={name} quantity={line.quantity} onChange={(quantity) => props.onQuantity(line.productId, quantity)} />
                <button
                  type="button"
                  onClick={() => props.onRemove(line.productId)}
                  aria-label={t("removeLine", { name })}
                  className="min-h-12 rounded-xl border border-red-800 px-4 py-2 font-semibold text-red-900 transition-colors duration-150 hover:bg-red-50"
                >
                  {t("remove")}
                </button>
              </div>
              {note && (
                <p className={`mt-1 text-sm ${note.ok ? "text-ink" : "font-medium text-red-800"} ${props.stale ? "opacity-50" : ""}`}>
                  {note.note}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex justify-between border-t border-line pt-3 text-lg font-bold">
        <span>{t("total")}</span>
        <span data-testid="draft-total">{formatPrice(total, DEFAULT_LOCALE)}</span>
      </p>
    </div>
  );
}
