import { getTranslations } from "next-intl/server";
import type { Pickup } from "@/lib/availability";
import type { Locale } from "./locale";
import { pickupDayLabel, pickupTimeLabel } from "./pickup";

/** For Server Components: formats a pickup as "dnes v 10:00" or "so 5. 12. v 9:00", relative to the Prague date `today`. */
export async function getPickupFormatter(locale: Locale, today: string) {
  const t = await getTranslations("Pickup");
  const words = { today: t("today"), tomorrow: t("tomorrow") };
  return {
    day: (date: string) => pickupDayLabel(date, today, locale, words),
    time: pickupTimeLabel,
    when: (pickup: Pickup) =>
      t("at", { day: pickupDayLabel(pickup.date, today, locale, words), time: pickupTimeLabel(pickup.time) }),
  };
}
