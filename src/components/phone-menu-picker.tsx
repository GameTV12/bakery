"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { BOOKABLE_DAYS } from "@/lib/availability";
import { clampQuantity, MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";
import { parseInteger } from "@/lib/form-data";
import { FIELD } from "./staff-look";

/** A Product as the picker and the lines know it. The price text is formatted on the server. */
export type PhoneProduct = { id: number; name: string; price: string; priceMinor: number; bookable: boolean };
export type PhoneMenu = { id: number; name: string; products: PhoneProduct[] }[];

/**
 * "Přidat z menu": every Product by category with its price, and a quantity. It is how Staff enter a call when the
 * assistant cannot answer ("vyberte prosím z menu"). A Product that cannot be reserved in the next 14 days is disabled
 * and says so.
 */
export function PhoneMenuPicker({ menu, onAdd }: { menu: PhoneMenu; onAdd: (productId: number, quantity: number) => void }) {
  const t = useTranslations("PhoneEntry");
  const titleId = useId();
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (productId === "") return;
    onAdd(Number(productId), clampQuantity(parseInteger(quantity) ?? MIN_QUANTITY));
    setProductId("");
    setQuantity("1");
  }

  return (
    <section aria-labelledby={titleId} className="rounded-xl border border-line bg-card p-4">
      <h2 id={titleId} className="text-xl font-semibold text-ink">
        {t("menuTitle")}
      </h2>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 basis-56 flex-col text-sm text-ink">
          {t("product")}
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className={FIELD}>
            <option value="">{t("chooseProduct")}</option>
            {menu.map((category) => (
              <optgroup key={category.id} label={category.name}>
                {category.products.map((product) => (
                  <option key={product.id} value={product.id} disabled={!product.bookable}>
                    {t(product.bookable ? "productOption" : "productNotBookable", {
                      name: product.name,
                      price: product.price,
                      days: BOOKABLE_DAYS,
                    })}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-sm text-ink">
          {t("quantity")}
          <input
            type="number"
            inputMode="numeric"
            min={MIN_QUANTITY}
            max={MAX_QUANTITY}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="mt-1 block min-h-[46px] w-24 rounded-xl border border-line bg-card px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={productId === ""}
          className="min-h-12 rounded-xl bg-accent px-5 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
        >
          {t("addToDraft")}
        </button>
      </form>
    </section>
  );
}
