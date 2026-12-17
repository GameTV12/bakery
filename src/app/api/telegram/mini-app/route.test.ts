import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { reservations } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation } from "../../../../../tests/support/reservation-rows";
import { initDataOf, signInitData, TEST_BOT_TOKEN } from "../../../../../tests/support/init-data";
import { POST } from "./route";

const db = getDb();
const NOW = new Date("2026-12-01T10:00:00+01:00");
const HOUR = 3_600_000;
const LUCIE = { id: 279058397, first_name: "Lucie", last_name: "Nováková" };
// The vector of init-data.test.ts, signed by Python for the same token.
const VECTOR =
  "query_id=AAHdF6IQAAAAAN0XohDhrOrc&user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Lucie%22%2C%22last_name%22%3A%22Nov%C3%A1kov%C3%A1%22%2C%22username%22%3A%22lucie_n%22%2C%22language_code%22%3A%22cs%22%2C%22allows_write_to_pm%22%3Atrue%2C%22photo_url%22%3A%22https%3A%5C%2F%5C%2Ft.me%5C%2Fi%5C%2Fuserpic%5C%2F320%5C%2Fx.svg%22%7D&auth_date=1796115600&signature=abc_DEF-123&hash=336b01f5f111f59505c8082c685a668f8ec2e06c2f2865030a384f062015d0d0";

let catalog: Catalog;

beforeAll(async () => {
  catalog = await insertCatalog(db);
});

beforeEach(async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", TEST_BOT_TOKEN);
  setNow(NOW);
  await db.delete(reservations);
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetClock();
});

const ask = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/telegram/mini-app", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/telegram/mini-app", () => {
  it("gives the name of the Telegram account, with no phone when it has never reserved", async () => {
    const response = await ask({ initData: VECTOR });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ name: "Lucie Nováková", phone: null });
  });

  it("gives the phone of the account's latest Reservation of the bot, whatever its status", async () => {
    const own = { telegramUserId: LUCIE.id, channel: "telegram" as const };
    await insertReservation(db, catalog, { ...own, phone: "+420601000001", createdAt: new Date("2026-11-20T08:00:00+01:00") });
    await insertReservation(db, catalog, { ...own, phone: "+420601000002", status: "cancelled", createdAt: new Date("2026-11-30T08:00:00+01:00") });
    // Same moment: the later id wins.
    await insertReservation(db, catalog, { ...own, phone: "+420601000003", status: "picked_up", createdAt: new Date("2026-11-25T08:00:00+01:00") });
    await insertReservation(db, catalog, { ...own, phone: "+420601000004", status: "picked_up", createdAt: new Date("2026-11-25T08:00:00+01:00") });

    expect(await (await ask({ initData: VECTOR })).json()).toEqual({ name: "Lucie Nováková", phone: "+420601000002" });

    await insertReservation(db, catalog, { ...own, phone: "+420601000005", status: "picked_up", createdAt: new Date("2026-11-30T08:00:00+01:00") });
    expect(await (await ask({ initData: VECTOR })).json()).toMatchObject({ phone: "+420601000005" });
  });

  it("never gives the phone of a web Reservation with the same account, nor of another account", async () => {
    await insertReservation(db, catalog, { channel: "web", telegramUserId: LUCIE.id, phone: "+420602000001" });
    await insertReservation(db, catalog, { channel: "telegram", telegramUserId: LUCIE.id + 1, phone: "+420602000002" });
    await insertReservation(db, catalog, { channel: "telegram", telegramUserId: null, phone: "+420602000003" });

    expect(await (await ask({ initData: VECTOR })).json()).toEqual({ name: "Lucie Nováková", phone: null });
  });

  it("answers 413 for a body over 16 KB, from the content-length or from the bytes, and 200 for one just under", async () => {
    const declared = await POST(
      new NextRequest("http://localhost/api/telegram/mini-app", {
        method: "POST",
        body: "{}",
        headers: { "content-length": String(16 * 1024 + 1) },
      }),
    );
    expect([declared.status, await declared.json()]).toEqual([413, { error: "too_large" }]);

    const huge = await ask({ initData: VECTOR, padding: "x".repeat(16 * 1024) });
    expect([huge.status, await huge.json()]).toEqual([413, { error: "too_large" }]);
    expect(huge.headers.get("cache-control")).toBe("no-store");

    expect((await ask({ initData: VECTOR, padding: "x".repeat(8 * 1024) })).status).toBe(200);
  });

  it("answers 401 to init data that is a changed byte, a wrong hash or older than 24 hours", async () => {
    const changed = VECTOR.replace("abc_DEF-123", "abc_DEF-124");
    const wrongHash = VECTOR.replace(/hash=[0-9a-f]+$/, `hash=${"0".repeat(64)}`);
    for (const initData of [changed, wrongHash]) {
      const response = await ask({ initData });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
      expect(response.headers.get("cache-control")).toBe("no-store");
    }

    setNow(new Date(NOW.getTime() + 24 * HOUR));
    expect((await ask({ initData: VECTOR })).status).toBe(200);
    setNow(new Date(NOW.getTime() + 24 * HOUR + 1000));
    expect((await ask({ initData: VECTOR })).status).toBe(401);
  });

  it("answers 401 to anything that is not valid init data, a non-string included, and when no token is set", async () => {
    for (const initData of ["", "rubbish", 5, null, ["a"], {}, undefined]) {
      expect((await ask({ initData })).status).toBe(401);
    }
    expect((await ask({})).status).toBe(401);
    expect((await ask({ initData: signInitData({ auth_date: "1796115600", user: JSON.stringify(LUCIE) }, "1:other-token") })).status).toBe(401);

    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect((await ask({ initData: initDataOf(LUCIE, NOW) })).status).toBe(401);
  });

  it("answers 400 to a body that is not a JSON object", async () => {
    for (const body of ["", "{nope", "5", "null", '"text"', "[1]"]) {
      expect((await ask(body)).status).toBe(400);
    }
  });
});
