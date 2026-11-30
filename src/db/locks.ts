import { sql } from "drizzle-orm";
import type { Tx } from "./client";

/** The lock key of a bake date: 2026-12-01 -> 20261201. */
function dateKey(date: string): number {
  return Number(date.replaceAll("-", ""));
}

/**
 * Takes the advisory lock of every (Product, bake date) in the given lists, until the transaction
 * ends. Whoever changes what a Bake Run holds (a Reservation being made, an edit of the Standard
 * Schedule) takes it first and reads afterwards, so they take turns. The locks are always taken in
 * (Product, date) order, so two transactions cannot wait for each other.
 */
export async function lockBakeRuns(tx: Tx, productIds: number[], dates: string[]): Promise<void> {
  for (const productId of [...productIds].sort((a, b) => a - b)) {
    for (const date of [...dates].sort()) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${productId}, ${dateKey(date)})`);
    }
  }
}
