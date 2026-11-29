import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { pickupTimeLabel } from "@/i18n/pickup";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import { addDays, now, pragueDate } from "@/lib/clock";
import { formatPhone } from "@/lib/phone";
import { getServices } from "@/lib/services";
import { type DeskReservation, listDay } from "@/reservations/desk";
import { requireStaff } from "@/staff/guard";
import { signOut } from "@/staff/actions";
import { deskPath, parseDay } from "@/staff/paths";

// The desk shows live data and the signed-in user: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – obsluha", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for.
const LOCALE = DEFAULT_LOCALE;

const CHANNEL_LABEL = {
  web: "channelWeb",
  telegram: "channelTelegram",
  phone: "channelPhone",
} as const satisfies Record<DeskReservation["channel"], string>;

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const day = parseDay((await searchParams).den, today);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(deskPath(day));

  const t = await getTranslations("Desk");
  const tStatus = await getTranslations("Reservation");
  const reservations = await listDay(getServices().db, day, LOCALE);
  const waiting = reservations.filter((r) => r.status === "pending");
  const others = reservations.filter((r) => r.status !== "pending");

  const dayLabel = new Intl.DateTimeFormat(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC", // a calendar date, not an instant
  }).format(new Date(`${day}T12:00:00Z`));

  const navLink = "rounded border border-amber-800 px-3 py-2 text-amber-900 hover:bg-amber-100";

  // A plain function, not a component: it is called while this page renders.
  function reservationCard(r: DeskReservation) {
    const closed = r.status === "cancelled" || r.status === "no_show";
    return (
      <li
        key={r.id}
        data-testid="reservation"
        className={`rounded-lg bg-white p-4 shadow-sm ${closed ? "opacity-70" : ""}`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-2xl font-bold text-amber-900">{pickupTimeLabel(r.pickupTime)}</p>
          <p>
            <strong data-testid="status">{tStatus(STATUS_LABEL[r.status])}</strong>
            <span className="text-stone-600">
              {" · "}
              {t(CHANNEL_LABEL[r.channel])}
              {" · "}
              {t("code", { code: r.pickupCode })}
            </span>
          </p>
        </div>

        <p className="mt-1 text-lg font-semibold">{r.name}</p>
        <p>
          <a href={`tel:${r.phone}`} aria-label={t("call", { name: r.name })} className="inline-block py-1 text-lg text-amber-900 underline">
            {formatPhone(r.phone)}
          </a>
        </p>

        <ul className="mt-2 divide-y divide-stone-100">
          {r.items.map((item) => (
            <li key={item.productId} className="flex justify-between gap-2 py-1">
              <span>
                {item.name}, {t("pieces", { count: item.quantity })}
              </span>
              <span>{formatPrice(item.unitPriceMinor * item.quantity, LOCALE)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 flex justify-between border-t border-stone-200 pt-1 font-semibold">
          <span>{t("total")}</span>
          <span>{formatPrice(r.totalMinor, LOCALE)}</span>
        </p>
        {r.note && <p className="mt-2 text-stone-700">{t("note", { note: r.note })}</p>}

        {r.status === "pending" && (
          <div className="mt-3 flex gap-3">
            {/* Plain form posts: they work without JavaScript and the 303 sends the browser back to this day. */}
            <form method="post" action={`/api/staff/reservations/${r.id}/confirm`}>
              <button type="submit" className="rounded bg-amber-800 px-5 py-3 font-semibold text-white hover:bg-amber-900">
                {t("confirm")}
              </button>
            </form>
            <form method="post" action={`/api/staff/reservations/${r.id}/decline`}>
              <button type="submit" className="rounded border border-red-800 px-5 py-3 font-semibold text-red-800 hover:bg-red-50">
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
      <header className="border-b border-amber-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <span className="text-2xl font-bold text-amber-900">Bakery8</span>
          <form action={signOut} className="flex items-center gap-3">
            <span className="text-stone-700">{t("signedIn", { name: staff.name })}</span>
            <button type="submit" className="rounded border border-stone-400 px-3 py-2 hover:bg-stone-100">
              {t("signOut")}
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-1 text-3xl font-bold">{t("title")}</h1>
        <p className="mb-3 text-xl capitalize" data-testid="day">
          {dayLabel}
        </p>
        <nav aria-label={t("title")} className="mb-6 flex flex-wrap gap-2">
          <Link href={deskPath(addDays(day, -1))} className={navLink}>
            ← {t("previousDay")}
          </Link>
          {day !== today && (
            <Link href={deskPath()} className={navLink}>
              {t("today")}
            </Link>
          )}
          <Link href={deskPath(addDays(day, 1))} className={navLink}>
            {t("nextDay")} →
          </Link>
        </nav>

        {reservations.length === 0 && <p>{t("empty")}</p>}

        {waiting.length > 0 && (
          <section aria-labelledby="waiting" className="mb-8">
            <h2 id="waiting" className="text-xl font-semibold text-red-800">
              {t("waiting")} ({waiting.length})
            </h2>
            <p className="mb-3 text-stone-700">{t("waitingHint")}</p>
            <ul className="space-y-3">
              {waiting.map((r) => (
                reservationCard(r)
              ))}
            </ul>
          </section>
        )}

        {others.length > 0 && (
          <section aria-labelledby="others">
            <h2 id="others" className="mb-3 text-xl font-semibold text-amber-900">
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
