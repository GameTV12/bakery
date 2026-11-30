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
  | { kind: "option"; index: number };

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
      return parts.length === 0 ? { kind: "menu" } : null;
    default:
      return null;
  }
}
