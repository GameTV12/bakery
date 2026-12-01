import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ReservationHeader } from "@/components/reservation-header";

/** An unknown or malformed confirmation link: the 404 of the Reservation page, in the Customer's language. */
export default async function ReservationNotFound() {
  const t = await getTranslations("NotFound");

  return (
    <>
      <ReservationHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <h1 className="mb-2 text-3xl font-bold">{t("title")}</h1>
        <p className="mb-4">{t("text")}</p>
        <p>
          <Link href="/" className="text-amber-900 underline">
            {t("link")}
          </Link>
        </p>
      </main>
    </>
  );
}
