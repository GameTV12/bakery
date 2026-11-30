/**
 * The data of the inline buttons: short, readable and at most 64 bytes ("add:2147483647:100" is 18). A press comes back
 * from outside, and a modified client can send anything, so reading it is strict: only what `pressData` writes is
 * accepted, ids are plain digits from 1 to 2147483647 and quantities are clamped to 1 to 100.
 */

import { clampQuantity } from "@/lib/cart";

export type Press =
  | { kind: "add"; productId: number; quantity: number }
  | { kind: "set"; productId: number; quantity: number }
  | { kind: "remove"; productId: number }
  | { kind: "less"; productId: number }
  | { kind: "menu" }
  | { kind: "category"; categoryId: number }
  | { kind: "product"; productId: number }
  | { kind: "option"; index: number }
  /** The cart message's button: the days that the cart can be picked up on. */
  | { kind: "pickup" }
  /** Back to the days, from the times of one day or from a chosen time. */
  | { kind: "days" }
  | { kind: "day"; date: string }
  /** `time` is "HH:mm". */
  | { kind: "time"; date: string; time: string }
  | { kind: "cancel"; accessToken: string };

/** What the bot writes into its buttons. */
export const pressData = {
  add: (productId: number, quantity: number) => `add:${productId}:${quantity}`,
  set: (productId: number, quantity: number) => `set:${productId}:${quantity}`,
  remove: (productId: number) => `remove:${productId}`,
  less: (productId: number) => `less:${productId}`,
  menu: "menu",
  category: (categoryId: number) => `category:${categoryId}`,
  product: (productId: number) => `product:${productId}`,
  option: (index: number) => `option:${index}`,
  pickup: "pickup",
  days: "days",
  day: (date: string) => `day:${date}`,
  /** "time:2026-12-05:0900" (the time without its colon, which is the separator). */
  time: (date: string, time: string) => `time:${date}:${time.replace(":", "")}`,
  /** "cancel:" and a lowercase uuid: 43 bytes. */
  cancel: (accessToken: string) => `cancel:${accessToken}`,
};

/** The highest id a Product or a category has: a 32-bit identity. */
const ID_MAX = 2_147_483_647;

/** A whole number in its plain form of at most 10 digits: "12", never "012", " 12", "+12" or "1e3". */
function plainNumber(part: string): number | null {
  return /^(0|[1-9]\d{0,9})$/.test(part) ? Number(part) : null;
}

/** An id: a plain number from 1 to 2147483647. */
function plainId(part: string): number | null {
  const value = plainNumber(part);
  return value !== null && value >= 1 && value <= ID_MAX ? value : null;
}

/** A date as the bot writes it: it looks like one, but "2026-99-99" is let through: the availability rules say no to it. */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A time without its colon: "0900", "2045". */
const TIME = /^([01]\d|2[0-3])[0-5]\d$/;
/** An access token: a lowercase uuid, as Postgres writes it. */
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Reads the data of a pressed button; null for anything the bot did not write. */
export function readPress(data: string | null): Press | null {
  if (data === null) return null;
  const [name, ...parts] = data.split(":");
  switch (name) {
    case "add":
    case "set": {
      if (parts.length !== 2) return null;
      const productId = plainId(parts[0]);
      const quantity = plainNumber(parts[1]);
      return productId === null || quantity === null ? null : { kind: name, productId, quantity: clampQuantity(quantity) };
    }
    case "remove":
    case "less":
    case "product": {
      if (parts.length !== 1) return null;
      const productId = plainId(parts[0]);
      return productId === null ? null : { kind: name, productId };
    }
    case "category": {
      if (parts.length !== 1) return null;
      const categoryId = plainId(parts[0]);
      return categoryId === null ? null : { kind: "category", categoryId };
    }
    case "option": {
      if (parts.length !== 1) return null;
      const index = plainNumber(parts[0]);
      return index === null ? null : { kind: "option", index };
    }
    case "menu":
    case "pickup":
    case "days":
      return parts.length === 0 ? { kind: name } : null;
    case "day":
      return parts.length === 1 && DATE.test(parts[0]) ? { kind: "day", date: parts[0] } : null;
    case "time":
      return parts.length === 2 && DATE.test(parts[0]) && TIME.test(parts[1])
        ? { kind: "time", date: parts[0], time: `${parts[1].slice(0, 2)}:${parts[1].slice(2)}` }
        : null;
    case "cancel":
      return parts.length === 1 && TOKEN.test(parts[0]) ? { kind: "cancel", accessToken: parts[0] } : null;
    default:
      return null;
  }
}
