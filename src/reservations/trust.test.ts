import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservations, settings, standardSchedule, user } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { loadSettings } from "@/settings/service";
import { type Catalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";
import { createReservation, type NewReservation } from "./service";
import { standingOf } from "./trust";

/**
 * The trust rule (ADR 0002) at `createReservation`: real Postgres, a fake clock, history rows written by hand. A Reservation's
 * outcome is what the Customer is told: confirmed, pending (waits for Staff) or call_us.
 */

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00"; // Tuesday, 90 days after 2026-09-02
const PICKUP = { date: "2026-12-02", time: "12:00" };

/** What the rows below use unless a test says otherwise. Nothing but the Customer under test has a number of its own. */
const OTHER_PHONE = "+420700000888";
/** A number that Staff entered after a call: the verified phone of a Customer. */
const PHONE_X = "+420700000201";
const PHONE_X_TYPED = "700 000 201";
const GUEST_PHONE = "700 000 301";

let catalog: Catalog;
let p1kc: number; // 1 Kč
let p250: number; // 250 Kč

async function addProduct(slug: string, priceMinor: number) {
  const [category] = await db.select().from(categories);
  const [row] = await db
    .insert(products)
    .values({ slug, categoryId: category.id, name: { cs: slug }, description: { cs: "" }, priceMinor })
    .returning({ id: products.id });
  await db.insert(standardSchedule).values({
    productId: row.id,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    ovenTime: "06:00",
    cutoffHours: 12,
    counterStock: 100_000,
  });
  return row.id;
}

beforeAll(async () => {
  await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } });
  p1kc = await addProduct("p-1-kc", 100);
  p250 = await addProduct("p-250-kc", 25_000);
  catalog = { rohlik: p1kc, kolac: p250 };
});

beforeEach(async () => {
  setNow(NOW);
  await db.delete(reservations);
  await db.delete(user); // the accounts of the users go with them
  await db.delete(settings);
});

afterEach(() => resetClock());

const line = (productId: number, quantity: number) => ({ productId, quantity });
const CART_500 = () => [line(p250, 2)];
const CART_501 = () => [line(p250, 2), line(p1kc, 1)];
const CART_1000 = () => [line(p250, 4)];
const CART_1001 = () => [line(p250, 4), line(p1kc, 1)];
const CART_11_PIECES = () => [line(p1kc, 11)];
const CART_2501 = () => [line(p250, 10), line(p1kc, 1)];

type Customer = Pick<NewReservation, "channel" | "userId" | "phone">;

const guest = (phone = GUEST_PHONE): Customer => ({ channel: "web", phone });

/** What a new Reservation of this Customer with these lines turns out as. */
async function outcome(customer: Customer, lines: NewReservation["lines"]) {
  const result = await createReservation(db, {
    name: "Jana Nováková",
    note: "",
    pickup: PICKUP,
    ...customer,
    lines,
  });
  return result.kind === "created" ? result.status : result.kind;
}

let rowNumber = 0;
/** A history row. Its own Pickup Code, so that it never meets one the service picks. */
const history = (overrides: NewRow) =>
  insertReservation(db, catalog, { pickupCode: `H-${++rowNumber}`, phone: OTHER_PHONE, ...overrides });
const pickedUp = (overrides: NewRow = {}) => history({ status: "picked_up", pickupDate: "2026-11-10", ...overrides });
/** A confirmed Reservation whose pickup day closed on 2026-11-20 at 21:00. */
const noShow = (overrides: NewRow = {}) => history({ status: "confirmed", pickupDate: "2026-11-20", ...overrides });

async function addUser(id: string, role: string | null = null) {
  await db.insert(user).values({ id, name: id, email: `${id}@bakery8.test`, emailVerified: true, role });
}

