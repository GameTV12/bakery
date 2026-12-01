import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { reservations, settings } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";
import { getCounterReservation, isExactQuery, searchOpen } from "./counter";

// Finding a Reservation at the counter. Rows are inserted; the search is the public interface.

const db = getDb();
const DAY = "2026-12-01";
let catalog: Catalog;

beforeAll(async () => {
  catalog = await insertCatalog(db);
});

beforeEach(async () => {
  setNow(`${DAY}T10:00:00+01:00`);
  await db.delete(reservations);
  await db.delete(settings);
});

afterEach(() => resetClock());

const add = (row: NewRow = {}) => insertReservation(db, catalog, row);
const found = async (query: string) => (await searchOpen(db, query)).map((r) => r.id);

describe("searching by name", () => {
  it("finds a name without diacritics, in any case", async () => {
    const id = await add({ name: "Jan Novák" });
    await add({ name: "Eva Dvořáková" });
    expect(await found("novak")).toEqual([id]);
    expect(await found("NOVÁK")).toEqual([id]);
    expect(await found("nov")).toEqual([id]);
  });

  it("wants every word of the query, in any order", async () => {
    const id = await add({ name: "Jan Novák" });
    await add({ name: "Petr Novák" });
    expect(await found("novak jan")).toEqual([id]);
    expect(await found("  jan   novak ")).toEqual([id]);
    expect(await found("novak karel")).toEqual([]);
  });

  it("finds the characters Czech names are made of", async () => {
    const id = await add({ name: "Žofie Řezníčková" });
    expect(await found("zofie reznickova")).toEqual([id]);
    expect(await found("ŘEZNÍČKOVÁ")).toEqual([id]);
  });
});

describe("searching by phone", () => {
  it.each(["777 123 456", "777123456", "+420 777 123 456", "+420777123456", "00420777123456", "00420 777 123 456"])(
    "finds the Reservation by %s",
    async (typed) => {
      const id = await add({ phone: "+420777123456" });
      await add({ phone: "+420700000999" });
      expect(await found(typed)).toEqual([id]);
    },
  );

  it("does not find another number", async () => {
    await add({ phone: "+420777123456" });
    expect(await found("777 123 457")).toEqual([]);
  });
});

describe("searching by Pickup Code", () => {
  it.each(["R-4821", "r-4821", "R 4821", "R4821", "4821", " 4821 ", "r - 4821"])("finds the Reservation by %j", async (typed) => {
    const id = await add({ pickupCode: "R-4821" });
    await add({ pickupCode: "R-4822" });
    expect(await found(typed)).toEqual([id]);
  });

  it("finds an open Reservation by a code that an older picked-up one also had", async () => {
    const old = await add({ pickupCode: "R-4821", status: "picked_up", pickupDate: "2026-11-20" });
    const current = await add({ pickupCode: "R-4821", status: "confirmed" });
    expect(await found("R-4821")).toEqual([current]);
    expect(await getCounterReservation(db, old)).toMatchObject({ status: "picked_up" });
  });
});

describe("what is not found", () => {
  it("leaves out picked-up and cancelled Reservations", async () => {
    await add({ name: "Jana Svobodová", status: "picked_up" });
    await add({ name: "Jana Svobodová", status: "cancelled" });
    const open = await add({ name: "Jana Svobodová", status: "pending" });
    expect(await found("svobodova")).toEqual([open]);
  });

  it("leaves out a No-show: an open Reservation whose pickup day has closed", async () => {
    const id = await add({ name: "Jana Svobodová" });
    expect(await found("svobodova")).toEqual([id]);
    setNow(`${DAY}T20:59:00+01:00`);
    expect(await found("svobodova")).toEqual([id]);
    setNow(`${DAY}T21:00:00+01:00`);
    expect(await found("svobodova")).toEqual([]);
  });

  it("leaves out an open Reservation of an earlier day", async () => {
    await add({ name: "Jana Svobodová", pickupDate: "2026-11-30" });
    expect(await found("svobodova")).toEqual([]);
  });

  it("finds nothing for an empty or blank query", async () => {
    await add();
    expect(await found("")).toEqual([]);
    expect(await found("   ")).toEqual([]);
  });

  it("answers a very long query without trouble", async () => {
    await add({ name: "Jan Novák" });
    expect(await found("x".repeat(5000))).toEqual([]);
  });

  it("cuts the query at SEARCH_MAX characters", async () => {
    const id = await add({ name: "Jan Novák" });
    // The cut drops "zzz", which no name has.
    expect(await found(`novak${" ".repeat(200)}zzz`)).toEqual([id]);
  });
});

