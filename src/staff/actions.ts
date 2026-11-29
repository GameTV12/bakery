"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { SIGN_IN_PATH } from "./paths";

/** The "Odhlásit" button of the desk. Anyone may sign out, so it needs no Staff check. */
export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect(SIGN_IN_PATH);
}
