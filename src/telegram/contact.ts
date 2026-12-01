/**
 * What the bot takes from a shared contact: the phone number of the Customer's own Telegram account, and a name for
 * the Reservation. A contact message is untrusted: anybody can forward someone else's, or write a button's data by hand.
 */

import { NAME_MAX } from "@/reservations/fields";
import { shorten } from "@/lib/shorten";
import type { Incoming } from "./update";

type ContactUpdate = Extract<Incoming, { kind: "contact" }>;

/** The name of a Reservation when the Telegram account has none that can be read. */
const FALLBACK_NAME = "Telegram";

/**
 * The phone number as the service reads it. Telegram often sends it without the "+" ("420602123456"), and it is
 * always international: the service would take such a number as Czech.
 */
export function internationalPhone(phone: string): string {
  const trimmed = phone.trim();
  return trimmed.startsWith("+") ? trimmed : `+${trimmed}`;
}

/**
 * The number of a contact that the Customer shared about themselves: the contact has a phone number, its `user_id` is
 * the sender's own, and the message was not forwarded (a forwarded contact is someone else's number that the sender
 * happens to hold). Null for every other contact.
 */
export function ownPhone(contact: Pick<ContactUpdate, "senderId" | "phone" | "contactUserId" | "forwarded">): string | null {
  if (contact.forwarded || contact.phone === null || contact.contactUserId !== contact.senderId) return null;
  return internationalPhone(contact.phone);
}

/** The first and last name of the Telegram account, trimmed and cut to the limit, never in the middle of an emoji. */
export function customerName(firstName: string | undefined, lastName: string | undefined): string {
  const name = [firstName, lastName]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" ");
  return name === "" ? FALLBACK_NAME : shorten(name, NAME_MAX);
}
