"use client";

import { createContext, useContext, useEffect, useState } from "react";

/** What the Mini App knows of its Customer. `initData` is known as soon as Telegram's script has loaded; the name and the phone come from the server a little later (or never). */
export type TelegramCustomer = { initData: string; name: string | null; phone: string | null };

const SCRIPT = "https://telegram.org/js/telegram-web-app.js";
/** Where Telegram's script keeps the launch parameters, so that a reload of the Mini App still has them. */
const LAUNCH_PARAMS_KEY = "__telegram__initParams";

type WebApp = { initData?: string; ready(): void; expand(): void; openLink?(url: string): void };

const TelegramContext = createContext<TelegramCustomer | null>(null);

/** The Customer of the Telegram Mini App, or null outside Telegram (and until the script has loaded). */
export function useTelegramCustomer(): TelegramCustomer | null {
  return useContext(TelegramContext);
}

/** Telegram opens the page with `#tgWebAppData=...`; after a reload the script's own storage has the same. */
function openedFromTelegram(): boolean {
  if (location.hash.includes("tgWebAppData=")) return true;
  try {
    return sessionStorage.getItem(LAUNCH_PARAMS_KEY) !== null;
  } catch {
    return false; // storage may be blocked
  }
}

const webApp = (): WebApp | undefined => (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;

/**
 * Opens an address outside the Mini App, in the Customer's browser: Stripe cannot be shown inside Telegram's frame.
 * False (nothing done) when this page is not a Mini App.
 */
export function openInTelegram(url: string): boolean {
  const app = webApp();
  if (!app?.openLink || document.documentElement.dataset.telegram === undefined) return false;
  app.openLink(url);
  return true;
}

let loading: Promise<void> | undefined;

/** Loads Telegram's script once, whatever the number of components or of StrictMode's runs. */
function loadScript(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loading = undefined;
      reject(new Error("telegram-web-app.js did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * Makes the site a Telegram Mini App when it was opened as one: loads Telegram's script (an ordinary visitor loads
 * nothing), marks the page (`html[data-telegram]`, which switches on the theme in globals.css), and asks the server who
 * the Customer is. A request that fails, or a 401, is only no prefill: the checkout says what is wrong.
 */
export function TelegramMiniApp({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<TelegramCustomer | null>(null);

  useEffect(() => {
    if (!openedFromTelegram()) return;
    // A StrictMode run or an unmount ends this one; the next run starts again (the script is loaded once).
    const controller = new AbortController();
    (async () => {
      try {
        await loadScript();
        const app = webApp();
        const initData = app?.initData;
        if (!app || !initData || controller.signal.aborted) return;
        document.documentElement.dataset.telegram = "";
        app.ready();
        app.expand();
        setCustomer({ initData, name: null, phone: null });

        const response = await fetch("/api/telegram/mini-app", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData }),
          signal: controller.signal,
        });
        if (!response.ok) return;
        const body: unknown = await response.json();
        const { name, phone } = body as { name?: unknown; phone?: unknown };
        if (typeof name !== "string") return;
        setCustomer({ initData, name, phone: typeof phone === "string" ? phone : null });
      } catch {
        // The script did not load, or the request failed: the form is empty, as for any Guest.
      }
    })();
    return () => controller.abort();
  }, []);

  return <TelegramContext value={customer}>{children}</TelegramContext>;
}
