import { getTranslations } from "next-intl/server";
import type { Locale } from "./locale";
import { pickupFormatter } from "./pickup";

/** For Server Components: formats a pickup as "dnes v 10:00" or "so 5. 12. v 9:00", relative to the Prague date `today`. */
export async function getPickupFormatter(locale: Locale, today: string) {
  return pickupFormatter(await getTranslations("Pickup"), locale, today);
}
