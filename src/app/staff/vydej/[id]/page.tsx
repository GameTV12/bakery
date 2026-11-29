import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { StaffHeader } from "@/components/staff-header";
import { StaffItems } from "@/components/staff-items";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { formatPrice } from "@/i18n/price";
import { PAYMENT_LABEL, STATUS_LABEL } from "@/i18n/reservation-status";
import { now, pragueDate } from "@/lib/clock";
import { formatPhone } from "@/lib/phone";
import { getServices } from "@/lib/services";
import { getCounterReservation } from "@/reservations/counter";
import { isOpen } from "@/reservations/status";
import { requireStaff } from "@/staff/guard";
import { counterPath, parseReservationId, pickupViewPath } from "@/staff/paths";

// The pickup view shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – vydání", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function PickupViewPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseReservationId((await params).id);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(id === null ? counterPath() : pickupViewPath(id));
  if (id === null) notFound();

  const r = await getCounterReservation(getServices().db, id, LOCALE);
  if (!r) notFound();

  const t = await getTranslations("PickupView");
  const tStaff = await getTranslations("Staff");
  const tStatus = await getTranslations("Reservation");
  const today = pragueDate(now());
  const format = await getPickupFormatter(LOCALE, today);
  const dayLong = new Intl.DateTimeFormat(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC", // a calendar date, not an instant
  }).format(new Date(`${r.pickupDate}T12:00:00Z`));

  // The view's status is derived, so a No-show is "no_show" and is not open: open here means it can be handed over.
  const canHandOver = isOpen(r.status);
  const row = "flex flex-wrap justify-between gap-x-4 py-2";

  return (
    <>
      <StaffHeader name={staff.name} current="counter" />

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <h1 className="mb-4 text-3xl font-bold">{t("title")}</h1>

        <article className="rounded-lg bg-white p-4 shadow-sm">
          <p className="text-4xl font-bold text-amber-900" data-testid="code">
            {r.pickupCode}
          </p>
          <p className="mt-1 text-2xl font-semibold" data-testid="name">
            {r.name}
          </p>
          <p>
            <a href={`tel:${r.phone}`} aria-label={tStaff("call", { name: r.name })} className="inline-block py-1 text-lg text-amber-900 underline">
              {formatPhone(r.phone)}
            </a>
          </p>

          <dl className="mt-2 divide-y divide-stone-100 border-t border-stone-200">
            <div className={row}>
              <dt className="text-stone-600">{t("pickup")}</dt>
              <dd data-testid="pickup" className="text-lg font-semibold">
                {format.day(r.pickupDate)} {format.time(r.pickupTime)}
              </dd>
            </div>
            <div className={row}>
              <dt className="text-stone-600">{t("status")}</dt>
              <dd data-testid="status" className="text-lg font-semibold">
                {tStatus(STATUS_LABEL[r.status])}
              </dd>
            </div>
            <div className={row}>
              <dt className="text-stone-600">{t("payment")}</dt>
              <dd data-testid="payment" className="text-right">
                {t(PAYMENT_LABEL[r.paymentState], { total: formatPrice(r.totalMinor, LOCALE) })}
              </dd>
            </div>
          </dl>

          {r.pickupDate !== today && (
            <p role="alert" data-testid="not-today" className="my-3 rounded bg-red-50 px-3 py-2 font-semibold text-red-800">
              {t("notToday", { day: dayLong })}
            </p>
          )}

          <h2 className="mt-3 mb-1 font-semibold text-amber-900">{t("items")}</h2>
          <StaffItems reservation={r} />

          {r.note && (
            <p className="mt-3 rounded bg-amber-50 px-3 py-2" data-testid="note">
              <strong>{t("note")}:</strong> {r.note}
            </p>
          )}
        </article>

        <div className="mt-4 space-y-3">
          {r.status === "pending" && <p className="text-stone-700">{t("pendingHint")}</p>}
          {r.status === "cancelled" && <p className="text-stone-700">{t("cancelledInfo")}</p>}
          {r.status === "no_show" && <p className="text-stone-700">{t("noShowInfo")}</p>}
          {r.status === "picked_up" && <p className="text-stone-700">{t("pickedUpInfo")}</p>}

          {canHandOver && (
            // A plain form post: it works without JavaScript, and the 303 brings the browser back to this view.
            <form method="post" action={`/api/staff/reservations/${r.id}/pickup`}>
              <button type="submit" className="w-full rounded bg-amber-800 px-5 py-4 text-xl font-semibold text-white hover:bg-amber-900">
                {t("handOver")}
              </button>
            </form>
          )}

          <Link href={counterPath()} className="inline-block rounded border border-amber-800 px-5 py-3 font-semibold text-amber-900 hover:bg-amber-100">
            {r.status === "picked_up" ? t("next") : t("back")}
          </Link>
        </div>
      </main>
    </>
  );
}
