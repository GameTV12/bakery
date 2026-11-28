import { ensureDatabase, migrateDatabase, VITEST_DATABASE_URL } from "./support/database";

/** Runs once per Vitest run: creates bakery_test when missing and migrates it. */
export default async function setup() {
  await ensureDatabase(VITEST_DATABASE_URL);
  await migrateDatabase(VITEST_DATABASE_URL);
}
