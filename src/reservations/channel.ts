/**
 * What a Reservation's channel says about who entered it. A plain module with no database import, so
 * the service and the desk use one rule.
 *
 * `phone` is the channel of a Reservation that Staff typed in after a call: only a Staff route ever
 * passes it (the website and Telegram have their own channels). So the channel is also the proof of
 * who entered the Reservation, and there is no separate option or column for it.
 */

import type { Channel } from "./service";

/**
 * Who verified a phone number on the desk: Staff, after a call. Null means "not verified by Staff". A Reservation of the
 * channel "telegram" from the bot always has a phone number from the Customer's own contact (the bot accepts only the
 * sender's own, not forwarded), with `telegramUserId` as the account: that is another proof (ADR 0002), which the trust
 * rule knows (`PHONE_VERIFIED_CHANNELS`) and this type, made for the desk's "ověřeno obsluhou", does not. A Reservation
 * of the Mini App is "web" with a `telegramUserId` too, but its phone number was typed, so it proves nothing.
 */
export type PhoneVerifiedBy = "staff" | null;

/**
 * Was this Reservation entered by Staff? Those skip the limits (spec: "Staff-entered Reservations skip
 * limits"): a Staff member talks to the caller and decides.
 */
export const enteredByStaff = (channel: Channel): boolean => channel === "phone";

/**
 * Who verified the phone number of a Reservation. ADR 0002: a number that Staff entered after a call is a
 * verified identity, while a number typed on the website is not, so the same number on a website Reservation
 * stays unverified even when Staff have entered it before.
 */
export const phoneVerifiedBy = (channel: Channel): PhoneVerifiedBy => (enteredByStaff(channel) ? "staff" : null);

/**
 * The channels whose phone number is verified (ADR 0002): "phone" (Staff talked to the caller) and "telegram" (the
 * Customer's own contact). A number typed on the website, also by a signed-in Customer or in the Mini App, is not.
 */
export const PHONE_VERIFIED_CHANNELS = ["phone", "telegram"] as const satisfies readonly Channel[];

export const isPhoneVerifiedChannel = (channel: Channel): boolean =>
  (PHONE_VERIFIED_CHANNELS as readonly Channel[]).includes(channel);
