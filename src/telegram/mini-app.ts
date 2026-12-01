/** What the Mini App knows about a Telegram account: its latest phone number that the bot has verified. */

import { and, desc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { reservations } from "@/db/schema";

/**
 * The phone of the account's latest Reservation with the channel "telegram" (the newest `createdAt`, then the highest
 * id), whatever its status; null when there is none. Only the bot's own contact check makes a number verified, so a
 * "web" Reservation of the same account, which carries a number that was typed, never counts.
 */
export async function verifiedPhone(db: Database, telegramUserId: number): Promise<string | null> {
  const [latest] = await db
    .select({ phone: reservations.customerPhone })
    .from(reservations)
    .where(and(eq(reservations.channel, "telegram"), eq(reservations.telegramUserId, telegramUserId)))
    .orderBy(desc(reservations.createdAt), desc(reservations.id))
    .limit(1);
  return latest?.phone ?? null;
}
