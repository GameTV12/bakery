"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { formText as text } from "@/lib/form-data";
import { clientIp, rateLimit, STAFF_SIGN_IN_LIMIT } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { safeStaffPath, signInPath } from "@/staff/paths";
import { isStaffRole } from "@/staff/roles";

/**
 * The sign-in form. The session cookie is set by Better Auth's `nextCookies` plugin. A wrong
 * password and a correct one of a user who is not Staff get the same error: only Staff have
 * passwords (sign-up is off), and a session without a Staff role opens no Staff route anyway.
 * `next` is checked, so sign-in cannot send anyone to another site. The demo password is public, and `signInEmail`
 * skips Better Auth's own limiter (it runs in the HTTP router only), so the attempts are limited here, per IP: a client
 * over the limit gets the same error without Better Auth being called.
 */
export async function signIn(formData: FormData): Promise<void> {
  const next = safeStaffPath(text(formData, "next"));

  const requestHeaders = await headers();
  if (!(await rateLimit(getServices().db, "staff-sign-in", clientIp(requestHeaders), STAFF_SIGN_IN_LIMIT)).allowed) {
    redirect(signInPath(next, true));
  }

  let staff = false;
  try {
    const { user } = await getAuth().api.signInEmail({
      body: { email: text(formData, "email"), password: text(formData, "password") },
      headers: requestHeaders,
    });
    staff = isStaffRole((user as { role?: string | null }).role);
  } catch (error) {
    // Bad credentials are an APIError; anything else is a real failure and must surface.
    if (!(error instanceof APIError)) throw error;
  }

  // redirect() works by throwing, so it stays outside the try block.
  redirect(staff ? next : signInPath(next, true));
}
