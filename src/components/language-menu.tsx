"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, GlobeIcon } from "./icons";
import { LanguageChoices } from "./language-choices";
import type { Locale } from "@/i18n/locale";

/** The language menu of a wide screen: an outlined pill with the code ("CS") that drops the five languages down. */
export function LanguageMenu({ locale, label }: { locale: Locale; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="language-menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3 text-[15px] font-medium transition-colors duration-150 hover:bg-soft"
      >
        <GlobeIcon />
        <span>
          <span className="sr-only">{label}: </span>
          {locale.toUpperCase()}
        </span>
        <ChevronDownIcon className="size-4" />
      </button>
      {/* Hidden, not unmounted: the form must outlive the click that submits it. */}
      <div
        id="language-menu"
        hidden={!open}
        className="absolute right-0 top-full z-40 mt-2 min-w-48 rounded-xl border border-line bg-card shadow-float"
      >
        <LanguageChoices current={locale} onChoose={() => setOpen(false)} />
      </div>
    </div>
  );
}
