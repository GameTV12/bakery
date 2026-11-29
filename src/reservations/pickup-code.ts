import { randomInt } from "node:crypto";

/** A new Pickup Code: "R-" and 4 digits, e.g. R-4821. The service makes sure no open Reservation has it. */
export function generatePickupCode(): string {
  return `R-${randomInt(1000, 10000)}`;
}
