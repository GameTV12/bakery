import { pragueInstant } from "@/lib/clock";

/** An open Reservation is one that is still to be picked up. The Pickup Code is unique among them. */
export const OPEN_STATUSES = ["pending", "confirmed"] as const;

export const isOpen = (status: string): boolean => (OPEN_STATUSES as readonly string[]).includes(status);

/**
 * A No-show is never stored: it is an open Reservation whose pickup day has closed. Closing time
 * is `closesAt` ("HH:mm", from the settings): at 20:59 on the pickup day a confirmed Reservation is
 * still confirmed, from 21:00 and on later days it is a No-show. Guests must not be able to erase
 * one by cancelling it, so `cancelReservation` uses this rule too.
 */
export function isNoShow(reservation: { status: string; pickupDate: string }, closesAt: string, at: Date): boolean {
  return isOpen(reservation.status) && at >= pragueInstant(reservation.pickupDate, closesAt);
}
