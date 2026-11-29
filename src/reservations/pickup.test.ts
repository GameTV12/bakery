import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { reservations, settings } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation } from "../../tests/support/reservation-rows";
import { getCounterReservation } from "./counter";
import { pickUpReservation } from "./service";

// Staff marking a Reservation picked up at the counter. Rows are inserted, and the result is read
// back through the pickup view's own read, `getCounterReservation`.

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

const statusOf = async (id: number) => (await getCounterReservation(db, id))?.status;

describe("picking up", () => {
  it("turns a confirmed Reservation into a picked-up one and says which day it was for", async () => {
    const id = await insertReservation(db, catalog, { status: "confirmed" });
    expect(await pickUpReservation(db, id)).toEqual({ kind: "changed", pickupDate: DAY });
    expect(await statusOf(id)).toBe("picked_up");
  });

  it("changes nothing the second time", async () => {
    const id = await insertReservation(db, catalog);
    await pickUpReservation(db, id);
    expect(await pickUpReservation(db, id)).toEqual({ kind: "unchanged", pickupDate: DAY });
    expect(await statusOf(id)).toBe("picked_up");
  });

  it("hands over a pending Reservation too: the Customer is standing at the counter", async () => {
    const id = await insertReservation(db, catalog, { status: "pending" });
    expect((await pickUpReservation(db, id)).kind).toBe("changed");
    expect(await statusOf(id)).toBe("picked_up");
  });

  it("lets a Reservation for a later day be picked up early", async () => {
    const id = await insertReservation(db, catalog, { pickupDate: "2026-12-03" });
    expect((await pickUpReservation(db, id)).kind).toBe("changed");
    expect(await statusOf(id)).toBe("picked_up");
  });

  it("refuses a cancelled Reservation", async () => {
    const id = await insertReservation(db, catalog, { status: "cancelled" });
    expect((await pickUpReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe("cancelled");
  });

  it("refuses a No-show: an open Reservation whose pickup day has closed", async () => {
    const id = await insertReservation(db, catalog, { status: "confirmed" });
    setNow(`${DAY}T21:00:00+01:00`);
    expect((await pickUpReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe("no_show");
  });

  it("still hands over at 20:59 on the pickup day", async () => {
    const id = await insertReservation(db, catalog);
    setNow(`${DAY}T20:59:00+01:00`);
    expect((await pickUpReservation(db, id)).kind).toBe("changed");
  });

  it("says when there is no such Reservation", async () => {
    expect(await pickUpReservation(db, 999_999)).toEqual({ kind: "not_found" });
  });
});
