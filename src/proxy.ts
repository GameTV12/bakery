import { type NextRequest, NextResponse } from "next/server";
import { STAFF_AREA_HEADER } from "@/i18n/locale";
import { unauthorized } from "@/staff/http";
import { SIGN_IN_PATH, signInPath } from "@/staff/paths";
import { homePath, mayOpen, STAFF_ROLES } from "@/staff/roles";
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
 * A signed-in baker may open only the Bake Plan and its print view (`mayOpen`): any other page sends
 * them to the Bake Plan, any API route answers 401 as for a stranger.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.replace(/\/+$/, "") === SIGN_IN_PATH) return passAsStaff(request);

  const staff = await getStaffMember(request.headers, STAFF_ROLES);
  if (staff) {
    if (mayOpen(staff.role, pathname)) return passAsStaff(request);
    if (pathname.startsWith("/api/")) return unauthorized();
    return NextResponse.redirect(new URL(homePath(staff.role), request.url));
  }

  if (pathname.startsWith("/api/")) return unauthorized();
  return NextResponse.redirect(new URL(signInPath(pathname + search), request.url));
}

// Constants only: Next reads this at build time.
export const config = { matcher: ["/staff/:path*", "/api/staff/:path*"] };
