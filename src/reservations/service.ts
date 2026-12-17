/**
 * The Reservation service: the one place that creates, reads and cancels Reservations. The website,
 * Staff phone entry and the Telegram bot (inside the transaction that takes the bot's cart) call it.
 */

import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { loadAvailabilityInput, loadClosesAt } from "@/db/availability";
import type { Database, Tx } from "@/db/client";
import { bakeRunKeys, lockBakeRuns } from "@/db/locks";
import { payments, products, reservationItems, reservations } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { type CartLine, earliestPickup, isBookable, type Pickup, runFor } from "@/lib/availability";
import { MAX_QUANTITY } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import { normalizePhone } from "@/lib/phone";
import { earliestCutoff, itemsOf, type PaymentMethod, paidWith, refundPayment } from "@/payments/service";
import type { CardPayments } from "@/payments/stripe";
import { loadSettings } from "@/settings/service";
import { isAccessToken } from "./access-token";
import { enteredByStaff } from "./channel";
import { NAME_MAX, NOTE_MAX } from "./fields";
import { decideByLimits, type LimitDecision, totalMinor } from "./limits";
import { generatePickupCode, hasFreeCode } from "./pickup-code";
import { isNoShow, isOpen, OPEN_STATUSES } from "./status";
import { standingOf } from "./trust";

export type Channel = (typeof reservations.channel.enumValues)[number];
export type ReservationStatus = (typeof reservations.status.enumValues)[number];
export type PaymentState = (typeof reservations.paymentState.enumValues)[number];

// Postgres matches the index predicate as written, so it must be literals, not parameters.
const OPEN_STATUS_LITERALS = sql.raw(OPEN_STATUSES.map((status) => `'${status}'`).join(", "));
/** How many Pickup Codes to try before giving up. */
const CODE_ATTEMPTS = 20;

export type NewReservation = {
  channel: Channel;
  /** The Telegram account of a Reservation from the bot (channel "telegram") or from the Mini App (channel "web"). */
  telegramUserId?: number;
  /** The signed-in Customer of the website (Google or Telegram sign-in). */
  userId?: string;
  name: string;
  /** As typed: it is normalised to E.164 here. */
  phone: string;
  note: string;
  lines: CartLine[];
  pickup: Pickup;
};

export type InvalidField = "name" | "phone" | "note" | "lines" | "pickup";

export type CreateResult =
  | { kind: "created"; id: number; pickupCode: string; accessToken: string; status: "confirmed" | "pending" }
  /** Over the largest limit: nothing was created, the Customer must phone the bakery. */
  | { kind: "call_us" }
  /** A line does not fit (or the pickup is gone): `next` is the earliest pickup where everything does. */
  | { kind: "unavailable"; next: Pickup | null; productIds: number[] }
  | { kind: "invalid"; fields: InvalidField[] };

export type CreateOptions = {
  /**
   * The Pickup Code generator, given the codes that are taken. Tests inject their own: a taken code it returns is
   * skipped and it is asked again.
   */
  pickupCode?: (taken: ReadonlySet<string>) => string;
  /** The caller (`createReservations`) has already locked this Reservation's Bake Runs, so it does not lock them again. */
  locksHeld?: boolean;
};

const DATE_FORMAT = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * A pickup that can be talked about at all: a calendar date that exists and a time from 00:00 to 23:59. Whether the
 * bakery can serve it is the availability rules' to say. Anything else would make the lock or `pragueInstant` throw.
 */
