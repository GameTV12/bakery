"use client";

import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { BOOKABLE_DAYS } from "@/lib/availability";
import { filterPhoneMenu } from "./phone-menu-filter";
import { FIELD } from "./staff-look";

/** A Product as the picker and the lines know it. The price text is formatted on the server. */
export type PhoneProduct = { id: number; name: string; price: string; priceMinor: number; bookable: boolean };
export type PhoneMenu = { id: number; name: string; products: PhoneProduct[] }[];

/**
 * "Přidat z menu": a search over every Product by category, each with its price and "+", which adds one piece. It is how
 * Staff enter a call when the assistant cannot answer ("vyberte prosím z menu"); quantities are changed in the draft's
 * lines. A Product that cannot be reserved in the next 14 days is greyed out, says so and has no "+". The list has a
 * fixed height and scrolls, so what is below it does not move while Staff type.
 */
export function PhoneMenuPicker({ menu, onAdd }: { menu: PhoneMenu; onAdd: (productId: number, quantity: number) => void }) {
  const t = useTranslations("PhoneEntry");
  const titleId = useId();
  const [query, setQuery] = useState("");
  const found = useMemo(() => filterPhoneMenu(menu, query), [menu, query]);

  return (
    <section aria-labelledby={titleId} className="rounded-xl border border-line bg-card p-4">
      <h2 id={titleId} className="text-xl font-semibold text-ink">
        {t("menuTitle")}
      </h2>
      <label className="mt-3 block text-sm text-ink">
        {t("searchLabel")}
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" className={FIELD} />
      </label>
      <div data-testid="phone-menu-list" className="mt-3 h-96 overflow-y-auto rounded-xl border border-line">
        {found.length === 0 ? (
          <p role="status" className="p-3 text-sm text-muted">
            {t("noMatch")}
          </p>
        ) : (
          found.map((category) => (
            <div key={category.id}>
              <h3 className="sticky top-0 bg-soft px-3 py-1.5 text-sm font-semibold text-soft-ink">{category.name}</h3>
              <ul className="divide-y divide-line">
                {category.products.map((product) => (
                  <li
                    key={product.id}
                    data-product-id={product.id}
                    className={`flex min-h-14 items-center justify-between gap-3 px-3 py-1 ${product.bookable ? "text-ink" : "bg-cream text-muted"}`}
                  >
                    {product.bookable ? (
                      <>
                        <span className="min-w-0 break-words">
                          {product.name} <span className="whitespace-nowrap text-sm text-muted">{product.price}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdd(product.id, 1)}
                          aria-label={t("addOne", { name: product.name })}
                          className="h-11 w-11 shrink-0 rounded-full bg-accent text-xl font-semibold text-white transition-colors duration-150 hover:bg-accent-hover"
                        >
                          +
                        </button>
                      </>
                    ) : (
                      <span className="min-w-0 break-words">
                        {t("productNotBookable", { name: product.name, price: product.price, days: BOOKABLE_DAYS })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
