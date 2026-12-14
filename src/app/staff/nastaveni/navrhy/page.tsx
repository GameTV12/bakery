import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { SettingsNav } from "@/components/settings-nav";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { BADGE, NUMBER_FIELD } from "@/components/staff-look";
import { acceptSuggestion } from "@/end-of-day/actions";
import { isSuggestionDay, SUGGESTION_DAYS_AHEAD } from "@/end-of-day/fields";
import { suggestions } from "@/end-of-day/service";
import { MIN_RESULTS } from "@/end-of-day/suggestion";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { dayMonthLabel } from "@/i18n/long-date";
import { pickupTimeLabel } from "@/i18n/pickup";
import { addDays, isoWeekday, now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { COUNTER_STOCK_MAX } from "@/schedule/fields";
import { requireStaff } from "@/staff/guard";
import { parseDay, suggestionsPath } from "@/staff/paths";

// The suggestions show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – návrhy na pult", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function SuggestionsPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const tomorrow = addDays(today, 1);
  const last = addDays(today, SUGGESTION_DAYS_AHEAD);
  const asked = parseDay((await searchParams).den, tomorrow);
  // Suggestions are for tomorrow and the days up to a week from today: any other day shows tomorrow.
  const day = isSuggestionDay(asked, today) ? asked : tomorrow;
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(suggestionsPath(day));

  const t = await getTranslations("Suggestions");
  const tSettings = await getTranslations("Settings");
  const runs = await suggestions(getServices().db, day, LOCALE);

  const toAccept = runs.filter((run) => run.toAccept);
  const unchanged = runs.filter((run) => run.suggestion !== null && !run.toAccept);
  const tooLittle = runs.filter((run) => run.suggestion === null);

  const errors = {
    counterStock: t("errors.counterStock", { max: COUNTER_STOCK_MAX }),
    day: t("errors.day"),
    madeToOrder: t("errors.madeToOrder"),
    scope: t("errors.scope"),
    notFound: tSettings("notFound"),
  };

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <SettingsNav current="suggestions" />
        <p className="mb-4 text-ink">{t("hint")}</p>

        <StaffDayNav day={day} today={tomorrow} path={suggestionsPath} label={t("navigation")} first={tomorrow} last={last} homeLabel={t("tomorrow")} />
        <form action={suggestionsPath()} method="get" className="mb-6 flex flex-wrap items-end gap-2">
          <label>
            <span className="block font-semibold">{t("date")}</span>
            <input key={day} type="date" name="den" defaultValue={day} min={tomorrow} max={last} className="min-h-[46px] rounded-xl border border-line bg-card px-3 py-2" />
          </label>
          <button type="submit" className="min-h-12 rounded-xl border border-line px-5 py-2 font-semibold text-ink transition-colors duration-150 hover:bg-soft">
            {t("show")}
          </button>
        </form>

        {runs.length === 0 && <p>{t("empty")}</p>}
        {runs.length > 0 && toAccept.length === 0 && <p className="mb-4">{t("nothingToChange")}</p>}

        {/* Another day is another list: what was typed for one day and not saved must not travel to the next. */}
        <ul key={day} className="space-y-3">
          {toAccept.map((run) => {
            const time = pickupTimeLabel(run.ovenTime);
            return (
              <li key={`${run.productId}-${run.ovenTime}`} className="rounded-xl border border-line bg-card p-4" data-testid="suggestion">
                <h2 className="text-xl font-semibold">{t("run", { name: run.name, time })}</h2>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
                  <span>{t("current", { count: run.counterStock })}</span>
                  <span>{t("standard", { count: run.standard })}</span>
                  {run.overridden && <span className={BADGE}>{t("own")}</span>}
                </p>
                {run.locked && <p className="text-ink">{t("locked")}</p>}
                <p className="mt-2 font-semibold">{t("history")}</p>
                <ul className="mb-2 text-ink">
                  {run.history.map((entry) => (
                    <li key={entry.date}>
                      {entry.soldOutAt !== null
                        ? t("historySoldOut", { date: dayMonthLabel(entry.date), time: pickupTimeLabel(entry.soldOutAt) })
                        : t("historyLeftover", { date: dayMonthLabel(entry.date), left: entry.leftover ?? 0, count: entry.counterPieces })}
                    </li>
                  ))}
                </ul>
                <ActionForm
                  action={acceptSuggestion}
                  errors={errors}
                  labels={{ submit: t("accept"), submitting: t("accepting"), saved: t("accepted") }}
                  className="flex flex-wrap items-end gap-x-4"
                >
                  <fieldset key={`${run.counterStock}-${run.standard}-${run.suggestion}-${run.defaultScope}`} className="flex flex-wrap items-end gap-x-4">
                    <input type="hidden" name="product" value={run.productId} />
                    <input type="hidden" name="date" value={day} />
                    <input type="hidden" name="ovenTime" value={run.ovenTime} />
                    <label className="block">
                      {t("stock")}
                      <span className="sr-only">{t("stockOf", { name: run.name, time })}</span>
                      <input type="text" inputMode="numeric" name="counterStock" defaultValue={run.suggestion ?? ""} className={NUMBER_FIELD} />
                    </label>
                    <div role="radiogroup" aria-label={t("scope")} className="flex flex-col gap-1 py-1">
                      <label className="flex items-center gap-2">
                        <input type="radio" name="scope" value="weekday" defaultChecked={run.defaultScope === "weekday"} className="size-5" />
                        {t("everyWeekday", { weekday: isoWeekday(day) })}
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="radio" name="scope" value="day" defaultChecked={run.defaultScope === "day"} className="size-5" />
                        {t("onlyDay", { date: dayMonthLabel(day) })}
                      </label>
                    </div>
                  </fieldset>
                </ActionForm>
              </li>
            );
          })}
        </ul>

        {unchanged.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-1 text-lg font-semibold">{t("unchanged")}</h2>
            <ul className="text-ink">
              {unchanged.map((run) => (
                <li key={`${run.productId}-${run.ovenTime}`}>
                  {t("unchangedRun", { name: run.name, time: pickupTimeLabel(run.ovenTime), count: run.suggestion ?? run.counterStock })}
                </li>
              ))}
            </ul>
          </section>
        )}

        {tooLittle.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-1 text-lg font-semibold">{t("few")}</h2>
            <ul className="text-ink">
              {tooLittle.map((run) => (
                <li key={`${run.productId}-${run.ovenTime}`}>
                  {t("fewRun", { name: run.name, time: pickupTimeLabel(run.ovenTime), count: run.history.length, needed: MIN_RESULTS })}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
