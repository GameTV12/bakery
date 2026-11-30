import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** A database or a transaction: a read that runs on either. */
export type Queryable = Pick<Database, "select">;
/** The transaction a `db.transaction(...)` callback gets. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

type Connection = { pool: Pool; db: Database };

// Kept on globalThis so that dev-server reloads do not open a pool each time.
const globalForDb = globalThis as typeof globalThis & { __bakeryDb?: Connection };

/** The one Postgres connection, through node-postgres (the same driver in production and in tests). */
export function getDb(): Database {
  if (!globalForDb.__bakeryDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const pool = new Pool({ connectionString, max: 5 });
    globalForDb.__bakeryDb = { pool, db: drizzle(pool, { schema }) };
  }
  return globalForDb.__bakeryDb.db;
}

export async function closeDb(): Promise<void> {
  const connection = globalForDb.__bakeryDb;
  globalForDb.__bakeryDb = undefined;
  await connection?.pool.end();
}
