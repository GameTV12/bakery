import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed";
import { setNow } from "../src/lib/clock";
import {
  E2E_DATABASE_URL,
  E2E_FIXED_NOW,
  ensureDatabase,
  migrateDatabase,
  resetDatabase,
  withPool,
} from "../tests/support/database";

/** Creates, migrates, empties and seeds bakery_e2e before the browser tests run, at the instant the server treats as now. Only the story's Reservations: the tests pin their numbers. */
export default async function globalSetup() {
  await ensureDatabase(E2E_DATABASE_URL);
  await migrateDatabase(E2E_DATABASE_URL);
  await resetDatabase(E2E_DATABASE_URL);
  setNow(E2E_FIXED_NOW);
  await withPool(E2E_DATABASE_URL, (pool) => seedDemo(drizzle(pool, { schema }), { storyOnly: true }));
}