describe("No-shows", () => {
  const verified = (): Customer => ({ channel: "web", userId: "google-1", phone: "700 000 999" });
  const kinds = [
    {
      label: "a verified identity (a Google user)",
      customer: verified,
      add: (extra: NewRow = {}) => noShow({ userId: "google-1", ...extra }),
    },
    { label: "a Guest", customer: () => guest(), add: (extra: NewRow = {}) => noShow({ phone: "+420700000301", ...extra }) },
  ];

  describe.each(kinds)("of $label", ({ customer, add }) => {
    beforeEach(() => addUser("google-1"));

    it.each([
      { noShows: 0, status: "confirmed" },
      { noShows: 1, status: "confirmed" },
      { noShows: 2, status: "pending" },
      { noShows: 3, status: "pending" },
    ])("$noShows No-shows in the last 90 days: $status", async ({ noShows, status }) => {
      for (let i = 0; i < noShows; i++) await add({ pickupDate: `2026-11-${10 + i}` });
      expect(await outcome(customer(), CART_500())).toBe(status);
    });

    it("counts a No-show on day 90", async () => {
      await add({ pickupDate: "2026-11-20" });
      await add({ pickupDate: "2026-09-02" }); // exactly 90 days before 2026-12-01
      expect(await outcome(customer(), CART_500())).toBe("pending");
    });

    it("does not count a No-show on day 91", async () => {
      await add({ pickupDate: "2026-11-20" });
      await add({ pickupDate: "2026-09-01" });
      expect(await outcome(customer(), CART_500())).toBe("confirmed");
    });

    it("counts a pending Reservation that was never confirmed, not a cancelled one or one of today that is still open", async () => {
      await add({ status: "cancelled" });
      await add({ pickupDate: "2026-12-01" }); // today, 10:00: the day has not closed
      expect(await outcome(customer(), CART_500())).toBe("confirmed");
      await add({ status: "pending" });
      await add({ status: "pending", pickupDate: "2026-11-21" });
      expect(await outcome(customer(), CART_500())).toBe("pending");
    });

    it("follows a limit and a number of days that the owner has just changed", async () => {
      await add({ pickupDate: "2026-10-20" }); // 42 days ago
      expect(await outcome(customer(), CART_500())).toBe("confirmed");

      await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00", noShowLimit: 1 });
      expect(await outcome(customer(), CART_500())).toBe("pending");

      await db.update(settings).set({ noShowDays: 30 });
      expect(await outcome(customer(), CART_500())).toBe("confirmed");
    });
  });

  it("of a Guest are those of Guest Reservations with exactly that number", async () => {
    await noShow({ phone: "+420700000301" });
    await noShow({ phone: "+420700000301", pickupDate: "2026-11-19" });
    expect(await outcome(guest("700 000 302"), CART_500())).toBe("confirmed");
    expect(await outcome(guest("700 000 301"), CART_500())).toBe("pending");
    // Not Guest Reservations: Staff's call and a signed-in Customer.
    await db.delete(reservations);
    await addUser("google-1");
    await noShow({ phone: "+420700000301", channel: "phone" });
    await noShow({ phone: "+420700000301", userId: "google-1" });
    expect(await outcome(guest("700 000 301"), CART_500())).toBe("confirmed");
  });
});

