/**
 * The trust rule of ADR 0002: higher limits belong to a verified identity, never to a phone number that anybody can type.
 *
 * - A **Guest** is a Customer of the website who is not signed in and has no Telegram account (channel "web", no
 *   `userId`, no `telegramUserId`). A Guest is never a Regular, and their No-shows are those of Guest Reservations with
 *   exactly their phone number.
 * - Anybody else is a verified identity: a set of keys that grows until nothing new is found. It starts from the
 *   Customer's own keys: the user, the Telegram account and the phone number, which is a key only when it is verified
 *   (the channel is "telegram" or "phone", see `isPhoneVerifiedChannel`). A number typed on the website, by a signed-in
 *   Customer or in the Mini App, is not a key. The links between keys are the user's Telegram sign-in (an `account` row),
 *   the number that an account shared at sign-in (`telegram_phones`) and the Reservations of the bot, which have both the
 *   account and the Customer's own number.
 * - The history of an identity is every Reservation of its users, of its Telegram accounts, and of its verified numbers
 *   in the channels that verify them (a Guest Reservation with such a number is not part of it).
 */

import { and, type Column, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { loadClosesAt } from "@/db/availability";
import type { Queryable } from "@/db/client";
import { account, reservations, telegramPhones } from "@/db/schema";
import { TELEGRAM_PROVIDER_ID, telegramAccountId } from "@/identity/telegram-account";
import { addDays, pragueDate } from "@/lib/clock";
import { isPhoneVerifiedChannel, PHONE_VERIFIED_CHANNELS } from "./channel";
import { type Limits, NEW_CUSTOMER, type Standing } from "./limits";
import type { Channel } from "./service";
import { isNoShow } from "./status";

export type TrustCustomer = {
  channel: Channel;
  /** The signed-in Customer (Google or Telegram sign-in on the website). */
  userId: string | null;
  /** The Telegram account of the bot or the Mini App, or of a sign-in with Telegram. */
  telegramUserId: number | null;
  /** E.164. */
  phone: string;
};

type History = { status: string; pickupDate: string }[];

/** `column IN (values)`, or nothing when there are no values (a condition that is left out of an `or`). */
const among = <T extends string | number>(column: Column, values: Set<T>): SQL | undefined =>
  values.size > 0 ? inArray(column, [...values]) : undefined;

/** The Customer's standing: whether they are a Regular and how many recent No-shows they have. */
export async function standingOf(db: Queryable, customer: TrustCustomer, limits: Limits, at: Date): Promise<Standing> {
  const isGuest = customer.channel === "web" && customer.userId === null && customer.telegramUserId === null;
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
    .where(
      and(
        eq(reservations.channel, "web"),
        isNull(reservations.userId),
        isNull(reservations.telegramUserId),
        eq(reservations.customerPhone, phone),
      ),
    );
}

async function identityHistory(db: Queryable, customer: TrustCustomer): Promise<History | null> {
  const users = new Set<string>();
  const accounts = new Set<number>();
  const phones = new Set<string>();
  if (customer.userId !== null) users.add(customer.userId);
  if (customer.telegramUserId !== null) accounts.add(customer.telegramUserId);
  if (isPhoneVerifiedChannel(customer.channel)) phones.add(customer.phone);

  const size = () => users.size + accounts.size + phones.size;
  let before: number;
  do {
    before = size();
    await grow(db, users, accounts, phones);
  } while (size() > before);

  const condition = or(
    among(reservations.userId, users),
    among(reservations.telegramUserId, accounts),
    phones.size > 0
      ? and(inArray(reservations.channel, [...PHONE_VERIFIED_CHANNELS]), inArray(reservations.customerPhone, [...phones]))
      : undefined,
  );
  if (!condition) return null;
  return db.select({ status: reservations.status, pickupDate: reservations.pickupDate }).from(reservations).where(condition);
}

/** One round of the search: every key that a link from the keys so far leads to. */
async function grow(db: Queryable, users: Set<string>, accounts: Set<number>, phones: Set<string>): Promise<void> {
  const addAccount = (id: number | string | null) => {
    const telegramUserId = telegramAccountId(id);
    if (telegramUserId !== null) accounts.add(telegramUserId);
  };

  // A user and the Telegram account that they signed in with.
  const signIn = or(among(account.userId, users), among(account.accountId, new Set([...accounts].map(String))));
  if (signIn) {
    const rows = await db
      .select({ userId: account.userId, accountId: account.accountId })
      .from(account)
      .where(and(eq(account.providerId, TELEGRAM_PROVIDER_ID), signIn));
    for (const row of rows) {
      users.add(row.userId);
      addAccount(row.accountId);
    }
  }

  // A Telegram account and the number that it shared at sign-in.
  const shared = or(among(telegramPhones.telegramUserId, accounts), among(telegramPhones.phone, phones));
  if (shared) {
    const rows = await db.select().from(telegramPhones).where(shared);
    for (const row of rows) {
      addAccount(row.telegramUserId);
      phones.add(row.phone);
    }
  }

  // A Telegram account and the number of its own contact, as the bot's Reservations have them.
  const contacts = or(among(reservations.telegramUserId, accounts), among(reservations.customerPhone, phones));
  if (contacts) {
    const rows = await db
      .select({ telegramUserId: reservations.telegramUserId, phone: reservations.customerPhone })
      .from(reservations)
      .where(and(eq(reservations.channel, "telegram"), contacts));
    for (const row of rows) {
      addAccount(row.telegramUserId);
      phones.add(row.phone);
    }
  }
}
