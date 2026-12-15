"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { addToCart, changeQuantity, removeLine } from "@/cart/actions";
import { formatPrice } from "@/i18n/price";
import type { Locale } from "@/i18n/locale";
import { type CartState, lastLineOf, productPieces } from "@/lib/cart";
import { filterMenu, type MenuProduct, type MenuQuery, type MenuSort, menuQueryString, readMenuQuery } from "@/lib/menu-filter";
import { ClockIcon, SearchIcon } from "./icons";
import { ProductPhoto } from "./product-photo";

/** How many cards show at first, and how many more each time the end of the grid is reached. */
const CHUNK = 20;

const FIELD =
  "flex h-[46px] items-center gap-2 rounded-xl border border-line bg-card px-3.5 text-muted transition-colors duration-150 focus-within:border-accent";
const FIELD_INPUT = "h-full w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted";
const STEPPER_BUTTON =
  "inline-flex size-10 items-center justify-center text-lg leading-none text-accent transition-colors duration-150 hover:bg-soft";

/**
 * The menu: search, Category filter and sort above a flat grid of cards that shows 20 and loads 20 more as its end
 * comes into view. The state starts from the address and is written back to it with `replaceState` (no page load and
 * no history entry per keystroke), so Back from the Cart and a shared link restore it. The write is an effect after
 * the commit, so it never comes before Next's router listens to `replaceState`.
 */
export function MenuGrid(props: {
  items: MenuProduct[];
  /** The Categories in menu order. */
  categories: { slug: string; name: string }[];
  cart: CartState;
  locale: Locale;
  /** For the sentence of a Product that cannot be reserved. */
  bookableDays: number;
}) {
  const { items, categories, cart, locale, bookableDays } = props;
  const t = useTranslations("Menu");
  const searchParams = useSearchParams();
  const slugs = useMemo(() => categories.map((c) => c.slug), [categories]);
  const [query, setQuery] = useState<MenuQuery>(() => readMenuQuery(new URLSearchParams(searchParams.toString()), slugs));
  const [shown, setShown] = useState(CHUNK);

  // The strings this component has written to the address since the router last caught up. The router learns of a
  // `replaceState` later, as a transition, so the params can lag behind what was typed: such an echo is not a navigation.
  const written = useRef<string[]>([]);
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  }, [query]);
  const paramsString = searchParams.toString();
  useEffect(() => {
    if (paramsString === menuQueryString(latest.current)) {
      written.current = [];
      return;
    }
    if (written.current.includes(paramsString)) return;
    // A navigation from outside (the header's logo, a link with other params): follow it.
    written.current = [];
    setQuery(readMenuQuery(new URLSearchParams(paramsString), slugs));
    setShown(CHUNK);
  }, [paramsString, slugs]);

  const found = useMemo(() => filterMenu(items, query), [items, query]);
  const hasMore = found.length > shown;

  function change(next: Partial<MenuQuery>) {
    setQuery({ ...query, ...next });
    setShown(CHUNK);
  }

  // The address is written here, after the commit, and not in `change()`. Next's router learns of `replaceState` only
  // through a patch that the App Router installs in its own effect after hydration, so a keystroke that comes before it
  // would write an address the router never learns, and the router would put its old one back at its next update.
  // React runs the effects of the previous render before it starts a new render, so by the time this one runs the
  // router listens, whenever the keystroke came. It writes only when the address says something else than the query, so
  // the first render and a followed navigation write nothing.
  const queryString = menuQueryString(query);
  useEffect(() => {
    const inAddress = menuQueryString(readMenuQuery(new URLSearchParams(window.location.search), slugs));
    if (inAddress === queryString) return;
    written.current.push(queryString);
    window.history.replaceState(null, "", `${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`);
  }, [queryString, slugs]);

  // The sentinel after the grid loads the next chunk when it comes into view. It is watched again after each chunk, so
  // a screen that still shows the end of the grid goes on loading.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = sentinel.current;
    if (!hasMore || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown((n) => n + CHUNK);
      },
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, shown]);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-2.5 md:grid-cols-[1fr_220px_220px]">
        <label className={`${FIELD} col-span-2 md:col-span-1`}>
          <SearchIcon className="size-[18px] shrink-0" />
          <span className="sr-only">{t("searchLabel")}</span>
          <input
            type="search"
            value={query.q}
            onChange={(event) => change({ q: event.target.value })}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            className={FIELD_INPUT}
          />
        </label>
        <label className={FIELD}>
          <span className="sr-only shrink-0 text-[15px] sm:not-sr-only">{t("categoryLabel")}:</span>
          <select
            value={query.typ ?? ""}
            onChange={(event) => change({ typ: event.target.value || null })}
            className={FIELD_INPUT}
          >
            <option value="">{t("allCategories")}</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          <span className="sr-only shrink-0 text-[15px] sm:not-sr-only">{t("sortLabel")}:</span>
          <select
            value={query.razeni ?? ""}
            onChange={(event) => change({ razeni: (event.target.value || null) as MenuSort | null })}
            className={FIELD_INPUT}
          >
            <option value="">{t("sortRecommended")}</option>
            <option value="cena-vzestupne">{t("sortPriceUp")}</option>
            <option value="cena-sestupne">{t("sortPriceDown")}</option>
          </select>
        </label>
      </div>

      {found.length === 0 ? (
        <div role="status" className="py-12 text-center">
          <p className="mb-4 text-muted">{t("noMatch")}</p>
          <button
            type="button"
            onClick={() => change({ q: "", typ: null, razeni: null })}
            className="h-10 rounded-full border border-accent px-5 text-[15px] font-medium text-accent transition-colors duration-150 hover:bg-soft"
          >
            {t("clearFilters")}
          </button>
        </div>
      ) : (
        <ul data-testid="menu-grid" className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {found.slice(0, shown).map((item) => (
            <MenuCard key={item.id} item={item} cart={cart} locale={locale} bookableDays={bookableDays} />
          ))}
        </ul>
      )}

      {hasMore && (
        <>
          <div ref={sentinel} aria-hidden="true" />
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setShown((n) => n + CHUNK)}
              className="h-10 rounded-full border border-line bg-card px-5 text-[15px] font-medium transition-colors duration-150 hover:bg-soft"
            >
              {t("showMore")}
            </button>
          </div>
        </>
      )}
    </>
  );
}

