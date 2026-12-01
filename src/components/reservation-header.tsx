import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "./language-switcher";

/** The header of the Reservation page and of its "not found" page: the name of the bakery and the language switcher, as on the menu. */
export async function ReservationHeader() {
  const t = await getTranslations("Header");

  return (
    <header className="border-b border-amber-200 bg-white px-4 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="text-2xl font-bold text-amber-900">
          {t("name")}
        </Link>
        <LanguageSwitcher />
      </div>
    </header>
  );
}
