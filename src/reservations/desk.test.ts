import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { payments, reservations, settings } from "@/db/schema";
import { asc } from "drizzle-orm";
import { resetClock, setNow } from "@/lib/clock";
import { loadDeskReservations, listDay, packingList } from "./desk";
import { type Catalog, insertCatalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";

const db = getDb();
const DAY = "2026-12-01"; // Tuesday
const NEXT_DAY = "2026-12-02";

let catalog: Catalog;
let rohlik: number; // 4,50 Kč
let kolac: number; // 25 Kč

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(settings);
  setNow(`${DAY}T10:00:00+01:00`);
});

afterEach(() => resetClock());

/** Inserts a Reservation row of our own (the service is not what is tested here). */
const insert = (row: NewRow = {}) => insertReservation(db, catalog, row);

const ids = (list: { id: number }[]) => list.map((r) => r.id);

describe("the day's list", () => {
  it("shows every field Staff need to confirm, call and hand out", async () => {
    const id = await insert({
      status: "pending",
      channel: "telegram",
      name: "Karolína Němcová",
      phone: "+420700000118",
      note: "Bez sezamu",
      pickupTime: "18:30",
      items: [
        [rohlik, 24, 450],
        [kolac, 2, 2500],
      ],
    });

    const [row] = await listDay(db, DAY);

    expect(row).toEqual({
      id,
      pickupCode: expect.stringMatching(/^R-\d{4}$/),
      status: "pending",
      paymentState: "unpaid",
      paidBy: null,
      refundDue: false,
      channel: "telegram",
      name: "Karolína Němcová",
      phone: "+420700000118",
      phoneVerifiedBy: null,
      note: "Bez sezamu",
      pickupDate: DAY,
      pickupTime: "18:30",
      items: [
        { productId: rohlik, name: "Rohlík", quantity: 24, unitPriceMinor: 450 },
        { productId: kolac, name: "Koláč", quantity: 2, unitPriceMinor: 2500 },
      ],
      totalMinor: 24 * 450 + 2 * 2500,
    });
  });

  it("says which Reservations were entered by Staff after a call: their number is verified, a website number is not", async () => {
    await insert({ channel: "phone", pickupTime: "10:00" });
    await insert({ channel: "web", pickupTime: "11:00" });

    const rows = await listDay(db, DAY);

    expect(rows.map((r) => [r.channel, r.phoneVerifiedBy])).toEqual([
      ["phone", "staff"],
      ["web", null],
    ]);
  });

  it("names the Products in the asked language", async () => {
    await insert();
    const [row] = await listDay(db, DAY, "en");
    expect(row.items[0].name).toBe("Roll");
  });

  it("lists only the chosen day and nothing on a day without Reservations", async () => {
    const today = await insert({ pickupDate: DAY });
    const tomorrow = await insert({ pickupDate: NEXT_DAY });
    expect(ids(await listDay(db, DAY))).toEqual([today]);
    expect(ids(await listDay(db, NEXT_DAY))).toEqual([tomorrow]);
    expect(await listDay(db, "2026-12-10")).toEqual([]);
  });

  it("puts the Reservations waiting for confirmation first, then everything else, each group by pickup time", async () => {
    const confirmedEarly = await insert({ status: "confirmed", pickupTime: "09:00" });
    const pendingLate = await insert({ status: "pending", pickupTime: "17:00" });
    const cancelled = await insert({ status: "cancelled", pickupTime: "10:30" });
    const pendingEarly = await insert({ status: "pending", pickupTime: "11:00" });
    const pickedUp = await insert({ status: "picked_up", pickupTime: "09:30" });

    const list = await listDay(db, DAY);

    expect(ids(list)).toEqual([pendingEarly, pendingLate, confirmedEarly, pickedUp, cancelled]);
    expect(list.map((r) => r.status)).toEqual(["pending", "pending", "confirmed", "picked_up", "cancelled"]);
  });

  it("breaks a tie of pickup times by id", async () => {
    const first = await insert({ pickupTime: "12:00" });
    const second = await insert({ pickupTime: "12:00" });
    expect(ids(await listDay(db, DAY))).toEqual([first, second]);
  });
});

