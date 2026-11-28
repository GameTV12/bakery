import { describe, expect, it } from "vitest";
import {
  assertDisposableDatabase,
  resetDatabase,
  VITEST_DATABASE_URL,
} from "../../tests/support/database";
import { getDb } from "./client";
import { categories } from "./schema";

const db = getDb();

describe("test database reset", () => {
  it("empties the tables", async () => {
    await db.insert(categories).values({ slug: "left-behind", name: { cs: "Zbytek" } });
    await resetDatabase(VITEST_DATABASE_URL);
    expect(await db.select().from(categories)).toHaveLength(0);
  });

  it("restarts identity counters", async () => {
    await db.insert(categories).values({ slug: "first", name: { cs: "První" } });
    await resetDatabase(VITEST_DATABASE_URL);
    const [row] = await db
      .insert(categories)
      .values({ slug: "second", name: { cs: "Druhá" } })
      .returning();
    expect(row.id).toBe(1);
  });

  it("refuses to touch a database that is not a test database", () => {
    expect(() => assertDisposableDatabase("postgres://u:p@localhost:5432/bakery")).toThrow(
      /_test or _e2e/,
    );
    expect(() => assertDisposableDatabase("postgres://u:p@ep-x.neon.tech/neondb")).toThrow();
    expect(() => assertDisposableDatabase("postgres://u:p@localhost:54329/bakery_test")).not.toThrow();
    expect(() => assertDisposableDatabase("postgres://u:p@localhost:54329/bakery_e2e")).not.toThrow();
  });
});
