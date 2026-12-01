import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CardPayButton } from "@/components/card-pay-button";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { formatPrice } from "@/i18n/price";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { BAKERY_PHONE } from "@/lib/bakery";
import { now, pragueDate, pragueTime } from "@/lib/clock";
import { qrDataUrl } from "@/lib/qr";
import { getServices } from "@/lib/services";
import { CARD_MIN_MINOR } from "@/payments/amounts";
import { cancelFromConfirmation } from "@/reservations/actions";
import { getReservation } from "@/reservations/service";
import { isOpen } from "@/reservations/status";

// The page depends on the Reservation, the language and the time: never prerender it.
export const dynamic = "force-dynamic";

// The link is a secret: it must not end up in a search engine.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ReservationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const locale = await getLocale();
  const { db, card } = getServices();
  const reservation = await getReservation(db, token, locale);
  if (!reservation) notFound();

  const t = await getTranslations("Reservation");
  const tHeader = await getTranslations("Header");
  const format = await getPickupFormatter(locale, pragueDate(now()));

  // A closed code may be reused by another Reservation, so only open Reservations show theirs. A No-show is not open.
  const open = isOpen(reservation.status);
  const qr = open ? await qrDataUrl(reservation.pickupCode) : null;

  const paid = reservation.paymentState === "paid";
  const payable = card.available && open && reservation.paymentState === "unpaid" && reservation.totalMinor >= CARD_MIN_MINOR;
  // Cancelling a paid Reservation gives the money back automatically until its earliest Cutoff.
  const refundUntil = paid && open ? reservation.refundUntil : null;

  return (
    <>
      <header className="border-b border-amber-200 bg-white px-4 py-4">
        <div className="mx-auto max-w-3xl">
          <Link href="/" className="text-2xl font-bold text-amber-900">
            {tHeader("name")}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <h1 className="mb-2 text-3xl font-bold">{open ? t("title", { code: reservation.pickupCode }) : t("titleClosed")}</h1>
        <p className="mb-4 text-lg">
          {t("status")}: <strong data-testid="status">{t(STATUS_LABEL[reservation.status])}</strong>
        </p>
        {reservation.paymentState !== "unpaid" && (
          <p className="mb-4 text-lg">
            {t("payment")}:{" "}
            <strong data-testid="payment">{t(reservation.paymentState === "paid" ? "paymentPaid" : "paymentRefunded")}</strong>
          </p>
        )}
        {reservation.status === "pending" && <p className="mb-4 text-red-800">{t("pendingInfo")}</p>}
        {reservation.status === "cancelled" && <p className="mb-4">{t("cancelledInfo")}</p>}
        {reservation.status === "picked_up" && <p className="mb-4">{t("pickedUpInfo")}</p>}
        {reservation.status === "no_show" && <p className="mb-4">{t("noShowInfo")}</p>}

        {qr && (
          <section className="mb-6 rounded-lg bg-white p-4 text-center shadow-sm">
            {/* A data URL: next/image has nothing to optimise. */}
            {/* A literal white (bg-[#fff]): `white` follows the Telegram theme, and a QR code needs a light ground. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr}
              alt={t("qrAlt", { code: reservation.pickupCode })}
              width={200}
              height={200}
              className="mx-auto h-48 w-48 bg-[#fff]"
            />
            <p className="mt-2 text-sm text-stone-600">{t("code")}</p>
            <p data-testid="pickup-code" className="text-4xl font-bold tracking-wider text-amber-900">
              {reservation.pickupCode}
            </p>
            <p className="mt-2 text-sm text-stone-600">{t("show")}</p>
          </section>
        )}

        <section aria-labelledby="items" className="rounded-lg bg-white p-4 shadow-sm">
          <h2 id="items" className="mb-2 text-xl font-semibold text-amber-900">
            {t("items")}
          </h2>
          <ul className="divide-y divide-stone-100">
            {reservation.items.map((item) => (
              <li key={item.productId} className="flex justify-between gap-2 py-2">
                <span>
                  {item.name}, {t("pieces", { count: item.quantity })}
                </span>
                <span className="font-semibold">{formatPrice(item.unitPriceMinor * item.quantity, locale)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-stone-200 pt-2 font-semibold">
            <span>{t("total")}</span>
            <span>{formatPrice(reservation.totalMinor, locale)}</span>
          </p>
          <p className="mt-3">
            <strong>{t("pickup", { when: format.when(reservation.pickup) })}</strong>
          </p>
          {reservation.note && <p className="mt-1 text-sm text-stone-700">{t("note", { note: reservation.note })}</p>}
        </section>

        {payable && (
          <>
            <CardPayButton
              token={token}
              labels={{ pay: t("payByCard"), paying: t("paying"), failed: t("payFailed"), rateLimited: t("payRateLimited") }}
            />
            {reservation.status === "pending" && <p className="mt-2 text-sm text-stone-600">{t("payPendingHint")}</p>}
          </>
        )}
        {refundUntil && (
          <p className="mt-4 text-sm text-stone-700" data-testid="refund-rule">
            {refundUntil > now()
              ? t("refundUntil", { when: format.when({ date: pragueDate(refundUntil), time: pragueTime(refundUntil) }) })
              : t("refundLate", { phone: BAKERY_PHONE })}
          </p>
        )}
        {paid && reservation.status === "cancelled" && (
          <p className="mt-4 text-sm text-stone-700" data-testid="refund-rule">
            {t("refundCancelledLate", { phone: BAKERY_PHONE })}
          </p>
        )}

        {open && (
          <>
            <form action={cancelFromConfirmation} className="mt-6">
              <input type="hidden" name="token" value={token} />
              <button
                type="submit"
                className="rounded border border-red-800 px-4 py-2 text-red-800 hover:bg-red-50"
              >
                {t("cancel")}
              </button>
            </form>
            <p className="mt-4 text-sm text-stone-600">{t("keep")}</p>
          </>
        )}

        <p className="mt-6">
          <Link href="/" className="text-amber-900 underline">
            {t("backToMenu")}
          </Link>
        </p>
      </main>
    </>
  );
}
