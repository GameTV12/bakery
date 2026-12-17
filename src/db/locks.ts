import { sql } from "drizzle-orm";
import type { Tx } from "./client";

/** One Bake Run to lock: a Product on a bake date (YYYY-MM-DD). */
export type BakeRunKey = { productId: number; date: string };

/** The lock key of a bake date: 2026-12-01 -> 20261201. */
function dateKey(date: string): number {
  return Number(date.replaceAll("-", ""));
}

/** Every (Product, date) of the two lists. */
export function bakeRunKeys(productIds: number[], dates: string[]): BakeRunKey[] {
  return productIds.flatMap((productId) => dates.map((date) => ({ productId, date })));
}

/**
 * Takes the advisory lock of every given (Product, bake date), until the transaction ends. Whoever changes
 * what a Bake Run holds (a Reservation being made, an edit of the Standard Schedule) takes it first and reads
 * afterwards, so they take turns. All the locks are taken in one statement, in (Product, date) order, so two
 * transactions cannot wait for each other in a circle.
 *
 * A volatile function in the select list is evaluated after the sort: `EXPLAIN VERBOSE` shows a Result node
 * above the Sort node. So the `ORDER BY` really sets the order of the locks, which is not promised by the SQL
 * standard but is how Postgres plans it; the race tests of the Reservation service would catch a change.
 */
export async function lockBakeRuns(tx: Tx, keys: BakeRunKey[]): Promise<void> {
  const unique = new Map(keys.map((key) => [`${key.productId}:${key.date}`, key]));
  if (unique.size === 0) return;
  const pairs = [...unique.values()];
  const products = sql.join(
    pairs.map(({ productId }) => sql`${productId}`),
    sql`, `,
  );
  const days = sql.join(
    pairs.map(({ date }) => sql`${dateKey(date)}`),
    sql`, `,
  );
  await tx.execute(sql`
    SELECT pg_advisory_xact_lock(t.p, t.d)
    FROM unnest(ARRAY[${products}]::int[], ARRAY[${days}]::int[]) AS t(p, d)
    ORDER BY t.p, t.d`);
}