describe("the results", () => {
  it("carry what Staff need at the counter: items, total and payment state", async () => {
    const id = await add({
      name: "Karolína Němcová",
      phone: "+420700000118",
      pickupCode: "R-4821",
      pickupTime: "18:30",
      note: "Bez sezamu",
      items: [
        [catalog.rohlik, 24, 450],
        [catalog.kolac, 2, 2500],
      ],
    });
    expect(await searchOpen(db, "nemcova")).toEqual([
      {
        id,
        pickupCode: "R-4821",
        status: "confirmed",
        paymentState: "unpaid",
        paidBy: null,
        refundDue: false,
        channel: "web",
        name: "Karolína Němcová",
        phone: "+420700000118",
        phoneVerifiedBy: null,
        note: "Bez sezamu",
        pickupDate: DAY,
        pickupTime: "18:30",
        items: [
          { productId: catalog.rohlik, name: "Rohlík", quantity: 24, unitPriceMinor: 450 },
          { productId: catalog.kolac, name: "Koláč", quantity: 2, unitPriceMinor: 2500 },
        ],
        totalMinor: 24 * 450 + 2 * 2500,
      },
    ]);
  });

  it("show the payment state apart from the status", async () => {
    await add({ name: "Zaplatil Předem", status: "confirmed", paymentState: "paid" });
    expect((await searchOpen(db, "zaplatil"))[0]).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("name the Products in the asked language", async () => {
    await add({ name: "Jan Novák" });
    expect((await searchOpen(db, "novak", "en"))[0].items[0].name).toBe("Roll");
  });

  it("are sorted by pickup date, time and id", async () => {
    const late = await add({ name: "Novák", pickupDate: "2026-12-02", pickupTime: "09:00" });
    const afternoon = await add({ name: "Novák", pickupTime: "15:00" });
    const morningA = await add({ name: "Novák", pickupTime: "09:00" });
    const morningB = await add({ name: "Novák", pickupTime: "09:00" });
    expect(await found("novak")).toEqual([morningA, morningB, afternoon, late]);
  });
});

describe("getCounterReservation", () => {
  it("reads one Reservation in any status, a No-show as such", async () => {
    const id = await add({ status: "confirmed" });
    const cancelled = await add({ status: "cancelled" });
    expect(await getCounterReservation(db, id)).toMatchObject({ id, status: "confirmed" });
    expect(await getCounterReservation(db, cancelled)).toMatchObject({ id: cancelled, status: "cancelled" });
    setNow(`${DAY}T21:00:00+01:00`);
    expect(await getCounterReservation(db, id)).toMatchObject({ status: "no_show" });
  });

  it("answers null for an unknown id", async () => {
    expect(await getCounterReservation(db, 999_999)).toBeNull();
  });
});

describe("isExactQuery: is it a Pickup Code or a phone number?", () => {
  it.each(["R-4821", "r 4821", "4821", " 4821 ", "777 123 456", "+420 777 123 456", "00420777123456"])(
    "says yes for %j",
    (query) => {
      expect(isExactQuery(query)).toBe(true);
    },
  );

  it.each(["", "   ", "jan", "novak", "Jan Novák", "R-48", "12345", "777 123"])("says no for %j", (query) => {
    expect(isExactQuery(query)).toBe(false);
  });
});
