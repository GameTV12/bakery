/** The signed-in Customer of a request on the website (Google or Telegram sign-in). */

import { and, eq } from "drizzle-orm";
import { account } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { getServices } from "@/lib/services";
import { TELEGRAM_PROVIDER_ID, telegramAccountId } from "./telegram-account";
import { sharedPhone } from "./telegram-provider";

export type SignedInCustomer = {
  userId: string;
  name: string;
  /** The Telegram account the Customer signed in with; null for a Google Customer. */
  telegramUserId: number | null;
  /** The number that the Telegram account shared at sign-in, E.164. Only to prefill a form: it is not a key. */
  phone: string | null;
};

/**
 * The Customer of a request, or null: nobody is signed in, the session has expired, or the user has a role. Staff who
 * look at the shop are Guests like everyone else, so a Reservation never carries a Staff member's identity.
 */
export async function getCustomer(headers: Headers): Promise<SignedInCustomer | null> {
  const session = await getAuth().api.getSession({ headers });
  const user = session?.user;
  if (!user || user.role) return null;

  const { db } = getServices();
  const [telegram] = await db
    .select({ accountId: account.accountId })
    .from(account)
    .where(and(eq(account.userId, user.id), eq(account.providerId, TELEGRAM_PROVIDER_ID)));
  const telegramUserId = telegramAccountId(telegram?.accountId);
  const phone = telegramUserId === null ? null : await sharedPhone(db, telegramUserId);
  return { userId: user.id, name: user.name, telegramUserId, phone };
}
