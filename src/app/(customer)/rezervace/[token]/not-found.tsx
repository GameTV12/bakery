import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** An unknown or malformed confirmation link: the 404 of the Reservation page, in the Customer's language. */
export default async function ReservationNotFound() {
  const t = await getTranslations("NotFound");

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <h1 className="mb-2 font-serif text-[30px] font-semibold md:text-[40px]">{t("title")}</h1>
      <p className="mb-4">{t("text")}</p>
      <p>
        <Link href="/" className="text-accent underline">
          {t("link")}
        </Link>
      </p>
    </main>
  );
}