function MenuCard({ item, cart, locale, bookableDays }: { item: MenuProduct; cart: CartState; locale: Locale; bookableDays: number }) {
  const t = useTranslations("Menu");
  return (
    <li className="flex flex-col overflow-hidden rounded-[14px] border border-line bg-card transition-colors duration-150 hover:border-muted/40">
      {item.photo ? <ProductPhoto src={item.photo} alt={item.name} /> : <div aria-hidden="true" className="aspect-[4/3] w-full bg-soft" />}
      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-soft-ink">{item.category.name}</p>
        <h3 className="font-serif text-lg font-semibold leading-tight">{item.name}</h3>
        <p className="line-clamp-2 flex-1 text-[13.5px] leading-snug text-muted">{item.description}</p>
        <p className="flex items-center gap-1.5 text-[13px] text-fresh">
          <ClockIcon className="size-3.5 shrink-0" />
          {item.earliest ?? t("unavailable", { days: bookableDays })}
        </p>
        <div className="mt-1.5 flex min-h-10 items-center justify-between gap-2">
          <p className="whitespace-nowrap text-base font-semibold">{formatPrice(item.priceMinor, locale)}</p>
          <CardAction item={item} cart={cart} />
        </div>
      </div>
    </li>
  );
}

/** "Přidat" for a Product that is not in the Cart, the stepper `− n +` for one that is, nothing for one that cannot be reserved. */
function CardAction({ item, cart }: { item: MenuProduct; cart: CartState }) {
  const t = useTranslations("Menu");
  const tCart = useTranslations("Cart");
  const pieces = productPieces(cart, item.id);

  if (pieces === 0) {
    if (!item.earliest) return null;
    return (
      <form action={addToCart}>
        <input type="hidden" name="product" value={item.id} />
        <button
          type="submit"
          aria-label={t("add")}
          className="h-10 rounded-full bg-accent px-5 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-accent-hover"
        >
          {t("addShort")}
        </button>
      </form>
    );
  }

  // "−" takes one piece from the last part that holds the Product: one fewer on its line, or the line goes at 1.
  const last = lastLineOf(cart, item.id);
  const takeOne =
    last && last.quantity > 1 ? { action: changeQuantity, quantity: last.quantity - 1 } : { action: removeLine, quantity: null };
  return (
    <div role="group" aria-label={`${item.name}, ${tCart("pieces", { count: pieces })}`} className="flex items-center overflow-hidden rounded-full border border-accent">
      <form action={takeOne.action}>
        <input type="hidden" name="cart" value={last?.cart ?? 0} />
        <input type="hidden" name="product" value={item.id} />
        {takeOne.quantity !== null && <input type="hidden" name="quantity" value={takeOne.quantity} />}
        <button type="submit" aria-label={tCart("decrease")} className={STEPPER_BUTTON}>
          −
        </button>
      </form>
      <span aria-hidden="true" className="min-w-7 text-center text-[15px] font-semibold">
        {pieces}
      </span>
      <form action={addToCart}>
        <input type="hidden" name="product" value={item.id} />
        <button type="submit" aria-label={tCart("increase")} className={STEPPER_BUTTON}>
          +
        </button>
      </form>
    </div>
  );
}
