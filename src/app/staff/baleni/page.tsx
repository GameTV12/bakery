import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StaffDayNav } from "@/components/staff-day-nav";
import { StaffHeader } from "@/components/staff-header";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupTimeLabel } from "@/i18n/pickup";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { packingList } from "@/reservations/desk";
import { statusTint } from "@/reservations/status-tint";
import { requireStaff } from "@/staff/guard";
import { packingPath, parseDay } from "@/staff/paths";

// The packing list shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – balení", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function PackingPage({ searchParams }: { searchParams: Promise<{ den?: string | string[] }> }) {
  const today = pragueDate(now());
  const day = parseDay((await searchParams).den, today);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(packingPath(day));

  const t = await getTranslations("Packing");
  const tStaff = await getTranslations("Staff");
  const tStatus = await getTranslations("Reservation");
  const hours = await packingList(getServices().db, day, LOCALE);

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="packing" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-1 font-serif text-3xl font-semibold">{t("title")}</h1>
        <StaffDayNav day={day} today={today} path={packingPath} label={t("title")} />

        {hours.length === 0 && <p>{t("empty")}</p>}

        <div className="space-y-6">
          {hours.map(({ hour, reservations }) => (
            <section key={hour} aria-labelledby={`hour-${hour}`} data-testid="hour">
              <h2 id={`hour-${hour}`} className="mb-2 text-xl font-semibold text-ink">
                {t("hour", { from: pickupTimeLabel(hour), to: pickupTimeLabel(`${hour.slice(0, 2)}:59`) })}
                <span className="font-normal text-muted">
                  {" · "}
                  {t("count", { count: reservations.length })}
                </span>
              </h2>
              <ul className="space-y-2">
                {reservations.map((r) => (
                  <li
                    key={r.id}
                    data-testid="packing-reservation"
                    data-status={r.status}
                    className={`rounded-xl border border-line p-3 ${statusTint(r.status).card}`}
                  >
                    <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span>
                        <strong className="text-lg">{pickupTimeLabel(r.pickupTime)}</strong>
                        {" · "}
                        <strong>{r.name}</strong>
                      </span>
                      <span className="text-muted">
                        {tStaff("code", { code: r.pickupCode })}
                        {" · "}
                        <span className={statusTint(r.status).label}>{tStatus(STATUS_LABEL[r.status])}</span>
                      </span>
                    </p>
                    <ul className="mt-1">
                      {r.items.map((item) => (
                        <li key={item.productId}>
                          {item.name}, {tStaff("pieces", { count: item.quantity })}
                        </li>
                      ))}
                    </ul>
                    {r.note && (
                      <p className="mt-1 text-ink" data-testid="packing-note">
                        {tStaff("note", { note: r.note })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
