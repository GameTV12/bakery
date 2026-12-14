import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { bakePlan } from "@/bake-plan/service";
import { lastPlanVisit } from "@/bake-plan/visits";
import { PlanSeen } from "@/components/plan-seen";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { instantLabel } from "@/i18n/instant";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupTimeLabel } from "@/i18n/pickup";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { parseDay, planPath, planPrintPath } from "@/staff/paths";
import { STAFF_ROLES } from "@/staff/roles";

// The plan shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – plán pečení", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

// The visit is recorded by a Server Action after the page has loaded (`PlanSeen`), not while rendering: a render must not write.
export default async function BakePlanPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const day = parseDay((await searchParams).den, today);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(planPath(day), STAFF_ROLES);

  const t = await getTranslations("BakePlan");
  // The instant before anything is read: Reservations made while the page loads count as new next time.
  const seenAt = now();
  const db = getServices().db;
  const since = await lastPlanVisit(db, staff.id, day);
  const plan = await bakePlan(db, day, { locale: LOCALE, since });
  const { changes } = plan;
  const sinceLabel = changes ? instantLabel(changes.since, today) : "";

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="plan" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-1 font-serif text-3xl font-semibold">{t("title")}</h1>
        <StaffDayNav day={day} today={today} path={planPath} label={t("title")} />
        <p className="mb-4">
          <Link href={planPrintPath(day)} className="text-accent underline">
            {t("print")}
          </Link>
        </p>

        {changes && (
          <p data-testid="changes" className="mb-4 rounded-xl border border-line bg-card px-4 py-3">
            {changes.newReservations > 0 ? (
              <strong>{t("changes", { count: changes.newReservations, since: sinceLabel })}</strong>
            ) : changes.cancelledReservations > 0 ? (
              t("onlyCancelled", { since: sinceLabel, count: changes.cancelledReservations })
            ) : (
              t("nothingChanged", { since: sinceLabel })
            )}
            {changes.newReservations > 0 &&
              changes.cancelledReservations > 0 &&
              t("cancelled", { count: changes.cancelledReservations })}
          </p>
        )}

        {plan.runs.length === 0 && <p>{t("empty")}</p>}

        <ul className="space-y-2">
          {plan.runs.map((run) => (
            <li
              key={`${run.productId}-${run.ovenTime}`}
              data-testid="bake-run"
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl border border-line bg-card p-3"
            >
              <span className="text-lg font-semibold">
                {t("run", {
                  name: run.name,
                  time: pickupTimeLabel(run.ovenTime),
                  total: run.total,
                  counter: run.counter,
                  reserved: run.reserved,
                })}
              </span>
              <span className="flex flex-wrap items-baseline gap-2">
                {run.newPieces > 0 && (
                  <span className="rounded-full bg-soft px-2.5 py-0.5 text-sm font-semibold text-soft-ink">
                    {t("newPieces", { count: run.newPieces })}
                  </span>
                )}
                {run.locked ? (
                  <strong>{t("locked")}</strong>
                ) : (
                  <span className="text-muted">{t("cutoff", { time: instantLabel(run.cutoffAt, day) })}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <PlanSeen day={day} seenAt={seenAt.toISOString()} />
      </main>
    </>
  );
}
