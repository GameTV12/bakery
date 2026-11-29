"use server";

import { redirect } from "next/navigation";
import { getServices } from "@/lib/services";
import { cancelReservation, isAccessToken } from "./service";

/** The cancel button of the confirmation page. It is a public endpoint: the token is the only thing that proves it is the Customer's. */
export async function cancelFromConfirmation(formData: FormData): Promise<void> {
  const token = formData.get("token");
  if (typeof token !== "string" || !isAccessToken(token)) return;
  await cancelReservation(getServices().db, token);
  redirect(`/rezervace/${token.toLowerCase()}`);
}
