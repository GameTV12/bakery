"use client";

import { setLocale } from "@/i18n/actions";
import { ENDONYMS, LOCALES, type Locale } from "@/i18n/locale";

/**
 * The five languages, each in its own name, as the submit buttons of one form that posts to `setLocale`. The dropdown of
 * a wide screen and the modal of a phone both show it. `onChoose` closes whatever holds it; the form is not unmounted
 * by it, so the action still runs.
 */
export function LanguageChoices({ current, onChoose }: { current: Locale; onChoose?: () => void }) {
  return (
    <form action={setLocale} onSubmit={onChoose} className="flex flex-col py-1">
      {LOCALES.map((locale) => {
        const isCurrent = locale === current;
        return (
          <button
            key={locale}
            type="submit"
            name="locale"
            value={locale}
            lang={locale}
            aria-current={isCurrent ? "true" : undefined}
            className={`flex min-h-11 items-center justify-between gap-6 px-4 text-left text-[15px] transition-colors duration-150 hover:bg-soft ${
              isCurrent ? "font-bold text-accent" : ""
            }`}
          >
            {ENDONYMS[locale]}
            {isCurrent && <span aria-hidden="true">✓</span>}
          </button>
        );
      })}
    </form>
  );
}
