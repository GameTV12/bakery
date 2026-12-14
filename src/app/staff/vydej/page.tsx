import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CodeScanner } from "@/components/code-scanner";
import { StaffHeader } from "@/components/staff-header";
import { StaffItems } from "@/components/staff-items";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { STATUS_LABEL } from "@/i18n/reservation-status";
import { now, pragueDate } from "@/lib/clock";
import { formatPhone } from "@/lib/phone";
import { getServices } from "@/lib/services";
import { isExactQuery, searchOpen } from "@/reservations/counter";
import { SEARCH_MAX } from "@/reservations/fields";
import { requireStaff } from "@/staff/guard";
import { counterPath, pickupViewPath } from "@/staff/paths";

// The counter shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – výdej", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function CounterPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const query = (typeof raw === "string" ? raw : "").trim();
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(counterPath(query));

  const results = query === "" ? [] : await searchOpen(getServices().db, query, LOCALE);
  // A code or a phone number that matches one Reservation is the one Staff were looking for (a scanned
  // code ends up here): open it. A name never does, so typing "jan" cannot land on someone's "Vydáno".
  if (results.length === 1 && isExactQuery(query)) redirect(pickupViewPath(results[0].id));

  const t = await getTranslations("Counter");
  const tStaff = await getTranslations("Staff");
  const tStatus = await getTranslations("Reservation");
  const format = await getPickupFormatter(LOCALE, pragueDate(now()));

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="counter" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-1 font-serif text-3xl font-semibold">{t("title")}</h1>
        <p className="mb-4 text-ink">{t("hint")}</p>

        <CodeScanner
          labels={{
            scan: t("scan"),
            close: t("scanClose"),
            scanning: t("scanning"),
            notCode: t("scanNotCode"),
            unavailable: t("scanUnavailable"),
            denied: t("scanDenied"),
            failed: t("scanFailed"),
          }}
        />

        {/* A plain GET form: it works without JavaScript, and a search can be reloaded or shared. */}
        <form method="get" action={counterPath()} role="search" className="mb-6 flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col text-ink">
            {t("searchLabel")}
            <input
              type="search"
              name="q"
              defaultValue={query}
              maxLength={SEARCH_MAX}
              autoComplete="off"
              className="mt-1 min-h-[46px] rounded-xl border border-line bg-card px-3 py-3 text-lg text-ink"
            />
          </label>
          <button type="submit" className="rounded-xl bg-accent px-5 py-3 text-lg font-semibold text-white transition-colors duration-150 hover:bg-accent-hover">
            {t("search")}
          </button>
        </form>

        {query !== "" && results.length === 0 && (
          <p role="status" data-testid="nothing-found" className="rounded-xl border border-line bg-card p-4">
            {t("nothingFound")}
          </p>
        )}

        {results.length > 0 && (
          <section aria-labelledby="results">
            <h2 id="results" className="mb-3 text-xl font-semibold text-ink">
              {t("results", { count: results.length })}
            </h2>
            <ul className="space-y-3">
              {results.map((r) => (
                <li key={r.id} data-testid="result" className="rounded-xl border border-line bg-card p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-2xl font-bold text-ink">
                      {format.day(r.pickupDate)} {format.time(r.pickupTime)}
                    </p>
                    <p>
                      <strong>{tStatus(STATUS_LABEL[r.status])}</strong>
                      <span className="text-muted">
                        {" · "}
                        {tStaff("code", { code: r.pickupCode })}
                      </span>
                    </p>
                  </div>
                  <p className="mt-1 text-lg font-semibold">{r.name}</p>
                  <p className="mb-2 text-ink">{formatPhone(r.phone)}</p>
                  <StaffItems reservation={r} />
                  <Link
                    href={pickupViewPath(r.id)}
                    className="mt-3 inline-block rounded-xl bg-accent px-5 py-3 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover"
                  >
                    {t("open")}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
