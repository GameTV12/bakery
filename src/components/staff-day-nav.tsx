import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { longDateLabel } from "@/i18n/long-date";
import { addDays } from "@/lib/clock";

const NAV_LINK = "rounded border border-amber-800 px-3 py-2 text-amber-900 hover:bg-amber-100";

/**
 * The day of a Staff screen that works by day (the desk, the packing list): the day in words and the
 * previous / today / next links. `path` builds the screen's own URL for a day (`deskPath`,
 * `packingPath`); without a day it is today's. With `noPast` there is no link to the day before today.
 */
export async function StaffDayNav({
  day,
  today,
  path,
  label,
  noPast = false,
}: {
  day: string;
  today: string;
  path: (day?: string) => string;
  /** The aria-label of the links. */
  label: string;
  noPast?: boolean;
}) {
  const t = await getTranslations("Staff");
  return (
    <>
      <p className="mb-3 text-xl first-letter:uppercase" data-testid="day">
        {longDateLabel(day)}
      </p>
      <nav aria-label={label} className="mb-6 flex flex-wrap gap-2">
        {!(noPast && day === today) && (
          <Link href={path(addDays(day, -1))} className={NAV_LINK}>
            ← {t("previousDay")}
          </Link>
        )}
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
