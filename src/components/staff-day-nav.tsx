import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { addDays } from "@/lib/clock";

const NAV_LINK = "rounded border border-amber-800 px-3 py-2 text-amber-900 hover:bg-amber-100";

/**
 * The day of a Staff screen that works by day (the desk, the packing list): the day in words and the
 * previous / today / next links. `path` builds the screen's own URL for a day (`deskPath`,
 * `packingPath`); without a day it is today's.
 */
export async function StaffDayNav({
  day,
  today,
  path,
  label,
}: {
  day: string;
  today: string;
  path: (day?: string) => string;
  /** The aria-label of the links. */
  label: string;
}) {
  const t = await getTranslations("Staff");
  const dayLabel = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC", // a calendar date, not an instant
  }).format(new Date(`${day}T12:00:00Z`));

  return (
    <>
      <p className="mb-3 text-xl first-letter:uppercase" data-testid="day">
        {dayLabel}
      </p>
      <nav aria-label={label} className="mb-6 flex flex-wrap gap-2">
        <Link href={path(addDays(day, -1))} className={NAV_LINK}>
          ← {t("previousDay")}
        </Link>
        {day !== today && (
          <Link href={path()} className={NAV_LINK}>
            {t("today")}
          </Link>
        )}
        <Link href={path(addDays(day, 1))} className={NAV_LINK}>
          {t("nextDay")} →
        </Link>
      </nav>
    </>
  );
}