function isPickupShape({ date, time }: Pickup): boolean {
  if (!DATE_FORMAT.test(date) || !TIME_FORMAT.test(time)) return false;
  // A day that is not in its month ("02-30") would roll over to the next one, and a month of 99 is not a date at all.
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/**
 * Creates a Reservation. Prices come from the Products, never from the caller. The limits and the Customer's
 * standing (Regular, recent No-shows: the trust rule of ADR 0002, `standingOf`) decide
 * between confirmed, pending and "call us", except for a Reservation that Staff enter (the channel
 * "phone"): it is always confirmed, also above the largest limit. Validation, the availability and the
 * lock apply to every channel. The run's quantity is checked and the Reservation is
 * inserted in one transaction that first locks every (Product, bake date), so two Reservations for
 * the last pieces of a run take turns.
 */
export async function createReservation(
  db: Pick<Database, "select" | "transaction">,
  input: NewReservation,
  options: CreateOptions = {},
): Promise<CreateResult> {
  const name = input.name.trim();
  const note = input.note.trim();
  const phone = normalizePhone(input.phone);
  const productIds = input.lines.map((l) => l.productId);

  const invalid: InvalidField[] = [];
  if (name.length < 1 || name.length > NAME_MAX) invalid.push("name");
  if (phone === null) invalid.push("phone");
  if (note.length > NOTE_MAX) invalid.push("note");
  if (
    input.lines.length === 0 ||
    new Set(productIds).size !== productIds.length ||
    input.lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QUANTITY)
  ) {
    invalid.push("lines");
  }
  if (!isPickupShape(input.pickup)) invalid.push("pickup");

  const found = invalid.includes("lines")
    ? []
    : await db
        .select({ id: products.id, priceMinor: products.priceMinor })
        .from(products)
        .where(inArray(products.id, productIds));
  const prices = new Map(found.map((p) => [p.id, p.priceMinor]));
  if (!invalid.includes("lines") && prices.size !== productIds.length) invalid.push("lines");
  if (invalid.length > 0 || phone === null) return { kind: "invalid", fields: invalid };

  const priced = input.lines.map((l) => ({ ...l, unitPriceMinor: prices.get(l.productId)! }));

  const generate = options.pickupCode ?? generatePickupCode;
  return db.transaction(async (tx): Promise<CreateResult> => {
    // The limits and the Customer's record are read inside the transaction, so a change the owner has just saved, and
    // a Reservation that was picked up a moment ago apply at once. The trust rule may keep this early reading.
    const decision = enteredByStaff(input.channel)
      ? "confirmed"
      : await decideForCustomer(tx, input, phone, priced, now());
    if (decision === "call_us") return { kind: "call_us" };

    // The lock comes before the availability is read, so a Reservation that waits for it sees the winner's pieces.
    if (!options.locksHeld) await lockBakeRuns(tx, bakeRunKeys(productIds, [input.pickup.date]));

    // The clock is read after the lock: a Reservation that waited for it across a Cutoff was made after the Cutoff.
    const at = now();

    const availability = await loadAvailabilityInput(tx, at);
    if (!isBookable(availability, input.pickup)) {
      return { kind: "unavailable", next: earliestPickup(availability, input.lines, input.pickup), productIds: [] };
    }
    const runs = input.lines.map((line) => ({ line, run: runFor(availability, line.productId, input.pickup) }));
    const tooMany = runs.filter(
      ({ line, run }) => run === null || (run.available !== null && line.quantity > run.available),
    );
    if (tooMany.length > 0) {
      return {
        kind: "unavailable",
        next: earliestPickup(availability, input.lines, input.pickup),
        productIds: tooMany.map(({ line }) => line.productId),
      };
    }

    const created = await insertWithFreshCode(tx, generate, pragueDate(at), {
      status: decision,
      channel: input.channel,
      telegramUserId: input.telegramUserId ?? null,
      userId: input.userId ?? null,
      customerName: name,
      customerPhone: phone,
      note: note === "" ? null : note,
      pickupDate: input.pickup.date,
      pickupTime: input.pickup.time,
      createdAt: at,
    });
    await tx.insert(reservationItems).values(
      runs.map(({ line, run }) => ({
        reservationId: created.id,
        productId: line.productId,
        quantity: line.quantity,
        unitPriceMinor: prices.get(line.productId)!,
        bakeDate: run!.bakeDate,
        ovenTime: run!.ovenTime,
      })),
    );
    return {
      kind: "created",
      id: created.id,
      pickupCode: created.pickupCode,
      accessToken: created.accessToken,
      status: decision,
    };
  });
}

