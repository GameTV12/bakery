import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/print-button";
import { StaffHeader } from "@/components/staff-header";
import { NUMBER_FIELD } from "@/components/staff-look";
import { dayMonthLabel } from "@/i18n/long-date";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { addDays, now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { SHOPPING_DAYS_MAX, parseShoppingDays } from "@/recipes/fields";
import { shoppingList } from "@/recipes/service";
import { formatAmount } from "@/recipes/shopping";
import { requireStaff } from "@/staff/guard";
import { overviewPath, shoppingListPath } from "@/staff/paths";

// The Shopping List shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – nákupní seznam", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function ShoppingListPage({ searchParams }: { searchParams: Promise<{ dni?: string | string[] }> }) {
  // Anything that is not a number of days from 1 to 13 shows the default.
  const days = parseShoppingDays((await searchParams).dni);
  const staff = await requireStaff(shoppingListPath(days));

  const t = await getTranslations("Shopping");
  const tStaff = await getTranslations("Staff");
  // Tomorrow on: today's baking is already bought for.
  const from = addDays(pragueDate(now()), 1);
  const to = addDays(from, days - 1);
  const list = await shoppingList(getServices().db, { from, days, locale: LOCALE });

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="overview" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <p className="mb-4 text-ink">{t("hint")}</p>

        <form method="get" action={shoppingListPath()} className="mb-2 flex flex-wrap items-end gap-3 print:hidden">
          <label className="block">
            {t("days")}
            <input type="number" name="dni" min={1} max={SHOPPING_DAYS_MAX} step={1} defaultValue={days} className={NUMBER_FIELD} />
          </label>
          <button type="submit" className="min-h-12 rounded-xl bg-accent px-5 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover">
            {t("show")}
          </button>
        </form>
        <p className="mb-4 text-xl" data-testid="range">
          {t("range", { from: dayMonthLabel(from, LOCALE), to: dayMonthLabel(to, LOCALE) })}
        </p>

        {list.pieces.length === 0 ? (
          <p>{t("empty")}</p>
        ) : (
          <>
            <h2 className="mb-2 text-2xl font-semibold">{t("ingredients")}</h2>
            <table className="mb-3 w-full max-w-md border-collapse text-left" data-testid="shopping-lines">
              <thead className="sr-only">
                <tr>
                  <th>{t("ingredient")}</th>
                  <th>{t("amount")}</th>
                </tr>
              </thead>
              <tbody>
                {list.lines.map((line) => (
                  <tr key={`${line.name}-${line.unit}`} className="border-b border-line">
                    <td className="py-1 pr-3">{line.name}</td>
                    <td className="py-1 text-right font-semibold">{formatAmount(line.amount, line.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.withoutRecipe.length > 0 && (
              <p className="mb-6 rounded-xl bg-soft px-4 py-3 text-soft-ink" data-testid="without-recipe">
                {t("withoutRecipe", { names: list.withoutRecipe.join(", ") })}
              </p>
            )}

            <h2 className="mb-2 mt-6 text-2xl font-semibold">{t("pieces")}</h2>
            <table className="mb-6 w-full max-w-md border-collapse text-left">
              <tbody>
                {list.pieces.map((product) => (
                  <tr key={product.name} className="border-b border-line">
                    <td className="py-1 pr-3">{product.name}</td>
                    <td className="py-1 text-right">{tStaff("pieces", { count: product.pieces })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PrintButton label={t("print")} />
          </>
        )}

        <p className="mt-6 print:hidden">
          <Link href={overviewPath()} className="text-accent underline">
            {t("overview")}
          </Link>
        </p>
      </main>
    </>
  );
}
