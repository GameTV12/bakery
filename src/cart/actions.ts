"use server";

import { inArray } from "drizzle-orm";
import { loadAvailabilityInput } from "@/db/availability";
import { products } from "@/db/schema";
import { isBookable, planCart } from "@/lib/availability";
import { add, choosePickup, remove, setQuantity, split } from "@/lib/cart";
import { now } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { readCart, writeCart } from "./cookie";

// Server actions are public POST endpoints: every field is checked before it is used.

function integer(formData: FormData, name: string): number | null {
  const value = formData.get(name);
  return typeof value === "string" && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function addToCart(formData: FormData): Promise<void> {
  const productId = integer(formData, "product");
  if (productId === null) return;
  const [found] = await getServices().db.select({ id: products.id }).from(products).where(inArray(products.id, [productId]));
  if (!found) return;
  await writeCart(add(await readCart(), productId));
}

export async function changeQuantity(formData: FormData): Promise<void> {
  const cart = integer(formData, "cart");
  const productId = integer(formData, "product");
  const quantity = integer(formData, "quantity");
  if (cart === null || productId === null || quantity === null) return;
  await writeCart(setQuantity(await readCart(), cart, productId, quantity));
}

export async function removeLine(formData: FormData): Promise<void> {
  const cart = integer(formData, "cart");
  const productId = integer(formData, "product");
  if (cart === null || productId === null) return;
  await writeCart(remove(await readCart(), cart, productId));
}

export async function chooseTime(formData: FormData): Promise<void> {
  const cart = integer(formData, "cart");
  if (cart === null) return;
  const pickup = { date: text(formData, "date"), time: text(formData, "time") };
  const input = await loadAvailabilityInput(getServices().db, now());
  if (!isBookable(input, pickup)) return;
  await writeCart(choosePickup(await readCart(), cart, pickup));
}

/** Splits a cart into the lines that are ready sooner and the ones on the latest day. */
export async function splitCart(formData: FormData): Promise<void> {
  const cartIndex = integer(formData, "cart");
  if (cartIndex === null) return;
  const state = await readCart();
  const cart = state.carts[cartIndex];
  if (!cart) return;
  const plan = planCart(await loadAvailabilityInput(getServices().db, now()), cart.lines);
  if (!plan.split) return;
  await writeCart(split(state, cartIndex, plan.split.sooner, plan.split.later));
}
