/**
 * What a Reservation's channel says about who entered it. A plain module with no database import, so
 * the service and the desk use one rule.
 *
 * `phone` is the channel of a Reservation that Staff typed in after a call: only a Staff route ever
 * passes it (the website has its own channel). So the channel is also the proof of
 * who entered the Reservation, and there is no separate option or column for it.
 */

import type { Channel } from "./service";

/** Who verified a phone number on the desk: Staff, after a call. Null means "not verified by Staff". */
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

/** The channels whose phone number is verified (ADR 0002): only "phone" (Staff talked to the caller). A number typed on the website is not. */
export const PHONE_VERIFIED_CHANNELS = ["phone"] as const satisfies readonly Channel[];

export const isPhoneVerifiedChannel = (channel: Channel): boolean =>
  (PHONE_VERIFIED_CHANNELS as readonly Channel[]).includes(channel);
