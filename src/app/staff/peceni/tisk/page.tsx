import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { bakePlan } from "@/bake-plan/service";
import { PrintButton } from "@/components/print-button";
import { instantLabel } from "@/i18n/instant";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { longDateLabel } from "@/i18n/long-date";
import { pickupTimeLabel } from "@/i18n/pickup";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { parseDay, planPath, planPrintPath } from "@/staff/paths";
import { STAFF_ROLES } from "@/staff/roles";

// Live data for the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – plán pečení k tisku", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

/**
 * The Bake Plan of a day as one compact table that fits an A4 page for the kitchen wall. It only reads
 * the plan: it neither shows nor records "new since your last visit".
 */
export default async function BakePlanPrintPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const at = now();
  const day = parseDay((await searchParams).den, pragueDate(at));
  await requireStaff(planPrintPath(day), STAFF_ROLES);

  const t = await getTranslations("BakePlanPrint");
  const tPlan = await getTranslations("BakePlan");
  const plan = await bakePlan(getServices().db, day, { locale: LOCALE });
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4 text-[11px] leading-tight print:max-w-none print:bg-white print:p-0 print:text-black">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif text-base font-semibold">{t("title", { day: longDateLabel(day) })}</h1>
        <p>{t("asOf", { when: instantLabel(at, null) })}</p>
      </div>

      <div className="mb-3 flex gap-3 print:hidden">
        <PrintButton label={t("print")} />
        <Link href={planPath(day)} className="rounded-xl border border-line px-4 py-2 text-ink transition-colors duration-150 hover:bg-soft">
          {t("back")}
        </Link>
      </div>

      {plan.runs.length === 0 ? (
        <p>{tPlan("empty")}</p>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-ink print:border-black">
              <th className="px-1 py-0.5">{t("time")}</th>
              <th className="px-1 py-0.5">{t("product")}</th>
              <th className="px-1 py-0.5 text-right">{t("total")}</th>
              <th className="px-1 py-0.5 text-right">{t("counter")}</th>
              <th className="px-1 py-0.5 text-right">{t("reserved")}</th>
              <th className="px-1 py-0.5">{t("cutoff")}</th>
            </tr>
          </thead>
          <tbody>
            {plan.runs.map((run) => (
              <tr key={`${run.productId}-${run.ovenTime}`} className="border-b border-line print:border-black">
                <td className="px-1 py-0.5 font-semibold">{pickupTimeLabel(run.ovenTime)}</td>
                <td className="px-1 py-0.5">{run.name}</td>
                <td className="px-1 py-0.5 text-right font-bold">{run.total}</td>
                <td className="px-1 py-0.5 text-right">{run.counter}</td>
                <td className="px-1 py-0.5 text-right">{run.reserved}</td>
                <td className="px-1 py-0.5">{run.locked ? t("locked") : instantLabel(run.cutoffAt, day)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
