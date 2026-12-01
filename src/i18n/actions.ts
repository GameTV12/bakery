"use server";

import { cookies } from "next/headers";
import { sameSiteOptions } from "@/lib/cookie-options";
import { isLocale, LOCALE_COOKIE } from "./locale";

/** The switcher: remembers the chosen language in a cookie. Next.js re-renders the page afterwards. */
export async function setLocale(formData: FormData): Promise<void> {
  const locale = formData.get("locale");
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    ...sameSiteOptions(),
  });
}
