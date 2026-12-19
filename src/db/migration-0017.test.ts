import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { Pool as PgPool } from "pg";
import { assertDisposableDatabase, ensureDatabase, SERVER_URL } from "../../tests/support/database";

/**
 * The migration that removes Telegram (ADR 0003), on a database of its own: the earlier migrations are applied, rows
 * that Telegram left are inserted, then this one is applied and the rows are what the ADR says.
 */

const DATABASE_URL = `${SERVER_URL}/bakery_migration_test`;
const DRIZZLE = path.join(process.cwd(), "drizzle");
const THIS = "0017_natural_edwin_jarvis";

let pool: Pool;

/** The statements of one migration file, in order. */
const statementsOf = (tag: string) =>
  readFileSync(path.join(DRIZZLE, `${tag}.sql`), "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);

async function apply(tag: string) {
  for (const statement of statementsOf(tag)) await pool.query(statement);
}

const tags = (): string[] =>
  (JSON.parse(readFileSync(path.join(DRIZZLE, "meta", "_journal.json"), "utf8")) as { entries: { tag: string }[] }).entries.map(
    (entry) => entry.tag,
  );

beforeAll(async () => {
  assertDisposableDatabase(DATABASE_URL);
  await ensureDatabase(DATABASE_URL);
  pool = new PgPool({ connectionString: DATABASE_URL });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");

  const all = tags();
  for (const tag of all.slice(0, all.indexOf(THIS))) await apply(tag);

  await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('tg-user', 'Tereza', '1@telegram.invalid'), ('google-user', 'Gustav', 'g@example.test')`);
  await pool.query(
    `INSERT INTO "account" (id, account_id, provider_id, user_id) VALUES ('a1', '100200300', 'telegram', 'tg-user'), ('a2', 'g-1', 'google', 'google-user')`,
  );
  await pool.query(`INSERT INTO telegram_phones (telegram_user_id, phone, verified_at) VALUES (100200300, '+420700000901', now())`);
  await pool.query(`INSERT INTO telegram_chats (chat_id) VALUES (100200300)`);
  await pool.query(`INSERT INTO telegram_updates (update_id, received_at) VALUES (1, now())`);
  const reservation = (code: string, channel: string, telegramUserId: string) =>
    `INSERT INTO reservations (pickup_code, status, channel, telegram_user_id, customer_name, customer_phone, pickup_date, pickup_time, created_at, access_token)
     VALUES ('${code}', 'confirmed', '${channel}', ${telegramUserId}, 'Zákazník', '+420700000901', '2026-12-02', '12:00', now(), gen_random_uuid())`;
  await pool.query(reservation("R-1001", "telegram", "100200300"));
  await pool.query(reservation("R-1002", "phone", "NULL"));
  await pool.query(reservation("R-1003", "web", "100200300"));

  await apply(THIS);
});

afterAll(async () => {
  await pool.end();
});

describe("the migration that removes Telegram", () => {
  it("turns the Reservations of channel telegram into web and leaves the others as they were", async () => {
    const { rows } = await pool.query("SELECT pickup_code, channel FROM reservations ORDER BY pickup_code");
    expect(rows).toEqual([
      { pickup_code: "R-1001", channel: "web" },
      { pickup_code: "R-1002", channel: "phone" },
      { pickup_code: "R-1003", channel: "web" },
    ]);
  });

  it("deletes the account rows of the Telegram provider and keeps the others and the users", async () => {
    const accounts = await pool.query("SELECT provider_id FROM account");
    expect(accounts.rows).toEqual([{ provider_id: "google" }]);
    const users = await pool.query("SELECT id FROM \"user\" ORDER BY id");
    expect(users.rows).toEqual([{ id: "google-user" }, { id: "tg-user" }]);
  });

  it("drops the three Telegram tables, the column of the Reservations and its index", async () => {
    const tables = await pool.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'telegram%'`);
    expect(tables.rows).toEqual([]);
    const columns = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'reservations' AND column_name = 'telegram_user_id'`,
    );
    expect(columns.rows).toEqual([]);
    const indexes = await pool.query(`SELECT indexname FROM pg_indexes WHERE indexname = 'reservations_telegram_user_id_idx'`);
    expect(indexes.rows).toEqual([]);
  });

  it("leaves the channel an enum of web and phone only", async () => {
    const { rows } = await pool.query(
      `SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_type.oid = enumtypid WHERE typname = 'reservation_channel' ORDER BY enumsortorder`,
    );
    expect(rows).toEqual([{ enumlabel: "web" }, { enumlabel: "phone" }]);
    await expect(
      pool.query(`UPDATE reservations SET channel = 'telegram' WHERE pickup_code = 'R-1001'`),
    ).rejects.toThrow(/invalid input value for enum/);
  });
});
