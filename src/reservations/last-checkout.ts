/**
 * The cookie that remembers the Reservations of one checkout press, so each of their pages can link to the others. It holds
 * their access tokens, joined with commas, and goes only to /rezervace. It is not in the address, so the links survive the
 * redirects of cancelling and of Stripe. Only the browser that reserved has it; each Reservation's own link works anywhere.
 */

import { BOOKABLE_DAYS } from "@/lib/availability";
import { MAX_CARTS } from "@/lib/cart";
import { sameSiteOptions } from "@/lib/cookie-options";
import { isAccessToken } from "./access-token";

export const LAST_CHECKOUT_COOKIE = "bakery8-last-checkout";

export const LAST_CHECKOUT_COOKIE_OPTIONS = {
  path: "/rezervace",
  // The farthest pickup is BOOKABLE_DAYS away: the links stay as long as a Reservation can still be open.
  maxAge: 60 * 60 * 24 * (BOOKABLE_DAYS + 1),
  httpOnly: true,
  ...sameSiteOptions(),
} as const;

/** The cookie's value for the access tokens of one checkout. */
export function lastCheckoutValue(tokens: readonly string[]): string {
  return tokens.join(",");
}

/**
 * The other access tokens of the checkout that `token` belongs to: the value's tokens without `token`, but only when the value
 * holds it (a cookie that does not mention this Reservation says nothing about it). The cookie is not trusted: tokens are
 * lowercased, deduplicated, kept only when shaped like access tokens, and at most MAX_CARTS are read.
 */
export function othersOf(value: string | null | undefined, token: string): string[] {
  if (!value) return [];
  const tokens = [...new Set(value.split(",").map((t) => t.trim().toLowerCase()))]
    .filter(isAccessToken)
    .slice(0, MAX_CARTS);
  const own = token.toLowerCase();
  return tokens.includes(own) ? tokens.filter((t) => t !== own) : [];
}
