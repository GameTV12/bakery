import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { now, pragueDate } from "@/lib/clock";
import { formatPhone } from "@/lib/phone";
import type { DeskReservation } from "@/reservations/desk";
import { deskPath, phoneEntryPath } from "@/staff/paths";
import { StaffItems } from "./staff-items";

/**
 * The Reservation that Staff have just created, on top of the phone entry screen: the Pickup Code in large type (Staff read
 * it out to the caller), the status, the pickup and the items, a link to the desk of its day and "Další hovor". The banner
 * stays on top while the next call is typed in, so the code can be read out again; "Další hovor" takes it away.
 */
export async function PhoneCreated({ reservation: r }: { reservation: DeskReservation }) {
  const t = await getTranslations("PhoneEntry");
  const tStatus = await getTranslations("Reservation");
  const format = await getPickupFormatter(DEFAULT_LOCALE, pragueDate(now()));

  return (
    <section role="status" data-testid="created" className="mb-6 rounded-xl border-2 border-green-800 bg-card p-4">
      <h2 className="text-2xl font-bold text-green-900">{t("createdTitle", { code: r.pickupCode })}</h2>
      <p className="mt-1 text-5xl font-bold tracking-wide text-ink" data-testid="code" aria-hidden="true">
        {r.pickupCode}
      </p>
      <p className="mt-2 text-lg">
        <strong data-testid="status">{tStatus(STATUS_LABEL[r.status])}</strong>
        {" · "}
        {r.name}
        {" · "}
        {t("createdPhone", { phone: formatPhone(r.phone) })}
      </p>
      <p className="text-lg font-semibold">{t("createdPickup", { when: format.when({ date: r.pickupDate, time: r.pickupTime }) })}</p>
      <div className="mt-3">
        <StaffItems reservation={r} />
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link
          href={deskPath(r.pickupDate)}
          className="inline-block min-h-12 rounded-xl border border-line px-5 py-3 font-semibold text-ink transition-colors duration-150 hover:bg-soft"
        >
          {t("showInDesk")}
        </Link>
        <Link
          href={phoneEntryPath()}
          className="inline-block min-h-12 rounded-xl border border-line px-5 py-3 font-semibold text-ink transition-colors duration-150 hover:bg-soft"
        >
          {t("nextCall")}
        </Link>
      </div>
    </section>
  );
}
