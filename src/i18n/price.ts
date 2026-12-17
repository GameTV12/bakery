import type { Locale } from "./locale";

/** A formatter is costly to build and is needed for every card and cart line on every render: one per locale and number of decimals. */
const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(locale: Locale, fractionDigits: 0 | 2): Intl.NumberFormat {
  const key = `${locale}:${fractionDigits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: "currency", currency: "CZK", minimumFractionDigits: fractionDigits });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Formats a price in haléře as CZK for the locale: 450 -> "4,50 Kč" (cs), 7900 -> "79 Kč". */
export function formatPrice(priceMinor: number, locale: Locale): string {
  return formatterFor(locale, priceMinor % 100 === 0 ? 0 : 2).format(priceMinor / 100);
}
