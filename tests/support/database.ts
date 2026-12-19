import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { runMigrations } from "../../src/db/migrate";

/** Where the throwaway Postgres of `compose.yaml` and CI listens. */
export const SERVER_URL = process.env.TEST_DATABASE_SERVER ?? "postgres://postgres:postgres@localhost:54329";

/** Vitest, Playwright and the AI eval each get a database of their own. Env can override the URLs. */
export const VITEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? `${SERVER_URL}/bakery_test`;
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? `${SERVER_URL}/bakery_e2e`;
/** The AI eval script (`scripts/ai-eval.mts`) seeds the demo into this one. */
export const EVAL_DATABASE_URL = process.env.EVAL_DATABASE_URL ?? `${SERVER_URL}/bakery_eval_test`;

/** The instant the e2e server and the e2e seed both treat as now (Prague time). Playwright's config and global setup share it. */
export const E2E_FIXED_NOW = "2026-12-01T10:00:00+01:00";

function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

/** Guard: only databases made for tests may be reset. Never let this near Neon. */
export function assertDisposableDatabase(url: string): void {
  const name = databaseName(url);
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(
      `Refusing to use database "${name}": a test database name must end in _test or _e2e.`,
    );
  }
}

/** Runs `fn` with a short-lived pool on `url` and always closes the pool. */
export async function withPool<T>(url: string, fn: (pool: Pool) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: url });
  try {
    return await fn(pool);
  } finally {
    await pool.end();
  }
}

/** Creates the database if it does not exist yet. */
export async function ensureDatabase(url: string): Promise<void> {
  assertDisposableDatabase(url);
  const name = databaseName(url);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  try {
    await withPool(admin.toString(), async (pool) => {
      const found = await pool.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
      // The name passed the guard above, so it only holds letters, digits and underscores or fails here.
      if (found.rowCount === 0) {
        if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`Unexpected database name "${name}"`);
        await pool.query(`CREATE DATABASE ${name}`);
      }
    });
  } catch (error) {
    if ((error as { code?: string }).code === "ECONNREFUSED" || error instanceof AggregateError) {
      throw new Error("Cannot reach the test Postgres. Start it with `npm run test:db`.", {
        cause: error,
      });
    }
    throw error;
  }
}

/** Applies the committed migrations to a test database. */
export async function migrateDatabase(url: string): Promise<void> {
  assertDisposableDatabase(url);
  await withPool(url, (pool) => runMigrations(drizzle(pool)));
}

/** Empties every app table and restarts the identity counters. */
export async function resetDatabase(url: string): Promise<void> {
  assertDisposableDatabase(url);
  await withPool(url, async (pool) => {
    const { rows } = await pool.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    if (rows.length > 0) {
      const tables = rows.map((r) => `"${r.tablename}"`).join(", ");
      await pool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    }
  });
}
