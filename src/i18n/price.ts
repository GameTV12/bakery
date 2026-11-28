import type { Locale } from "./locale";

/** Formats a price in haléře as CZK for the locale: 450 -> "4,50 Kč" (cs), 7900 -> "79 Kč". */
export function formatPrice(priceMinor: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "CZK",
    minimumFractionDigits: priceMinor % 100 === 0 ? 0 : 2,
  }).format(priceMinor / 100);
}
