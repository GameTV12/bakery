import { afterAll, beforeAll } from "vitest";
import { closeDb } from "../src/db/client";
import { resetDatabase, VITEST_DATABASE_URL } from "./support/database";

// Setup files run before each test file is imported and getDb() is lazy, so this is early enough.
process.env.DATABASE_URL = VITEST_DATABASE_URL;
delete process.env.BAKERY_FAKES;
// Better Auth needs a secret; production sets its own in the Vercel env.
process.env.BETTER_AUTH_SECRET = "test-secret-only-for-vitest-0123456789";

// Runs in every test file: each file starts from empty tables.
beforeAll(async () => {
  await resetDatabase(VITEST_DATABASE_URL);
});

afterAll(async () => {
  await closeDb();
});
