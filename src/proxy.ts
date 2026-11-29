import { type NextRequest, NextResponse } from "next/server";
import { STAFF_AREA_HEADER } from "@/i18n/locale";
import { unauthorized } from "@/staff/http";
import { SIGN_IN_PATH, signInPath } from "@/staff/paths";
import { getStaffMember } from "@/staff/session";

/** Lets the request through, marked as a Staff request: next-intl then picks Czech for it (`resolveLocale`). */
function passAsStaff(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(STAFF_AREA_HEADER, "1");
  return NextResponse.next({ request: { headers } });
}

/**
 * The gate in front of every Staff page and Staff API route. It is the first line of defence, not the
 * only one: each Staff page, route handler and server action checks the session itself
 * (`getStaffMember`), because a server action can be posted from any path.
 * Without a Staff session a page redirects to sign-in (and comes back to where it was), an API route answers 401.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.replace(/\/+$/, "") === SIGN_IN_PATH) return passAsStaff(request);

  if (await getStaffMember(request.headers)) return passAsStaff(request);

  if (pathname.startsWith("/api/")) return unauthorized();
  return NextResponse.redirect(new URL(signInPath(pathname + search), request.url));
}

// Constants only: Next reads this at build time.
export const config = { matcher: ["/staff/:path*", "/api/staff/:path*"] };
