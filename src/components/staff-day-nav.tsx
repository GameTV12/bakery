import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { longDateLabel } from "@/i18n/long-date";
import { addDays } from "@/lib/clock";

const NAV_LINK = "rounded-xl border border-line px-3 py-2 text-ink transition-colors duration-150 hover:bg-soft";

/**
 * The day of a Staff screen that works by day (the desk, the packing list): the day in words and the
 * previous / today / next links and a date picker. `path` builds the screen's own URL for a day (`deskPath`,
 * `packingPath`); without a day it is today's. `first` and `last` bound the days a screen has.
 */
export async function StaffDayNav({
  day,
  today,
  path,
  label,
  first,
  last,
  homeLabel,
}: {
  day: string;
  today: string;
  path: (day?: string) => string;
  /** The aria-label of the links. */
  label: string;
  /** The earliest day of the screen: no link to the day before it. */
  first?: string;
  /** The latest day of the screen: no link to the day after it. */
  last?: string;
  /** The text of the link back to the default day (`today`), when it is not "Today". */
  homeLabel?: string;
}) {
  const t = await getTranslations("Staff");
  return (
    <>
      <p className="mb-3 text-xl first-letter:uppercase" data-testid="day">
        {longDateLabel(day)}
      </p>
      <div className="mb-6 flex flex-wrap items-end gap-x-2 gap-y-3" data-testid="day-nav">
        <nav aria-label={label} className="flex flex-wrap gap-2">
          {!(first !== undefined && day <= first) && (
            <Link href={path(addDays(day, -1))} className={NAV_LINK}>
              ← {t("previousDay")}
            </Link>
          )}
          {day !== today && (
            <Link href={path()} className={NAV_LINK}>
              {homeLabel ?? t("today")}
            </Link>
          )}
          {!(last !== undefined && day >= last) && (
            <Link href={path(addDays(day, 1))} className={NAV_LINK}>
              {t("nextDay")} →
            </Link>
          )}
        </nav>
        {/* A plain GET form: it works without JavaScript. A day out of range is handled by the screen, as with a link. */}
        <form action={path()} method="get" className="flex items-end gap-2">
          <label>
            <span className="block font-semibold">{t("date")}</span>
            <input key={day} type="date" name="den" defaultValue={day} min={first} max={last} className="min-h-[46px] rounded-xl border border-line bg-card px-3 py-2" />
          </label>
          <button type="submit" className="min-h-12 rounded-xl border border-line px-5 py-2 font-semibold text-ink transition-colors duration-150 hover:bg-soft">
            {t("show")}
          </button>
        </form>
      </div>
    </>
  );
}
