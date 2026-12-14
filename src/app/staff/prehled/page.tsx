import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { overview } from "@/bake-plan/overview";
import { StaffHeader } from "@/components/staff-header";
import { BADGE } from "@/components/staff-look";
import { instantLabel } from "@/i18n/instant";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupTimeLabel } from "@/i18n/pickup";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { aiUsagePath, overviewPath, shoppingListPath, unmetRequestsPath } from "@/staff/paths";

// The overview shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – přehled", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ nove?: string | string[] }> }) {
  const onlyNew = (await searchParams).nove === "1";
  const staff = await requireStaff(overviewPath(onlyNew));

  const t = await getTranslations("Overview");
  const tStaff = await getTranslations("Staff");
  const tStatus = await getTranslations("Reservation");
  const today = pragueDate(now());
  const format = await getPickupFormatter(LOCALE, today);
  const { days, since } = await overview(getServices().db, { onlyNew, locale: LOCALE });

  const filters = [
    { label: t("all"), href: overviewPath(false), current: !onlyNew },
    { label: t("onlyNew"), href: overviewPath(true), current: onlyNew },
  ];

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="overview" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <p className="mb-3 flex flex-wrap gap-x-6 gap-y-1">
          <Link href={shoppingListPath()} className="text-accent underline">
            {t("shoppingList")}
          </Link>
          <Link href={unmetRequestsPath()} className="text-accent underline">
            {t("unmetRequests")}
          </Link>
          <Link href={aiUsagePath()} className="text-accent underline">
            {t("aiUsage")}
          </Link>
        </p>

        <nav aria-label={t("filters")} className="mb-2 flex flex-wrap gap-2">
          {filters.map(({ label, href, current }) => (
            <Link
              key={href}
              href={href}
              aria-current={current ? "true" : undefined}
              className={`rounded-xl px-3 py-2 ${
                current ? "bg-accent font-semibold text-white" : "border border-line text-ink transition-colors duration-150 hover:bg-soft"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        {since && <p className="mb-6 text-muted">{t("since", { when: instantLabel(since, null) })}</p>}

        {days.length === 0 && <p>{onlyNew ? t("emptyNew") : t("empty")}</p>}

        <div className="space-y-8">
          {days.map((day) => (
            <section key={day.date} aria-labelledby={`day-${day.date}`} data-testid="overview-day">
              <h2 id={`day-${day.date}`} className="mb-2 text-xl font-semibold text-ink first-letter:uppercase">
                {format.day(day.date)}
              </h2>

              <table className="mb-3 w-full max-w-md border-collapse text-left">
                <caption className="sr-only">{t("products")}</caption>
                <tbody>
                  {day.products.map((p) => (
                    <tr key={p.productId} className="border-b border-line">
                      <td className="py-1 pr-3">
                        {p.name}
                        {p.madeToOrder && <span className="ml-2 text-sm text-muted">({t("madeToOrder").toLowerCase()})</span>}
                      </td>
                      <td className="py-1 text-right font-semibold">{tStaff("pieces", { count: p.pieces })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="space-y-2">
                {day.reservations.map((r) => (
                  <li
                    key={r.id}
                    data-testid="overview-reservation"
                    className={`rounded-xl border border-line p-3 ${r.big || r.madeToOrder ? "border-l-4 border-l-accent bg-soft" : "bg-card"}`}
                  >
                    <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span>
                        <strong className="text-lg">{pickupTimeLabel(r.pickupTime)}</strong>
                        {" · "}
                        <strong>{r.name}</strong>
                        {" · "}
                        {tStaff("code", { code: r.pickupCode })}
                      </span>
                      <span className="text-muted">{t("received", { when: instantLabel(r.createdAt, null) })}</span>
                    </p>
                    <p className="mt-1">
                      {r.items.map((item) => `${item.name}, ${tStaff("pieces", { count: item.quantity })}`).join(" · ")}
                    </p>
                    {(r.big || r.madeToOrder || r.status !== "confirmed") && (
                      <p className="mt-1 flex flex-wrap gap-2">
                        {r.status !== "confirmed" && <strong>{tStatus(STATUS_LABEL[r.status])}</strong>}
                        {r.madeToOrder && <span className={BADGE}>{t("madeToOrder")}</span>}
                        {r.big && <span className={BADGE}>{t("big")}</span>}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
