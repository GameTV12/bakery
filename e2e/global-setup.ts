import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/db/schema";
import { seedMenu } from "../src/db/seed";
import {
  E2E_DATABASE_URL,
  ensureDatabase,
  migrateDatabase,
  resetDatabase,
  withPool,
} from "../tests/support/database";

/** Creates, migrates, empties and seeds bakery_e2e before the browser tests run. */
export default async function globalSetup() {
  await ensureDatabase(E2E_DATABASE_URL);
  await migrateDatabase(E2E_DATABASE_URL);
  await resetDatabase(E2E_DATABASE_URL);
  await withPool(E2E_DATABASE_URL, (pool) => seedMenu(drizzle(pool, { schema })));
}
