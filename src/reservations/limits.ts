import type { CartLine } from "@/lib/availability";

/**
 * What a Guest may reserve without paying (spec: Trust and limits). The limits are inclusive: 500 Kč
 * passes, 501 Kč does not. Ticket 10 moves these constants into the settings, ticket 17 adds the
 * higher limits of Regulars and ticket 18 the ones for prepaid Reservations.
 */
export const GUEST_LIMITS = {
  /** Total in haléře: up to 500 Kč is confirmed at once. */
  confirmedTotalMinor: 50_000,
  /** Pieces of one Product: up to 10 are confirmed at once. */
  confirmedPiecesPerProduct: 10,
  /** Total in haléře: above 2,500 Kč the Customer is sent to the phone. */
  maxTotalMinor: 250_000,
};

export type LimitDecision = "confirmed" | "pending" | "call_us";

/** The total of lines that carry their price, in haléře. */
export const totalMinor = (lines: { quantity: number; unitPriceMinor: number }[]): number =>
  lines.reduce((sum, l) => sum + l.unitPriceMinor * l.quantity, 0);

/** What happens to a Reservation of these lines: confirmed, waiting for Staff to call, or not created at all. */
export function decideByLimits(lines: (CartLine & { unitPriceMinor: number })[]): LimitDecision {
  const total = totalMinor(lines);
  if (total > GUEST_LIMITS.maxTotalMinor) return "call_us";
  const withinLimits =
    total <= GUEST_LIMITS.confirmedTotalMinor &&
    lines.every((l) => l.quantity <= GUEST_LIMITS.confirmedPiecesPerProduct);
  return withinLimits ? "confirmed" : "pending";
}