describe("Regulars", () => {
  /** How a Customer is known: what makes a picked-up Reservation and a No-show theirs, and the Customer's request. */
  type Kind = {
    label: string;
    customer: Customer;
    setUp?: () => Promise<void>;
    pickedUp: () => Promise<number>;
    noShow: () => Promise<number>;
  };

  const kinds: Kind[] = [
    {
      label: "a Google user",
      customer: { channel: "web", userId: "google-1", phone: "700 000 999" },
      setUp: () => addUser("google-1"),
      pickedUp: () => pickedUp({ userId: "google-1" }),
      noShow: () => noShow({ userId: "google-1" }),
    },
  ];

  describe.each(kinds)("$label", (kind) => {
    beforeEach(async () => {
      await kind.setUp?.();
      await kind.pickedUp();
    });

    it("may reserve 1,000 Kč without paying and 1,001 Kč waits for Staff", async () => {
      expect(await outcome(kind.customer, CART_1000())).toBe("confirmed");
      expect(await outcome(kind.customer, CART_1001())).toBe("pending");
    });

    it("may reserve more than 10 pieces of one Product", async () => {
      expect(await outcome(kind.customer, CART_11_PIECES())).toBe("confirmed");
    });

    it("is sent to the phone above the prepaid ceiling", async () => {
      expect(await outcome(kind.customer, CART_2501())).toBe("call_us");
    });

    it("is back at the 500 Kč limit after one recent No-show", async () => {
      await kind.noShow();
      expect(await outcome(kind.customer, CART_1000())).toBe("pending");
      expect(await outcome(kind.customer, CART_11_PIECES())).toBe("pending");
      expect(await outcome(kind.customer, CART_500())).toBe("confirmed");
    });
  });

  it("is not a Regular with no picked-up Reservation, also with a confirmed one", async () => {
    await addUser("google-1");
    await history({ userId: "google-1", status: "confirmed", pickupDate: "2026-12-05" });
    await history({ userId: "google-1", status: "cancelled" });
    expect(await outcome({ channel: "web", userId: "google-1", phone: "700 000 999" }, CART_1000())).toBe("pending");
  });

  it("stays a Regular with a picked-up Reservation of any age", async () => {
    await addUser("google-1");
    await pickedUp({ userId: "google-1", pickupDate: "2024-01-05" });
    expect(await outcome({ channel: "web", userId: "google-1", phone: "700 000 999" }, CART_1000())).toBe("confirmed");
  });

  it("follows a Regular's ceiling that the owner has just changed", async () => {
    await addUser("google-1");
    await pickedUp({ userId: "google-1" });
    await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00", regularTotalMinor: 150_000 });
    expect(await outcome({ channel: "web", userId: "google-1", phone: "700 000 999" }, [line(p250, 6)])).toBe("confirmed");
    expect(await outcome({ channel: "web", userId: "google-1", phone: "700 000 999" }, [line(p250, 7)])).toBe("pending");
  });

  it("keeps the userId of the signed-in Customer on the Reservation", async () => {
    await addUser("google-1");
    const result = await createReservation(db, {
      channel: "web",
      userId: "google-1",
      name: "Jana",
      phone: "700 000 999",
      note: "",
      lines: CART_500(),
      pickup: PICKUP,
    });
    expect(result.kind).toBe("created");
    const [row] = await db.select({ userId: reservations.userId }).from(reservations);
    expect(row.userId).toBe("google-1");
  });
});

describe("Guests", () => {
  it("get the limits of a new Customer even when they type a Regular's number", async () => {
    await pickedUp({ channel: "phone", phone: PHONE_X });
    await addUser("google-1");
    await pickedUp({ userId: "google-1", phone: PHONE_X });
    expect(await outcome(guest(PHONE_X_TYPED), CART_500())).toBe("confirmed");
    expect(await outcome(guest(PHONE_X_TYPED), CART_501())).toBe("pending");
    expect(await outcome(guest(PHONE_X_TYPED), CART_11_PIECES())).toBe("pending");
  });

  describe("ADR 0002: whose No-shows count against whom", () => {
    beforeEach(async () => {
      // A Regular: she signed in with Google, typed PHONE_X, and has picked up before.
      await addUser("google-1");
      await pickedUp({ userId: "google-1", phone: PHONE_X });
    });
    const regular: Customer = { channel: "web", userId: "google-1", phone: PHONE_X_TYPED };

    it("a Guest's No-shows with her number leave her at 1,000 Kč, and the next Guest with it waits", async () => {
      await noShow({ phone: PHONE_X });
      await noShow({ phone: PHONE_X, pickupDate: "2026-11-19" });
      expect(await outcome(regular, CART_1000())).toBe("confirmed");
      expect(await outcome(guest(PHONE_X_TYPED), CART_500())).toBe("pending");
    });

    it("her own No-shows with her number do not count against a Guest with it", async () => {
      await noShow({ userId: "google-1", phone: PHONE_X });
      await noShow({ userId: "google-1", phone: PHONE_X, pickupDate: "2026-11-19" });
      expect(await outcome(guest(PHONE_X_TYPED), CART_500())).toBe("confirmed");
      expect(await outcome(regular, CART_500())).toBe("pending"); // they do count against her
    });
  });

  it("a typed phone on a signed-in Reservation does not give the Customer the history of that phone", async () => {
    await addUser("google-1");
    await pickedUp({ channel: "phone", phone: PHONE_X });
    const typed: Customer = { channel: "web", userId: "google-1", phone: PHONE_X_TYPED };
    expect(await outcome(typed, CART_1000())).toBe("pending"); // not a Regular

    await noShow({ channel: "phone", phone: PHONE_X });
    await noShow({ channel: "phone", phone: PHONE_X, pickupDate: "2026-11-19" });
    await noShow({ phone: PHONE_X });
    expect(await outcome(typed, CART_500())).toBe("confirmed"); // their No-shows are not theirs
  });
});

