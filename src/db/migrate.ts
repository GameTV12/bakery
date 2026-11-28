import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Database } from "./client";

/** Applies the committed migrations in ./drizzle. Production deploys and the tests use this same function. */
export async function runMigrations(db: Database): Promise<void> {
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}
