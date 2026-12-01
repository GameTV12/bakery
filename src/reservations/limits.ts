import type { CartLine } from "@/lib/availability";

/**
 * What a Customer may reserve without paying and what needs Staff (spec: Trust and limits). The
 * owner sets them in the settings (`settings` table, see src/settings/service.ts). The limits are
 * inclusive: with 500 Kč, 500 Kč passes and 501 Kč does not.
 */
export type Limits = {
  /** In haléře: new Customers and every Guest, without paying. */
  newCustomerTotalMinor: number;
  newCustomerPiecesPerProduct: number;
  /** In haléře: Regulars, without paying. */
  regularTotalMinor: number;
  /** This many No-shows ... */
  noShowLimit: number;
  /** ... in this many days: every new Reservation of that Customer waits for Staff. */
  noShowDays: number;
  /** In haléře: paid in advance (ticket 18). Above it the Customer is sent to the phone. */
  prepaidTotalMinor: number;
};

/** What the limits are when the settings row is missing, and what a new settings row starts with. */
export const DEFAULT_LIMITS: Limits = {
  newCustomerTotalMinor: 50_000,
  newCustomerPiecesPerProduct: 10,
  regularTotalMinor: 100_000,
  noShowLimit: 2,
  noShowDays: 90,
  prepaidTotalMinor: 250_000,
};

export type LimitDecision = "confirmed" | "pending" | "call_us";

/** The total of lines that carry their price, in haléře. */
export const totalMinor = (lines: { quantity: number; unitPriceMinor: number }[]): number =>
  lines.reduce((sum, l) => sum + l.unitPriceMinor * l.quantity, 0);

/**
 * What the trust rule (ADR 0002, src/reservations/trust.ts) says about the Customer who reserves: whether they are a
 * Regular, and how many No-shows they have in the last `noShowDays` days.
 */
export type Standing = { regular: boolean; recentNoShows: number };

/** A Customer without a record: what a Guest is, and every Customer before the trust rule has anything to say. */
export const NEW_CUSTOMER: Standing = { regular: false, recentNoShows: 0 };

/**
 * What happens to a Reservation of these lines: confirmed, waiting for Staff to call, or not created at all. In this
 * order: above the prepaid ceiling nobody reserves; with `noShowLimit` recent No-shows everything waits for Staff; a
 * Regular may reserve up to the Regular's ceiling (the pieces per Product limit is for new Customers only); the rest
 * keep the limits of a new Customer.
 */
export function decideByLimits(
  lines: (CartLine & { unitPriceMinor: number })[],
  limits: Limits,
  standing: Standing = NEW_CUSTOMER,
): LimitDecision {
  const total = totalMinor(lines);
  if (total > limits.prepaidTotalMinor) return "call_us";
  if (standing.recentNoShows >= limits.noShowLimit) return "pending";
  if (standing.regular) return total <= limits.regularTotalMinor ? "confirmed" : "pending";
  const withinLimits =
    total <= limits.newCustomerTotalMinor && lines.every((l) => l.quantity <= limits.newCustomerPiecesPerProduct);
  return withinLimits ? "confirmed" : "pending";
}
