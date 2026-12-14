"use client";

import { useRef, useState } from "react";
import { AddressLink } from "./address-link";
import { CloseIcon, GlobeIcon, MenuIcon } from "./icons";
import { LanguageChoices } from "./language-choices";
import { type NavItem, NavRow } from "./site-nav";
import { ENDONYMS, type Locale } from "@/i18n/locale";

export type MobileMenuLabels = { menu: string; close: string; language: string; map: string };

const ROW = "flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-left text-base transition-colors duration-150 hover:bg-soft";

/** What a click on the backdrop of a modal dialog is: a click whose target is the dialog itself, not its content. */
function closeOnBackdrop(event: React.MouseEvent<HTMLDialogElement>) {
  if (event.target === event.currentTarget) event.currentTarget.close();
}

/**
 * The menu of a phone: a burger that opens a sheet from the bottom (the nav items, the language, the address), and
 * "Jazyk" there closes it and opens a modal with the five languages. Both are native modal dialogs, kept mounted.
 */
export function MobileMenu({ items, locale, labels }: { items: NavItem[]; locale: Locale; labels: MobileMenuLabels }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const language = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        aria-label={labels.menu}
        aria-expanded={sheetOpen}
        onClick={() => {
          sheet.current?.showModal();
          setSheetOpen(true);
        }}
        className="grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-soft"
      >
        <MenuIcon className="size-6" />
      </button>

      <dialog
        ref={sheet}
        aria-label={labels.menu}
        onClose={() => setSheetOpen(false)}
        onClick={closeOnBackdrop}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90vh] w-full max-w-none overflow-y-auto rounded-t-[20px] bg-card p-0 text-ink backdrop:bg-ink/40"
      >
        <div className="px-2 pb-6 pt-2.5">
          <div aria-hidden="true" className="mx-auto mb-3 mt-1 h-1 w-10 rounded bg-line" />
          {items.map((item) => (
            <NavRow key={item.href} item={item} onNavigate={() => sheet.current?.close()} />
          ))}
          <button
            type="button"
            onClick={() => {
              sheet.current?.close();
              language.current?.showModal();
            }}
            className={ROW}
          >
            <GlobeIcon />
            {labels.language} · {ENDONYMS[locale]}
          </button>
          <div className="px-4 pt-3">
            <AddressLink title={labels.map} />
          </div>
        </div>
      </dialog>

      <dialog
        ref={language}
        aria-labelledby="language-modal-title"
        onClick={closeOnBackdrop}
        className="m-auto w-[min(20rem,calc(100%-2rem))] rounded-2xl border border-line bg-card p-0 text-ink shadow-float backdrop:bg-ink/40"
      >
        <div className="flex items-center justify-between px-4 pb-1 pt-3">
          <h2 id="language-modal-title" className="font-serif text-xl font-semibold">
            {labels.language}
          </h2>
          <button
            type="button"
            aria-label={labels.close}
            onClick={() => language.current?.close()}
            className="grid size-10 place-items-center rounded-full transition-colors duration-150 hover:bg-soft"
          >
            <CloseIcon />
          </button>
        </div>
        <LanguageChoices current={locale} onChoose={() => language.current?.close()} />
      </dialog>
    </>
  );
}
