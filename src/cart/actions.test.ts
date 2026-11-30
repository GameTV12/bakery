import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, products } from "@/db/schema";
import { parse } from "@/lib/cart";
import { addToCart } from "./actions";
import { CART_COOKIE } from "./cookie";

// A server action reads and writes the cart through next/headers, which only works inside a request.
// The test stands in for the request's cookies with a plain map.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
  }),
}));

const db = getDb();
let rohlik: number;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  [{ id: rohlik }] = await db
    .insert(products)
    .values({ categoryId: category.id, slug: "rohlik", name: { cs: "Rohlík" }, description: { cs: "" }, priceMinor: 450 })
    .returning({ id: products.id });
});

beforeEach(() => jar.clear());

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const lines = () => parse(jar.get(CART_COOKIE)).carts.flatMap((cart) => cart.lines);

describe("addToCart", () => {
  it("adds one piece when the form has no quantity", async () => {
    await addToCart(form({ product: String(rohlik) }));
    expect(lines()).toEqual([{ productId: rohlik, quantity: 1 }]);
  });

  it("adds the quantity of an assistant card", async () => {
    await addToCart(form({ product: String(rohlik), quantity: "3" }));
    await addToCart(form({ product: String(rohlik), quantity: "2" }));
    expect(lines()).toEqual([{ productId: rohlik, quantity: 5 }]);
  });

  // What a readable quantity may be (whole numbers, 1 to 100) is tested in form-data.test.ts and cart.test.ts.
  it("adds one piece when the quantity cannot be read", async () => {
    await addToCart(form({ product: String(rohlik), quantity: "abc" }));
    expect(lines()).toEqual([{ productId: rohlik, quantity: 1 }]);
  });

  it("adds nothing for a Product that does not exist", async () => {
    await addToCart(form({ product: "999999", quantity: "2" }));
    expect(jar.has(CART_COOKIE)).toBe(false);
  });
});
