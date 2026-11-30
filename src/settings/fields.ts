import { MAX_QUANTITY } from "@/lib/cart";
import type { Limits } from "@/reservations/limits";

const MAX_TOTAL_MINOR = 10_000_000;

/** The allowed range of every field of the limits form (integers, totals in haléře), in the order of the form. */
export const LIMIT_RANGES: Record<keyof Limits | "afterCutoffSharePercent", [min: number, max: number]> = {
  newCustomerTotalMinor: [0, MAX_TOTAL_MINOR],
  newCustomerPiecesPerProduct: [1, MAX_QUANTITY],
  regularTotalMinor: [0, MAX_TOTAL_MINOR],
  noShowLimit: [1, 100],
  noShowDays: [1, 365],
  prepaidTotalMinor: [0, MAX_TOTAL_MINOR],
  afterCutoffSharePercent: [0, 100],
};