describe("a number that Staff entered", () => {
  const standing = async ({ channel, phone, userId }: Customer) =>
    standingOf(db, { channel, phone, userId: userId ?? null }, await loadSettings(db), new Date(NOW));
  const staffNumber: Customer = { channel: "phone", phone: PHONE_X };

  it("has as its history the phone Reservations with that number", async () => {
    await pickedUp({ channel: "phone", phone: PHONE_X });
    await noShow({ channel: "phone", phone: PHONE_X });
    await noShow({ channel: "phone", phone: OTHER_PHONE });
    expect(await standing(staffNumber)).toEqual({ regular: false, recentNoShows: 1 });

    await db.delete(reservations);
    await pickedUp({ channel: "phone", phone: PHONE_X });
    expect(await standing(staffNumber)).toEqual({ regular: true, recentNoShows: 0 });
  });

  it("does not take the website Reservations with that number", async () => {
    await pickedUp({ phone: PHONE_X });
    await noShow({ phone: PHONE_X });
    expect(await standing(staffNumber)).toEqual({ regular: false, recentNoShows: 0 });
  });
});

describe("no history merges with another", () => {
  it("keeps a signed-in Customer apart from a number that Staff entered", async () => {
    await addUser("google-1");
    await pickedUp({ channel: "phone", phone: PHONE_X });
    await pickedUp({ userId: "google-1", phone: PHONE_X });
    await noShow({ channel: "phone", phone: PHONE_X });
    await noShow({ channel: "phone", phone: PHONE_X, pickupDate: "2026-11-19" });
    // Her user has one pick-up and no No-show: the two No-shows of Staff's call are not hers.
    expect(await outcome({ channel: "web", userId: "google-1", phone: PHONE_X_TYPED }, CART_1000())).toBe("confirmed");
    const settingsRow = await loadSettings(db);
    expect(await standingOf(db, { channel: "phone", userId: null, phone: PHONE_X }, settingsRow, new Date(NOW))).toEqual({
      regular: false,
      recentNoShows: 2,
    });
  });

  it("keeps two users apart, also when they type the same number", async () => {
    await addUser("google-1");
    await addUser("google-2");
    await pickedUp({ userId: "google-1", phone: PHONE_X });
    expect(await outcome({ channel: "web", userId: "google-2", phone: PHONE_X_TYPED }, CART_1000())).toBe("pending");
  });
});

describe("Staff-entered Reservations", () => {
  it("skip the trust rule, with any number of No-shows", async () => {
    await noShow({ channel: "phone", phone: PHONE_X });
    await noShow({ channel: "phone", phone: PHONE_X, pickupDate: "2026-11-19" });
    await noShow({ channel: "phone", phone: PHONE_X, pickupDate: "2026-11-18" });
    expect(await outcome({ channel: "phone", phone: PHONE_X_TYPED }, [line(p250, 20)])).toBe("confirmed");
  });
});
