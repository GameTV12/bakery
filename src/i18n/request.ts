import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { now, TIME_ZONE } from "@/lib/clock";
import { LOCALE_COOKIE, resolveLocale, STAFF_AREA_HEADER } from "./locale";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const locale = resolveLocale({
    cookie: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerStore.get("accept-language"),
    staffArea: headerStore.get(STAFF_AREA_HEADER) === "1",
  });

  return {
    locale,
    // Until ticket 21 every language shows the Czech messages.
    messages: (await import("../../messages/cs.json")).default,
    timeZone: TIME_ZONE,
    now: now(),
  };
});