describe("the view of rows of several days", () => {
  it("keeps each Reservation's items in their order, and the order of the rows, when the items were inserted interleaved", async () => {
    const a = await insert({ pickupTime: "09:00", items: [[rohlik, 1, 450], [kolac, 2, 2500]] });
    const b = await insert({ pickupTime: "10:00", items: [[kolac, 3, 2500], [rohlik, 4, 450]] });
    const c = await insert({ pickupTime: "11:00", items: [[rohlik, 5, 450]] });
    const rows = await db.select().from(reservations).orderBy(asc(reservations.id));

    const view = await loadDeskReservations(db, [rows[2], rows[0], rows[1]]);

    expect(ids(view)).toEqual([c, a, b]);
    expect(view.map((r) => r.items.map((i) => [i.productId, i.quantity]))).toEqual([
      [[rohlik, 5]],
      [[rohlik, 1], [kolac, 2]],
      [[kolac, 3], [rohlik, 4]],
    ]);
  });

  it("decides the No-show for each pickup date by its own closing instant", async () => {
    await insert({ status: "confirmed", pickupDate: DAY });
    await insert({ status: "confirmed", pickupDate: NEXT_DAY });
    await insert({ status: "confirmed", pickupDate: DAY });
    await insert({ status: "pending", pickupDate: NEXT_DAY });
    setNow(`${DAY}T21:00:00+01:00`); // DAY has closed, NEXT_DAY has not
    const rows = await db.select().from(reservations).orderBy(asc(reservations.id));

    const view = await loadDeskReservations(db, rows);

    expect(view.map((r) => r.status)).toEqual(["no_show", "confirmed", "no_show", "pending"]);
  });
});

describe("how a Reservation was paid", () => {
  /** A payment row of our own: a Reservation with `paymentState: "paid"` and a payment per entry. */
  async function paid(
    entries: { method: "card" | "bank_transfer"; refundDue?: boolean; refunded?: boolean }[],
    row: NewRow = {},
  ) {
    const id = await insert({ paymentState: entries.length > 0 ? "paid" : "unpaid", ...row });
    for (const [i, entry] of entries.entries()) {
      await db.insert(payments).values({
        reservationId: id,
        method: entry.method,
        externalId: `${entry.method}-${id}-${i}`,
        amountMinor: 900,
        paidAt: new Date(`${DAY}T09:00:00+01:00`),
        refundDue: entry.refundDue ?? false,
        refundedAt: entry.refunded ? new Date(`${DAY}T09:30:00+01:00`) : null,
      });
    }
    return id;
  }

  it("says card or transfer for a paid Reservation, and whether the payment is to be given back", async () => {
    const byCard = await paid([{ method: "card" }], { pickupTime: "09:00" });
    const byTransfer = await paid([{ method: "bank_transfer" }], { pickupTime: "10:00" });
    const due = await paid([{ method: "bank_transfer", refundDue: true }], { status: "cancelled", pickupTime: "11:00" });

    const rows = await listDay(db, DAY);

    expect(rows.map((r) => [r.id, r.paidBy, r.refundDue])).toEqual([
      [byCard, "card", false],
      [byTransfer, "bank_transfer", false],
      [due, "bank_transfer", true],
    ]);
  });

  it("shows the oldest payment that is not refunded", async () => {
    await paid([{ method: "card", refunded: true }, { method: "bank_transfer" }, { method: "card" }]);
    expect((await listDay(db, DAY))[0]).toMatchObject({ paidBy: "bank_transfer" });
  });

  it("says nothing for an unpaid or a refunded Reservation, or one marked paid with no payment row", async () => {
    await insert({ pickupTime: "09:00" });
    await paid([{ method: "bank_transfer", refundDue: true, refunded: true }], { paymentState: "refunded", status: "cancelled", pickupTime: "10:00" });
    await insert({ paymentState: "paid", pickupTime: "11:00" });

    const rows = await listDay(db, DAY);

    expect(rows.map((r) => [r.paymentState, r.paidBy, r.refundDue])).toEqual([
      ["unpaid", null, false],
      ["refunded", null, false],
      ["paid", null, false],
    ]);
  });

  it("asks the database no more often for a long day than for a short one", async () => {
    await paid([{ method: "card" }]);
    const spy = vi.spyOn(db, "select");
    await listDay(db, DAY);
    const one = spy.mock.calls.length;

    for (let i = 0; i < 4; i++) await paid([{ method: "bank_transfer" }]);
    spy.mockClear();
    await listDay(db, DAY);

    expect(spy.mock.calls.length).toBe(one);
    spy.mockRestore();
  });
});

