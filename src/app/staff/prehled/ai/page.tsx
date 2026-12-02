import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StaffHeader } from "@/components/staff-header";
import { dayMonthLabel } from "@/i18n/long-date";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { aiUsage, type UsageTotals } from "@/insights/usage";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { aiUsagePath, overviewPath } from "@/staff/paths";

// The page shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – využití AI", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;
const DAYS = 30;

const COUNT = new Intl.NumberFormat(LOCALE);
const COST = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const cost = (usd: number | null) => (usd === null ? "—" : COST.format(usd));

const NUMBER_CELL = "py-1 pr-3 text-right whitespace-nowrap";

/** The cells of a row, after the ones that name it. */
function Figures({ row }: { row: UsageTotals }) {
  return (
    <>
      <td className={NUMBER_CELL}>{COUNT.format(row.calls)}</td>
      <td className={NUMBER_CELL}>{COUNT.format(row.failed)}</td>
      <td className={NUMBER_CELL}>{COUNT.format(row.inputTokens)}</td>
      <td className={NUMBER_CELL}>{COUNT.format(row.outputTokens)}</td>
      <td className={NUMBER_CELL}>{COUNT.format(row.avgLatencyMs)}</td>
      <td className="py-1 text-right whitespace-nowrap">{cost(row.costUsd)}</td>
    </>
  );
}

type Labels = Record<"calls" | "failed" | "tokensIn" | "tokensOut" | "latency" | "cost", string>;

/** The heads of the figures, after the ones that name the row. */
function FigureHeads({ labels }: { labels: Labels }) {
  return (
    <>
      <th className="py-1 pr-3 text-right">{labels.calls}</th>
      <th className="py-1 pr-3 text-right">{labels.failed}</th>
      <th className="py-1 pr-3 text-right">{labels.tokensIn}</th>
      <th className="py-1 pr-3 text-right">{labels.tokensOut}</th>
      <th className="py-1 pr-3 text-right">{labels.latency}</th>
      <th className="py-1 text-right">{labels.cost}</th>
    </>
  );
}

export default async function AiUsagePage() {
  const staff = await requireStaff(aiUsagePath());

  const t = await getTranslations("AiUsage");
  const usage = await aiUsage(getServices().db, { days: DAYS });
  const labels: Labels = {
    calls: t("calls"),
    failed: t("failed"),
    tokensIn: t("tokensIn"),
    tokensOut: t("tokensOut"),
    latency: t("latency"),
    cost: t("cost"),
  };

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="overview" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <h1 className="mb-3 text-3xl font-bold">{t("title")}</h1>
        <p className="mb-4 text-stone-700">{t("hint")}</p>

        {usage.days.length === 0 ? (
          <p data-testid="usage-empty">{t("empty")}</p>
        ) : (
          <>
            <h2 className="mb-2 text-2xl font-semibold">{t("perModel")}</h2>
            <div className="mb-6 overflow-x-auto">
              <table className="w-full border-collapse text-left" data-testid="usage-models">
                <thead>
                  <tr className="border-b border-stone-300">
                    <th className="py-1 pr-3">{t("model")}</th>
                    <FigureHeads labels={labels} />
                  </tr>
                </thead>
                <tbody>
                  {usage.models.map((row) => (
                    <tr key={row.model} className="border-b border-stone-200">
                      <td className="py-1 pr-3">{row.model}</td>
                      <Figures row={row} />
                    </tr>
                  ))}
                  <tr className="font-semibold" data-testid="usage-total">
                    <td className="py-1 pr-3">{t("total")}</td>
                    <Figures row={usage.total} />
                  </tr>
                </tbody>
              </table>
            </div>

            <h2 className="mb-2 text-2xl font-semibold">{t("perDay")}</h2>
            <div className="mb-6 overflow-x-auto">
              <table className="w-full border-collapse text-left" data-testid="usage-days">
                <thead>
                  <tr className="border-b border-stone-300">
                    <th className="py-1 pr-3">{t("date")}</th>
                    <th className="py-1 pr-3">{t("model")}</th>
                    <FigureHeads labels={labels} />
                  </tr>
                </thead>
                <tbody>
                  {usage.days.map((row) => (
                    <tr key={`${row.date}-${row.model}`} className="border-b border-stone-200">
                      <td className="py-1 pr-3 whitespace-nowrap">{dayMonthLabel(row.date, LOCALE)}</td>
                      <td className="py-1 pr-3">{row.model}</td>
                      <Figures row={row} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <p className="mt-6">
          <Link href={overviewPath()} className="text-amber-900 underline">
            {t("overview")}
          </Link>
        </p>
      </main>
    </>
  );
}
