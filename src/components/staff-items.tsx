import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import type { DeskReservation } from "@/reservations/desk";

/** The items of a Reservation with their prices and the total, the way the Staff screens show them. */
export async function StaffItems({ reservation }: { reservation: Pick<DeskReservation, "items" | "totalMinor"> }) {
  const t = await getTranslations("Staff");
  return (
    <>
      <ul className="divide-y divide-stone-100">
        {reservation.items.map((item) => (
          <li key={item.productId} className="flex justify-between gap-2 py-1">
            <span>
              {item.name}, {t("pieces", { count: item.quantity })}
            </span>
            <span>{formatPrice(item.unitPriceMinor * item.quantity, DEFAULT_LOCALE)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex justify-between border-t border-stone-200 pt-1 font-semibold">
        <span>{t("total")}</span>
        <span data-testid="total">{formatPrice(reservation.totalMinor, DEFAULT_LOCALE)}</span>
      </p>
    </>
  );
}
