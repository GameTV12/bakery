import { getTranslations } from "next-intl/server";
import { pickupTimeLabel } from "@/i18n/pickup";
import { weekdaysLabel } from "@/i18n/weekday";
import type { ScheduleRun } from "@/schedule/service";

/** One Bake Run of the Standard Schedule in a line: "6:00 · denně · uzávěrka 12 h předem · na pult 120 ks". */
export async function RunLine({ run, madeToOrder }: { run: ScheduleRun; madeToOrder: boolean }) {
  const t = await getTranslations("Schedule");
  return t(madeToOrder ? "runMadeToOrder" : "run", {
    time: pickupTimeLabel(run.ovenTime),
    days: weekdaysLabel(run.weekdays, { daily: t("daily") }),
    hours: run.cutoffHours,
    count: run.counterStock,
  });
}
