import { getLocale, getTranslations } from "next-intl/server";
import { setLocale } from "@/i18n/actions";
import { ENDONYMS, LOCALES } from "@/i18n/locale";

export async function LanguageSwitcher() {
  const t = await getTranslations("LanguageSwitcher");
  const current = await getLocale();

  return (
    <nav aria-label={t("label")}>
      <form action={setLocale} className="flex flex-wrap gap-1">
        {LOCALES.map((locale) => (
          <button
            key={locale}
            type="submit"
            name="locale"
            value={locale}
            lang={locale}
            aria-pressed={locale === current}
            className="rounded-full px-3 py-1 text-sm text-stone-700 hover:bg-amber-100 aria-pressed:bg-amber-800 aria-pressed:text-white"
          >
            {ENDONYMS[locale]}
          </button>
        ))}
      </form>
    </nav>
  );
}