describe("No-shows", () => {
  const at = (time: string, date = DAY) => setNow(`${date}T${time}:00+01:00`);

  it("shows a confirmed Reservation as confirmed at 20:59 on its pickup day", async () => {
    await insert({ status: "confirmed" });
    at("20:59");
    expect((await listDay(db, DAY))[0].status).toBe("confirmed");
  });

  it("shows it as a No-show from 21:00 and on later days", async () => {
    await insert({ status: "confirmed" });
    at("21:00");
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
    at("08:00", NEXT_DAY);
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
  });

  it("does the same for a Reservation that was never confirmed, and puts it with the rest, not first", async () => {
    const pending = await insert({ status: "pending", pickupTime: "17:00" });
    const confirmed = await insert({ status: "confirmed", pickupTime: "09:00" });
    at("21:00");
    const list = await listDay(db, DAY);
    expect(ids(list)).toEqual([confirmed, pending]);
    expect(list.map((r) => r.status)).toEqual(["no_show", "no_show"]);
  });

  it("never shows a picked-up or cancelled Reservation as a No-show", async () => {
    await insert({ status: "picked_up", pickupTime: "09:00" });
    await insert({ status: "cancelled", pickupTime: "10:00" });
    at("23:00", NEXT_DAY);
    expect((await listDay(db, DAY)).map((r) => r.status)).toEqual(["picked_up", "cancelled"]);
  });

  it("uses the closing time of the settings", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "18:00", afterCutoffSharePercent: 50 });
    await insert({ status: "confirmed" });
    at("17:59");
    expect((await listDay(db, DAY))[0].status).toBe("confirmed");
    at("18:00");
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
  });
});

describe("the packing list", () => {
  const hours = async (date = DAY) => (await packingList(db, date)).map((h) => h.hour);

  it("groups the day's Reservations by pickup hour, in order of the hours", async () => {
    const evening = await insert({ pickupTime: "18:05" });
    const quarterToThree = await insert({ pickupTime: "14:45" });
    const three = await insert({ pickupTime: "15:00" });
    const lateThree = await insert({ pickupTime: "15:45" });
    const earlyThree = await insert({ pickupTime: "15:00" });

    const list = await packingList(db, DAY);

    // 14:45 and 15:00 are different hours, 15:00 and 15:45 the same one.
    expect(list.map((h) => h.hour)).toEqual(["14:00", "15:00", "18:00"]);
    expect(list.map((h) => ids(h.reservations))).toEqual([
      [quarterToThree],
      [three, earlyThree, lateThree],
      [evening],
    ]);
  });

  it("shows each Reservation with its code, name, time, status and items", async () => {
    await insert({
      status: "pending",
      name: "Karolína Němcová",
      pickupTime: "18:30",
      items: [
        [rohlik, 24, 450],
        [kolac, 2, 2500],
      ],
    });
    const [hour] = await packingList(db, DAY);
    expect(hour.reservations).toHaveLength(1);
    expect(hour.reservations[0]).toMatchObject({
      pickupCode: expect.stringMatching(/^R-\d{4}$/),
      name: "Karolína Němcová",
      pickupTime: "18:30",
      status: "pending",
      items: [
        { name: "Rohlík", quantity: 24 },
        { name: "Koláč", quantity: 2 },
      ],
    });
  });

  it("lists only what is still to prepare: pending and confirmed, not picked up or cancelled", async () => {
    const confirmed = await insert({ status: "confirmed", pickupTime: "09:00" });
    const pending = await insert({ status: "pending", pickupTime: "09:30" });
    await insert({ status: "picked_up", pickupTime: "09:10" });
    await insert({ status: "cancelled", pickupTime: "09:20" });
    const list = await packingList(db, DAY);
    expect(list.flatMap((h) => ids(h.reservations))).toEqual([confirmed, pending]);
  });

  it("leaves out a No-show", async () => {
    await insert({ status: "confirmed", pickupTime: "09:00" });
    setNow(`${DAY}T21:00:00+01:00`);
    expect(await packingList(db, DAY)).toEqual([]);
  });

  it("is empty for a day without Reservations, and keeps the days apart", async () => {
    const tomorrow = await insert({ pickupDate: NEXT_DAY, pickupTime: "10:00" });
    expect(await hours(DAY)).toEqual([]);
    expect((await packingList(db, NEXT_DAY)).flatMap((h) => ids(h.reservations))).toEqual([tomorrow]);
  });
});
