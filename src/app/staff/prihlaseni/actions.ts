"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { safeStaffPath, signInPath } from "@/staff/paths";
import { isStaffRole } from "@/staff/session";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The sign-in form. The session cookie is set by Better Auth's `nextCookies` plugin. A wrong
 * password and a correct one of a user who is not Staff get the same error: only Staff have
 * passwords (sign-up is off), and a session without a Staff role opens no Staff route anyway.
 * `next` is checked, so sign-in cannot send anyone to another site.
 */
export async function signIn(formData: FormData): Promise<void> {
  const next = safeStaffPath(text(formData, "next"));

  let staff = false;
  try {
    const { user } = await getAuth().api.signInEmail({
      body: { email: text(formData, "email"), password: text(formData, "password") },
      headers: await headers(),
    });
    staff = isStaffRole((user as { role?: string | null }).role);
  } catch (error) {
    // Bad credentials are an APIError; anything else is a real failure and must surface.
    if (!(error instanceof APIError)) throw error;
  }

  // redirect() works by throwing, so it stays outside the try block.
  redirect(staff ? next : signInPath(next, true));
}
