import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { NUMBER_FIELD } from "@/components/staff-look";
import { EVENING_DAYS_BACK, isEveningDay } from "@/end-of-day/fields";
import { saveRunResult } from "@/end-of-day/actions";
import { eveningRuns } from "@/end-of-day/service";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupTimeLabel } from "@/i18n/pickup";
import { addDays, now, pragueDate, sellingStart } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { loadSettings } from "@/settings/service";
import { requireStaff } from "@/staff/guard";
import { eveningPath, parseDay } from "@/staff/paths";

// The evening form shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – večer", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function EveningPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const first = addDays(today, -EVENING_DAYS_BACK);
  const asked = parseDay((await searchParams).den, today);
  // Only today and the week before can be recorded: any other day shows today.
  const day = isEveningDay(asked, today) ? asked : today;
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(eveningPath(day));

  const t = await getTranslations("Evening");
  const tSettings = await getTranslations("Settings");
  const { db } = getServices();
  const runs = await eveningRuns(db, day, LOCALE);
  const { opensAt, closesAt } = await loadSettings(db);

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="evening" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <p className="mb-2 text-ink">{t("hint")}</p>
        <p className="mb-4 text-ink">{t("pickupHint")}</p>

        <StaffDayNav day={day} today={today} path={eveningPath} label={t("navigation")} first={first} last={today} />

        {runs.length === 0 && <p>{t("empty")}</p>}

        {/* Another day is another list: what was typed for one day and not saved must not travel to the next. */}
        <ul key={day} className="space-y-3">
          {runs.map((run) => {
            const time = pickupTimeLabel(run.ovenTime);
            const from = sellingStart(run.ovenTime, opensAt);
            const errors = {
              empty: t("errors.empty"),
              both: t("errors.both"),
              leftover: t("errors.leftover", { max: run.counterPieces }),
              soldOutAt: t("errors.soldOutAt", { from: pickupTimeLabel(from), to: pickupTimeLabel(closesAt) }),
              day: t("errors.day"),
              notFound: tSettings("notFound"),
            };
            const { result } = run;
            return (
              <li key={`${run.productId}-${run.ovenTime}`} className="rounded-xl border border-line bg-card p-4" data-testid="evening-run">
                <h2 className="text-xl font-semibold">{t("run", { name: run.name, time })}</h2>
                <p className="text-ink">{t("counter", { count: run.counterPieces })}</p>
                {result && (
                  <p className="font-semibold text-green-800" data-testid="recorded">
                    {result.soldOutAt !== null
                      ? t("recordedSoldOut", { time: pickupTimeLabel(result.soldOutAt) })
                      : t("recordedLeftover", { left: result.leftover ?? 0, count: run.counterPieces })}
                  </p>
                )}
                <ActionForm
                  action={saveRunResult}
                  errors={errors}
                  labels={{ submit: t("submit"), submitting: t("submitting"), saved: t("saved") }}
                  className="mt-2 flex flex-wrap items-end gap-x-3"
                >
                  {/* A new key after a save: the boxes start empty again, the card above says what is stored. */}
                  <fieldset key={`${result?.leftover}-${result?.soldOutAt}`} className="flex flex-wrap items-end gap-x-3">
                    <input type="hidden" name="product" value={run.productId} />
                    <input type="hidden" name="date" value={day} />
                    <input type="hidden" name="ovenTime" value={run.ovenTime} />
                    <label className="block">
                      {t("leftover")}
                      <input type="text" inputMode="numeric" name="leftover" className={NUMBER_FIELD} />
                    </label>
                    <label className="block">
                      {t("soldOut")}
                      <input type="time" name="soldOutAt" className={NUMBER_FIELD} />
                    </label>
                  </fieldset>
                </ActionForm>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
