import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { SettingsNav } from "@/components/settings-nav";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { BADGE, NUMBER_FIELD } from "@/components/staff-look";
import { instantLabel } from "@/i18n/instant";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupTimeLabel } from "@/i18n/pickup";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { resetDayStock, saveDayStock } from "@/schedule/actions";
import { COUNTER_STOCK_MAX } from "@/schedule/fields";
import { dayRuns } from "@/schedule/service";
import { requireStaff } from "@/staff/guard";
import { dayStockPath, parseDay } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – pult na jeden den", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function DayStockPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const asked = parseDay((await searchParams).den, today);
  // Only today and later days can be changed: an earlier day shows today.
  const day = asked < today ? today : asked;
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(dayStockPath(day));

  const t = await getTranslations("DayStock");
  const tSettings = await getTranslations("Settings");
  const runs = await dayRuns(getServices().db, day, LOCALE);

  const errors = {
    counterStock: t("errors.counterStock", { max: COUNTER_STOCK_MAX }),
    day: t("errors.day"),
    madeToOrder: t("errors.madeToOrder"),
    final: t("final"),
    notFound: tSettings("notFound"),
  };

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <SettingsNav current="day" />
        <p className="mb-2 text-ink">{t("hint")}</p>
        <p className="mb-4 text-ink">{t("lockedHint")}</p>

        <StaffDayNav day={day} today={today} path={dayStockPath} label={t("navigation")} first={today} />
        <form action={dayStockPath()} method="get" className="mb-6 flex flex-wrap items-end gap-2">
          <label>
            <span className="block font-semibold">{t("date")}</span>
            <input key={day} type="date" name="den" defaultValue={day} min={today} className="min-h-[46px] rounded-xl border border-line bg-card px-3 py-2" />
          </label>
          <button type="submit" className="min-h-12 rounded-xl border border-line px-5 py-2 font-semibold text-ink transition-colors duration-150 hover:bg-soft">
            {t("show")}
          </button>
        </form>

        {runs.length === 0 && <p>{t("empty")}</p>}

        {/* Another day is another list: what was typed for one day and not saved must not travel to the next. */}
        <ul key={day} className="space-y-3">
          {runs.map((run) => {
            const time = pickupTimeLabel(run.ovenTime);
            const identity = (
              <>
                <input type="hidden" name="product" value={run.productId} />
                <input type="hidden" name="date" value={day} />
                <input type="hidden" name="ovenTime" value={run.ovenTime} />
              </>
            );
            return (
              <li key={`${run.productId}-${run.ovenTime}`} className="rounded-xl border border-line bg-card p-4" data-testid="day-run">
                <h2 className="text-xl font-semibold">{t("run", { name: run.name, time })}</h2>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
                  <span>{run.locked ? t("locked") : t("cutoff", { when: instantLabel(run.cutoffAt, day) })}</span>
                  <span>{t("standard", { count: run.standard })}</span>
                  {run.overridden && <span className={BADGE}>{t("own")}</span>}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-x-3">
                  <ActionForm
                    action={saveDayStock}
                    errors={errors}
                    labels={{ submit: tSettings("save"), submitting: tSettings("saving"), saved: tSettings("saved") }}
                    className="flex flex-wrap items-end gap-x-3"
                  >
                    <fieldset key={run.counterStock}>
                      {identity}
                      <label className="block">
                        {t("stock")}
                        <span className="sr-only">{t("stockOf", { name: run.name, time })}</span>
                        <input type="text" inputMode="numeric" name="counterStock" defaultValue={run.counterStock} className={NUMBER_FIELD} />
                      </label>
                    </fieldset>
                  </ActionForm>
                  {/* A run past its Cutoff is final: it can be corrected, but not handed back to the Standard Schedule. */}
                  {run.overridden && !run.locked && (
                    <ActionForm action={resetDayStock} look="quiet" errors={errors} labels={{ submit: t("reset"), submitting: t("resetting") }}>
                      {identity}
                    </ActionForm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
