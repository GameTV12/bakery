import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { pickupTimeLabel } from "@/i18n/pickup";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { now, pragueDate } from "@/lib/clock";
import { formatPhone } from "@/lib/phone";
import { getServices } from "@/lib/services";
import { type DeskReservation, listDay } from "@/reservations/desk";
import { isOpen } from "@/reservations/status";
import { statusTint } from "@/reservations/status-tint";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { StaffItems } from "@/components/staff-items";
import { requireStaff } from "@/staff/guard";
import { deskPath, parseDay } from "@/staff/paths";

// The desk shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – obsluha", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

const CHANNEL_LABEL = {
  web: "channelWeb",
  phone: "channelPhone",
} as const satisfies Record<DeskReservation["channel"], string>;

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const day = parseDay((await searchParams).den, today);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(deskPath(day));

  const t = await getTranslations("Desk");
  const tStaff = await getTranslations("Staff");
  const tStatus = await getTranslations("Reservation");
  const reservations = await listDay(getServices().db, day, LOCALE);
  const waiting = reservations.filter((r) => r.status === "pending");
  const others = reservations.filter((r) => r.status !== "pending");

  // A plain function, not a component: it is called while this page renders.
  function reservationCard(r: DeskReservation) {
    const tint = statusTint(r.status);
    return (
      <li key={r.id} data-testid="reservation" data-status={r.status} className={`rounded-xl border border-line p-4 ${tint.card}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-2xl font-bold text-ink">{pickupTimeLabel(r.pickupTime)}</p>
          <p>
            <strong data-testid="status" className={tint.label}>
              {tStatus(STATUS_LABEL[r.status])}
            </strong>
            <span className="text-muted">
              {" · "}
              {t(CHANNEL_LABEL[r.channel])}
              {" · "}
              {tStaff("code", { code: r.pickupCode })}
            </span>
          </p>
        </div>

        <p className="mt-1 text-lg font-semibold">{r.name}</p>
        <p>
          <a href={`tel:${r.phone}`} aria-label={tStaff("call", { name: r.name })} className="inline-block py-1 text-lg text-accent underline">
            {formatPhone(r.phone)}
          </a>
          {r.phoneVerifiedBy === "staff" && <span className="ml-2 text-sm text-muted">{t("phoneVerified")}</span>}
        </p>

        <div className="mt-2">
          <StaffItems reservation={r} />
        </div>
        {r.note && <p className="mt-2 text-ink">{tStaff("note", { note: r.note })}</p>}
        {r.paymentState !== "unpaid" && (
          <p className="mt-2 font-semibold" data-testid="payment">
            {t(r.paymentState === "paid" ? (r.paidBy === "bank_transfer" ? "paymentPaidTransfer" : "paymentPaid") : "paymentRefunded")}
          </p>
        )}
        {r.paymentState === "paid" && !isOpen(r.status) && (
          <>
            {r.paidBy === "bank_transfer" && r.refundDue && (
              <p className="mt-2 text-red-800" data-testid="refund-due">
                {t("refundDueTransfer")}
              </p>
            )}
            <form method="post" action={`/api/staff/reservations/${r.id}/refund`} className="mt-2">
              <button type="submit" className="rounded-xl border border-red-800 px-5 py-3 font-semibold text-red-800 transition-colors duration-150 hover:bg-red-50">
                {r.paidBy === "bank_transfer" ? t("refundTransfer") : t("refund")}
              </button>
            </form>
          </>
        )}
        {r.paymentState === "unpaid" && isOpen(r.status) && (
          // Demo only: stands for the Customer's bank. Same code as a real bank feed.
          <form method="post" action={`/api/staff/reservations/${r.id}/simulate-payment`} className="mt-2">
            <button type="submit" className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-soft">
              {t("simulatePayment")}
            </button>
          </form>
        )}

        {r.status === "pending" && (
          <div className="mt-3 flex gap-3">
            {/* Plain form posts: they work without JavaScript and the 303 sends the browser back to this day. */}
            <form method="post" action={`/api/staff/reservations/${r.id}/confirm`}>
              <button type="submit" className="rounded-xl bg-accent px-5 py-3 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover">
                {t("confirm")}
              </button>
            </form>
            <form method="post" action={`/api/staff/reservations/${r.id}/decline`}>
              <button type="submit" className="rounded-xl border border-red-800 px-5 py-3 font-semibold text-red-800 transition-colors duration-150 hover:bg-red-50">
                {t("decline")}
              </button>
            </form>
          </div>
        )}
      </li>
    );
  }

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="desk" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-1 font-serif text-3xl font-semibold">{t("title")}</h1>
        <StaffDayNav day={day} today={today} path={deskPath} label={t("title")} />

        {reservations.length === 0 && <p>{t("empty")}</p>}

        {waiting.length > 0 && (
          <section aria-labelledby="waiting" className="mb-8">
            <h2 id="waiting" className="text-xl font-semibold text-red-800">
              {t("waiting")} ({waiting.length})
            </h2>
            <p className="mb-3 text-ink">{t("waitingHint")}</p>
            <ul className="space-y-3">
              {waiting.map((r) => (
                reservationCard(r)
              ))}
            </ul>
          </section>
        )}

        {others.length > 0 && (
          <section aria-labelledby="others">
            <h2 id="others" className="mb-3 text-xl font-semibold text-ink">
              {t("others")} ({others.length})
            </h2>
            <ul className="space-y-3">
              {others.map((r) => (
                reservationCard(r)
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
