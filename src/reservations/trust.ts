/**
 * The trust rule of ADR 0002 (as updated by ADR 0003): higher limits belong to a verified identity, never to a phone
 * number that anybody can type.
 *
 * - A **Guest** is a Customer of the website who is not signed in (channel "web", no `userId`). A Guest is never a
 *   Regular, and their No-shows are those of Guest Reservations with exactly their phone number.
 * - A signed-in Customer is a verified identity: their history is the Reservations of their user. The number that they
 *   typed is not a key.
 * - A phone number that Staff entered after a call (channel "phone", see `isPhoneVerifiedChannel`) is a verified
 *   identity too: its history is the "phone" Reservations with that number.
 * - No history merges with another: the two sources never verify the same number.
 */

import { and, eq, inArray, isNull } from "drizzle-orm";
import { loadClosesAt } from "@/db/availability";
import type { Queryable } from "@/db/client";
import { reservations } from "@/db/schema";
import { addDays, pragueDate } from "@/lib/clock";
import { isPhoneVerifiedChannel, PHONE_VERIFIED_CHANNELS } from "./channel";
import { type Limits, NEW_CUSTOMER, type Standing } from "./limits";
import type { Channel } from "./service";
import { isNoShow } from "./status";

export type TrustCustomer = {
  channel: Channel;
  /** The signed-in Customer (Google sign-in on the website). */
  userId: string | null;
  /** E.164. */
  phone: string;
};

type History = { status: string; pickupDate: string }[];

/** The Customer's standing: whether they are a Regular and how many recent No-shows they have. */
export async function standingOf(db: Queryable, customer: TrustCustomer, limits: Limits, at: Date): Promise<Standing> {
  const isGuest = customer.channel === "web" && customer.userId === null;
  const rows = isGuest ? await guestHistory(db, customer.phone) : await identityHistory(db, customer);
  if (rows === null) return NEW_CUSTOMER;

  const closesAt = await loadClosesAt(db);
  const earliest = addDays(pragueDate(at), -limits.noShowDays);
  const recentNoShows = rows.filter((r) => r.pickupDate >= earliest && isNoShow(r, closesAt, at)).length;
  const pickedUp = rows.some((r) => r.status === "picked_up");
  return { regular: !isGuest && pickedUp && recentNoShows === 0, recentNoShows };
}

async function guestHistory(db: Queryable, phone: string): Promise<History> {
  return db
    .select({ status: reservations.status, pickupDate: reservations.pickupDate })
    .from(reservations)
    .where(and(eq(reservations.channel, "web"), isNull(reservations.userId), eq(reservations.customerPhone, phone)));
}

/** The Reservations of the user, or else of the verified number. Null when the Customer has neither. */
async function identityHistory(db: Queryable, customer: TrustCustomer): Promise<History | null> {
  const condition =
    customer.userId !== null
      ? eq(reservations.userId, customer.userId)
      : isPhoneVerifiedChannel(customer.channel)
        ? and(inArray(reservations.channel, [...PHONE_VERIFIED_CHANNELS]), eq(reservations.customerPhone, customer.phone))
        : undefined;
  if (!condition) return null;
  return db.select({ status: reservations.status, pickupDate: reservations.pickupDate }).from(reservations).where(condition);
}
