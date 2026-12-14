import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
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
import { paymentOrder, spayd } from "@/payments/spayd";
import { cancelFromConfirmation } from "@/reservations/actions";
import { LAST_CHECKOUT_COOKIE, othersOf } from "@/reservations/last-checkout";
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
  const format = await getPickupFormatter(locale, pragueDate(now()));

  // A closed code may be reused by another Reservation, so only open Reservations show theirs. A No-show is not open.
  const open = isOpen(reservation.status);

  // The other Reservations of the press that made this one, from the cookie that the checkout set: each is loaded by its own
  // token (the cookie is not trusted), a missing one is left out, and the rest go by pickup time.
  const otherTokens = othersOf((await cookies()).get(LAST_CHECKOUT_COOKIE)?.value, token);
  const others = (
    await Promise.all(
      otherTokens.map(async (other) => ({ token: other, reservation: await getReservation(db, other, locale) })),
    )
  )
    .flatMap(({ token: other, reservation: found }) => (found ? [{ token: other, ...found }] : []))
    .sort((a, b) => a.pickup.date.localeCompare(b.pickup.date) || a.pickup.time.localeCompare(b.pickup.time));
  const qr = open ? await qrDataUrl(reservation.pickupCode) : null;

  const paid = reservation.paymentState === "paid";
  const byTransfer = reservation.paidBy === "bank_transfer";
  // A transfer can be made whenever the Reservation is open and unpaid: it needs no card setup and has no minimum.
  const transferable = open && reservation.paymentState === "unpaid";
  const order = transferable ? paymentOrder({ reservationId: reservation.id, amountMinor: reservation.totalMinor }) : null;
  const transferQr = order ? await qrDataUrl(spayd(order)) : null;
  const payable = card.available && open && reservation.paymentState === "unpaid" && reservation.totalMinor >= CARD_MIN_MINOR;
  // Cancelling a paid Reservation gives the money back automatically until its earliest Cutoff.
  const refundUntil = paid && open ? reservation.refundUntil : null;

  return (
    <>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <h1 className="mb-2 font-serif text-[30px] font-semibold md:text-[40px]">{open ? t("title", { code: reservation.pickupCode }) : t("titleClosed")}</h1>
        <p className="mb-4 text-lg">
          {t("status")}: <strong data-testid="status">{t(STATUS_LABEL[reservation.status])}</strong>
        </p>
        {reservation.paymentState !== "unpaid" && (
          <p className="mb-4 text-lg">
            {t("payment")}:{" "}
            <strong data-testid="payment">
              {t(reservation.paymentState === "paid" ? (byTransfer ? "paymentPaidTransfer" : "paymentPaid") : "paymentRefunded")}
            </strong>
          </p>
        )}
        {reservation.status === "pending" && <p className="mb-4 text-red-800">{t("pendingInfo")}</p>}
        {reservation.status === "cancelled" && <p className="mb-4">{t("cancelledInfo")}</p>}
        {reservation.status === "picked_up" && <p className="mb-4">{t("pickedUpInfo")}</p>}
        {reservation.status === "no_show" && <p className="mb-4">{t("noShowInfo")}</p>}

        {others.length > 0 && (
          <section aria-labelledby="others" className="mb-6 rounded-xl border border-line bg-card p-4">
            <h2 id="others" className="mb-2 font-serif text-xl font-semibold text-ink">
              {t("others")}
            </h2>
            <p className="mb-2 text-sm text-muted">{t("othersHint")}</p>
            <ul className="space-y-1">
              {others.map((other) => (
                <li key={other.token}>
                  <Link href={`/rezervace/${other.token}`} className="text-accent underline">
                    {[
                      isOpen(other.status) ? t("title", { code: other.pickupCode }) : t("titleClosed"),
                      format.when(other.pickup),
                      t(STATUS_LABEL[other.status]),
                    ].join(" · ")}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {qr && (
          <section className="mb-6 rounded-xl border border-line bg-card p-4 text-center">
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
            <p className="mt-2 text-sm text-muted">{t("code")}</p>
            <p data-testid="pickup-code" className="text-4xl font-bold tracking-wider text-ink">
              {reservation.pickupCode}
            </p>
            <p className="mt-2 text-sm text-muted">{t("show")}</p>
          </section>
        )}

        <section aria-labelledby="items" className="rounded-xl border border-line bg-card p-4">
          <h2 id="items" className="mb-2 font-serif text-xl font-semibold text-ink">
            {t("items")}
          </h2>
          <ul className="divide-y divide-line">
            {reservation.items.map((item) => (
              <li key={item.productId} className="flex justify-between gap-2 py-2">
                <span>
                  {item.name}, {t("pieces", { count: item.quantity })}
                </span>
                <span className="font-semibold">{formatPrice(item.unitPriceMinor * item.quantity, locale)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-line pt-2 font-semibold">
            <span>{t("total")}</span>
            <span>{formatPrice(reservation.totalMinor, locale)}</span>
          </p>
          <p className="mt-3">
            <strong>{t("pickup", { when: format.when(reservation.pickup) })}</strong>
          </p>
          {reservation.note && <p className="mt-1 text-sm text-ink">{t("note", { note: reservation.note })}</p>}
        </section>

        {payable && (
          <CardPayButton
            token={token}
            labels={{ pay: t("payByCard"), paying: t("paying"), failed: t("payFailed"), rateLimited: t("payRateLimited") }}
          />
        )}
        {order && transferQr && (
          // Closed, so that the counter scanner (which reads the first QR code it sees) never reads this one.
          <details data-testid="qr-platba" className="mt-3 rounded-xl border border-line bg-card p-4">
            <summary className="cursor-pointer font-serif font-semibold text-ink">{t("payByTransfer")}</summary>
            <div className="mt-3 flex flex-wrap items-start gap-4">
              {/* A data URL: next/image has nothing to optimise. */}
              {/* A literal white (bg-[#fff]): `white` follows the Telegram theme, and a QR code needs a light ground. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={transferQr}
                alt={t("transferQrAlt", { code: reservation.pickupCode })}
                width={200}
                height={200}
                className="h-48 w-48 bg-[#fff]"
              />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-red-800">{t("transferDemo")}</p>
                <p className="mb-2 text-sm text-ink">{t("transferDemoNote")}</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted">{t("transferAccount")}</dt>
                  <dd data-testid="transfer-account">{order.account}</dd>
                  <dt className="text-muted">{t("transferIban")}</dt>
                  <dd data-testid="transfer-iban" className="break-all">{order.iban}</dd>
                  <dt className="text-muted">{t("transferAmount")}</dt>
                  <dd data-testid="transfer-amount">{order.amount}</dd>
                  <dt className="text-muted">{t("transferCurrency")}</dt>
                  <dd data-testid="transfer-currency">{order.currency}</dd>
                  <dt className="text-muted">{t("transferSymbol")}</dt>
                  <dd data-testid="transfer-symbol">{order.variableSymbol}</dd>
                  <dt className="text-muted">{t("transferMessage")}</dt>
                  <dd data-testid="transfer-message">{order.message}</dd>
                </dl>
              </div>
            </div>
          </details>
        )}
        {order && reservation.status === "pending" && <p className="mt-2 text-sm text-muted">{t("payPendingHint")}</p>}
        {refundUntil && (
          <p className="mt-4 text-sm text-ink" data-testid="refund-rule">
            {refundUntil > now()
              ? t(byTransfer ? "refundUntilTransfer" : "refundUntil", {
                  when: format.when({ date: pragueDate(refundUntil), time: pragueTime(refundUntil) }),
                })
              : t("refundLate", { phone: BAKERY_PHONE })}
          </p>
        )}
        {paid && reservation.status === "cancelled" && (
          <p className="mt-4 text-sm text-ink" data-testid="refund-rule">
            {byTransfer && reservation.refundDue ? t("refundCancelledTransfer") : t("refundCancelledLate", { phone: BAKERY_PHONE })}
          </p>
        )}

        {open && (
          <>
            <form action={cancelFromConfirmation} className="mt-6">
              <input type="hidden" name="token" value={token} />
              <button
                type="submit"
                className="rounded-xl border border-red-800 px-4 py-2 text-red-800 transition-colors duration-150 hover:bg-red-50"
              >
                {t("cancel")}
              </button>
            </form>
            <p className="mt-4 text-sm text-muted">{t("keep")}</p>
          </>
        )}

        <p className="mt-6">
          <Link href="/" className="text-accent underline">
            {t("backToMenu")}
          </Link>
        </p>
      </main>
    </>
  );
}