export type CreateManyResult =
  | { kind: "created"; created: Extract<CreateResult, { kind: "created" }>[] }
  /** The input at `index` was not created, so nothing was: `result` says why. */
  | { kind: "failed"; index: number; result: Exclude<CreateResult, { kind: "created" }> };

/** Thrown inside the transaction of `createReservations` to roll it back; caught outside it. */
class PartFailed extends Error {
  constructor(
    readonly index: number,
    readonly result: Exclude<CreateResult, { kind: "created" }>,
  ) {
    super("A Reservation of the batch was not created");
  }
}

/**
 * Creates a Reservation for every input, in order, in one transaction: all of them or none. The first that is not
 * created rolls everything back and is reported with its index. The bake-run locks of every input (its own
 * Products on its own day, nothing more) are taken first, in one statement and in the sorted order of
 * `lockBakeRuns`, so two batches never wait for each other in a circle. Each `createReservation` then runs as a
 * savepoint of the transaction, without locking again, and sees the pieces of the ones before it.
 */
export async function createReservations(
  db: Pick<Database, "transaction">,
  inputs: NewReservation[],
  options: CreateOptions = {},
): Promise<CreateManyResult> {
  const lockable = inputs.filter((input) => isPickupShape(input.pickup));
  try {
    return await db.transaction(async (tx): Promise<CreateManyResult> => {
      await lockBakeRuns(
        tx,
        lockable.flatMap((input) =>
          bakeRunKeys(
            input.lines.map((l) => l.productId),
            [input.pickup.date],
          ),
        ),
      );
      const created: Extract<CreateResult, { kind: "created" }>[] = [];
      for (const [index, input] of inputs.entries()) {
        const result = await createReservation(tx, input, { ...options, locksHeld: true });
        if (result.kind !== "created") throw new PartFailed(index, result);
        created.push(result);
      }
      return { kind: "created", created };
    });
  } catch (error) {
    if (error instanceof PartFailed) return { kind: "failed", index: error.index, result: error.result };
    throw error;
  }
}

/** The limits and the Customer's standing (the trust rule, ADR 0002) decide what happens to a Reservation. */
async function decideForCustomer(
  tx: Tx,
  input: NewReservation,
  phone: string,
  priced: Parameters<typeof decideByLimits>[0],
  at: Date,
): Promise<LimitDecision> {
  const limits = await loadSettings(tx);
  const customer = {
    channel: input.channel,
    userId: input.userId ?? null,
    telegramUserId: input.telegramUserId ?? null,
    phone,
  };
  return decideByLimits(priced, limits, await standingOf(tx, customer, limits, at));
}

/**
 * Inserts the Reservation with a Pickup Code that no open Reservation of its pickup day has. A code is held by an
 * open Reservation (a No-show stays open in the database) from now until its pickup day, so only open Reservations
 * of today and later are read, in one query; the generator picks among the other codes. When every code is held
 * somewhere, only the codes held on the pickup day itself count. Two Reservations of different days that are made at
 * the same moment may then share a code, and the counter search lists both, sorted by date: that is accepted.
 *
 * A taken code does not abort the transaction: the partial unique index on (code, pickup day) makes the insert do
 * nothing, the code is added to the taken ones (a Reservation took it a moment ago) and the next one is tried.
 */
