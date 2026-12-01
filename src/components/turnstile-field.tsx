"use client";

import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/locale";
import { FAKE_TURNSTILE_TOKEN, type TurnstileWidget } from "@/lib/turnstile";

type TurnstileApi = {
  render(container: HTMLElement, options: { sitekey: string; language: string }): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
};

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<TurnstileApi> | undefined;

/** Loads Cloudflare's script once. */
function loadTurnstile(): Promise<TurnstileApi> {
  const existing = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
  if (existing) return Promise.resolve(existing);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve((window as unknown as { turnstile: TurnstileApi }).turnstile);
    script.onerror = () => {
      loading = undefined;
      reject(new Error("Turnstile did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The bot check of the checkout form. In real mode it shows Cloudflare's widget, which adds the
 * `cf-turnstile-response` field to the form itself. In fakes mode there is no widget, only a hidden
 * field with the one token the fake verifier accepts. A token works once, so the form changes
 * `resetCount` after a failed submit and the widget starts over. The widget speaks the page's `locale` and is
 * drawn again when it changes.
 */
export function TurnstileField({ config, locale, resetCount }: { config: TurnstileWidget; locale: Locale; resetCount: number }) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const api = useRef<TurnstileApi | undefined>(undefined);
  const siteKey = config.fake ? null : config.siteKey;

  useEffect(() => {
    if (!siteKey || !container.current) return;
    const element = container.current;
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return;
        api.current = turnstile;
        widgetId.current = turnstile.render(element, { sitekey: siteKey, language: locale });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widgetId.current !== undefined) api.current?.remove(widgetId.current);
      widgetId.current = undefined;
    };
  }, [siteKey, locale]);

  useEffect(() => {
    if (resetCount > 0 && widgetId.current !== undefined) api.current?.reset(widgetId.current);
  }, [resetCount]);

  if (config.fake) return <input type="hidden" name="cf-turnstile-response" value={FAKE_TURNSTILE_TOKEN} />;
  return <div ref={container} />;
}