async function insertWithFreshCode(
  tx: Tx,
  generate: (taken: ReadonlySet<string>) => string,
  today: string,
  values: Omit<typeof reservations.$inferInsert, "pickupCode">,
): Promise<{ id: number; pickupCode: string; accessToken: string }> {
  const held = await tx
    .select({ pickupCode: reservations.pickupCode, pickupDate: reservations.pickupDate })
    .from(reservations)
    .where(and(inArray(reservations.status, [...OPEN_STATUSES]), gte(reservations.pickupDate, today)));
  const takenAnywhere = new Set(held.map((row) => row.pickupCode));
  const takenOnTheDay = new Set(held.filter((row) => row.pickupDate === values.pickupDate).map((row) => row.pickupCode));
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const taken = hasFreeCode(takenAnywhere) ? takenAnywhere : takenOnTheDay;
    const pickupCode = generate(taken);
    if (taken.has(pickupCode)) continue;
    const [row] = await tx
      .insert(reservations)
      .values({ ...values, pickupCode })
      .onConflictDoNothing({
        target: [reservations.pickupCode, reservations.pickupDate],
        // The partial unique index of the schema: open Reservations only.
        where: sql`${reservations.status} IN (${OPEN_STATUS_LITERALS})`,
      })
      .returning({ id: reservations.id, pickupCode: reservations.pickupCode, accessToken: reservations.accessToken });
    if (row) return row;
    takenAnywhere.add(pickupCode);
    takenOnTheDay.add(pickupCode);
  }
  throw new Error(`No free Pickup Code after ${CODE_ATTEMPTS} attempts`);
}

export type ReservationView = {
  id: number;
  pickupCode: string;
  /** "no_show" is derived (see `isNoShow`), never stored. */
  status: ReservationStatus | "no_show";
  name: string;
  phone: string;
  note: string | null;
  pickup: Pickup;
  items: { productId: number; name: string; quantity: number; unitPriceMinor: number }[];
  totalMinor: number;
  /** "unpaid": the total is paid at the counter. */
  paymentState: PaymentState;
  /** How a "paid" Reservation was paid (its oldest payment not refunded); null otherwise. */
  paidBy: PaymentMethod | null;
  /** A "paid" Reservation whose payment is to be given back (cancelled before the Cutoff): for a transfer, Staff do it by hand. */
  refundDue: boolean;
  /**
   * For a paid Reservation: the earliest Cutoff of its Bake Runs. Cancelling before it gives the money back
   * automatically. Null: not paid, or no Cutoff is known (then the refund has no limit).
   */
  refundUntil: Date | null;
};

export { isAccessToken };

/** A Reservation by its access token (the secret of the confirmation link), or null when there is none. */
export async function getReservation(
  db: Database,
  accessToken: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<ReservationView | null> {
  if (!isAccessToken(accessToken)) return null;
  const [row] = await db.select().from(reservations).where(eq(reservations.accessToken, accessToken.toLowerCase()));
  if (!row) return null;
  const items = await db
    .select({
      productId: reservationItems.productId,
      name: products.name,
      quantity: reservationItems.quantity,
      unitPriceMinor: reservationItems.unitPriceMinor,
    })
    .from(reservationItems)
    .innerJoin(products, eq(reservationItems.productId, products.id))
    .where(eq(reservationItems.reservationId, row.id))
    .orderBy(reservationItems.id);
  const noShow = isNoShow(row, await loadClosesAt(db), now());
  const paid = row.paymentState === "paid";
  const refundUntil = paid ? await earliestCutoff(db, await itemsOf(db, row.id)) : null;
  const payment = paid ? (await paidWith(db, [row.id])).get(row.id) : undefined;
  return {
    id: row.id,
    pickupCode: row.pickupCode,
    status: noShow ? "no_show" : row.status,
    name: row.customerName,
    phone: row.customerPhone,
    note: row.note,
    pickup: { date: row.pickupDate, time: row.pickupTime },
    items: items.map((i) => ({ ...i, name: localize(i.name, locale) })),
    totalMinor: totalMinor(items),
    paymentState: row.paymentState,
    paidBy: payment?.method ?? null,
    refundDue: payment?.refundDue ?? false,
    refundUntil,
  };
}

/**
 * Cancels a Reservation by its access token, but only while it is open (pending or confirmed) and
 * its pickup day has not closed: a second cancel changes nothing, a picked-up Reservation stays
 * picked up, and a No-show stays a No-show (ADR 0002: Guests must not be able to erase it).
 * Returns whether it cancelled. Nothing else is needed to return the pieces: availability counts
 * every Reservation that is not cancelled.
 *
 * A paid Reservation is refunded when it is cancelled before the earliest Cutoff of its items (or when none is
 * known): its payments are marked as due in the same transaction, under the lock of the Reservation row (so two
 * cancellations make one refund), and a card payment is given back after it commits. When Stripe fails the cancellation
 * stands, the payment stays "paid", and Staff refund it by hand. A bank transfer is always sent back by Staff: it stays
 * "paid" and due. From the Cutoff on nothing is marked or refunded.
 */
export async function cancelReservation(db: Database, card: CardPayments, accessToken: string): Promise<boolean> {
  if (!isAccessToken(accessToken)) return false;
  const token = accessToken.toLowerCase();
  const outcome = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(reservations).where(eq(reservations.accessToken, token)).for("update");
    const at = now();
    if (!row || !isOpen(row.status) || isNoShow(row, await loadClosesAt(tx), at)) return null;
    await tx.update(reservations).set({ status: "cancelled", cancelledAt: at }).where(eq(reservations.id, row.id));
    if (row.paymentState !== "paid") return { due: [] };
    const cutoff = await earliestCutoff(tx, await itemsOf(tx, row.id));
    if (cutoff !== null && at >= cutoff) return { due: [] };
    const due = await tx
      .update(payments)
      .set({ refundDue: true })
      .where(and(eq(payments.reservationId, row.id), isNull(payments.refundedAt)))
      .returning({ id: payments.id, method: payments.method });
    // Only a card payment is given back from here: a transfer stays "paid", due, until Staff send it back from the bank.
    return { due: due.filter((payment) => payment.method === "card").map((payment) => payment.id) };
  });
  if (!outcome) return false;

  for (const id of outcome.due) {
    try {
      await refundPayment(db, card, id);
    } catch (error) {
      // The name of the error only: its message may have a SQL statement with values in it.
      console.error(`payments: the refund of a cancelled Reservation failed (${error instanceof Error ? error.name : "error"})`);
    }
  }
  return true;
}

/** What a Staff status change did. `pickupDate` says which day of the desk to show afterwards. */
export type StatusChange = { kind: "changed" | "unchanged"; pickupDate: string } | { kind: "not_found" };

/**
 * Moves a Reservation from one of the statuses in `from` to `to`, and only that: a Reservation in
 * any other status, or whose pickup day has closed (a No-show), is left as it is. The UPDATE is
 * conditional on the status, so a second click, or two Staff clicking at once, changes it once.
 */
async function changeStatus(
  db: Database,
  id: number,
  from: readonly ReservationStatus[],
  to: ReservationStatus,
): Promise<StatusChange> {
  const [row] = await db
    .select({ status: reservations.status, pickupDate: reservations.pickupDate })
    .from(reservations)
    .where(eq(reservations.id, id));
  if (!row) return { kind: "not_found" };
  const at = now();
  if (isNoShow(row, await loadClosesAt(db), at)) return { kind: "unchanged", pickupDate: row.pickupDate };
  const changed = await db
    .update(reservations)
    .set(to === "cancelled" ? { status: to, cancelledAt: at } : { status: to })
    .where(and(eq(reservations.id, id), inArray(reservations.status, [...from])))
    .returning({ id: reservations.id });
  return { kind: changed.length > 0 ? "changed" : "unchanged", pickupDate: row.pickupDate };
}

/** Staff confirm a pending Reservation (after calling the Customer). */
export const confirmReservation = (db: Database, id: number) => changeStatus(db, id, ["pending"], "confirmed");

/**
 * Staff decline a pending Reservation. It is cancelled, and its pieces return to the Counter Stock
 * by themselves: availability counts every Reservation that is not cancelled.
 */
export const declineReservation = (db: Database, id: number) => changeStatus(db, id, ["pending"], "cancelled");

/**
 * Staff hand a Reservation over at the counter: it becomes picked up. Any open Reservation may be
 * handed over, a pending one too (the Customer is standing there) and one for a later day (Staff
 * decide). A No-show, a cancelled Reservation and a picked-up one are left as they are.
 */
export const pickUpReservation = (db: Database, id: number) => changeStatus(db, id, OPEN_STATUSES, "picked_up");
