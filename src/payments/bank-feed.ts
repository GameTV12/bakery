/**
 * Bank transfers (ticket 19, QR Platba): the bank feed and the matcher that turns an incoming movement into a payment.
 * A real feed (the Fio API, see docs/features.md) and the demo's simulation give movements to `importMovements`: one code.
 * A movement that no Reservation can take stays unmatched, with no payment and no refund: the bakery resolves it by hand.
 * It takes the Reservation's lock like the rest of payments, and it must not import `reservations/service.ts` except for types.
 */

import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { bankMovements, payments, reservations } from "@/db/schema";
import { now } from "@/lib/clock";
import type { StatusChange } from "@/reservations/service";
import { reservationTotal, syncPaymentState, takesPayment } from "./service";
import { PAYMENT_CURRENCY, paymentOrder } from "./spayd";

/** One incoming payment as the bank reports it. Amounts are in haléře, always positive. */
export type BankMovement = {
  /** The bank's own id of the movement: the same payment has the same id however often it is given. */
  id: string;
  amountMinor: number;
  currency: string;
  /** As the sender typed it; null when there is none. */
  variableSymbol: string | null;
  receivedAt: Date;
};

/** Where movements come from. Incoming ones only; it may give ones that it gave before, the matcher counts each once. */
export type BankFeed = {
  incoming(): Promise<BankMovement[]>;
};

export type ImportResult = "matched" | "unmatched" | "duplicate";

const INT4_MAX = 2_147_483_647;

/** The Reservation id that a variable symbol names: digits only (leading zeros allowed) and an id that fits. */
function reservationIdOf(variableSymbol: string | null): number | null {
  if (variableSymbol === null || !/^\d+$/.test(variableSymbol)) return null;
  const id = Number(variableSymbol);
  return id >= 1 && id <= INT4_MAX ? id : null;
}

/**
 * Runs every movement of the feed, each in a transaction of its own, and says what became of each. The Reservation's row
 * is locked first. The movement is stored once by its id ("duplicate": nothing changes, also when its first time was
 * unmatched). The Reservation takes it when the currency is CZK and it takes the amount (`takesPayment`: open, not a
 * No-show, unpaid, the amount is its total): then it is paid by transfer, and a pending one is confirmed.
 */
export async function importMovements(db: Database, feed: BankFeed): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (const movement of await feed.incoming()) results.push(await importMovement(db, movement));
  return results;
}

function importMovement(db: Database, movement: BankMovement): Promise<ImportResult> {
  const reservationId = reservationIdOf(movement.variableSymbol);
  return db.transaction(async (tx): Promise<ImportResult> => {
    const [reservation] =
      reservationId === null ? [] : await tx.select().from(reservations).where(eq(reservations.id, reservationId)).for("update");

    const [stored] = await tx
      .insert(bankMovements)
      .values({
        movementId: movement.id,
        amountMinor: movement.amountMinor,
        currency: movement.currency,
        variableSymbol: movement.variableSymbol,
        receivedAt: movement.receivedAt,
      })
      .onConflictDoNothing({ target: bankMovements.movementId })
      .returning({ id: bankMovements.id });
    if (!stored) return "duplicate";

    const at = now();
    if (!reservation || movement.currency !== PAYMENT_CURRENCY) return "unmatched";
    if (!(await takesPayment(tx, reservation, movement.amountMinor, at))) return "unmatched";

    await tx.insert(payments).values({
      reservationId: reservation.id,
      method: "bank_transfer",
      externalId: movement.id,
      paymentIntentId: null,
      amountMinor: movement.amountMinor,
      paidAt: at,
    });
    await tx.update(reservations).set({ status: "confirmed" }).where(eq(reservations.id, reservation.id));
    await syncPaymentState(tx, reservation.id);
    await tx.update(bankMovements).set({ reservationId: reservation.id }).where(eq(bankMovements.id, stored.id));
    return "matched";
  });
}

/** What a Customer's bank would send for the code that the Reservation's page shows. */
class SimulatedBankFeed implements BankFeed {
  constructor(private readonly movement: BankMovement) {}
  incoming = async () => [this.movement];
}

/**
 * Demo only: Staff press a button instead of a Customer's bank. It builds the movement that the bank would send after the
 * Customer scanned the code (the payment order's amount, currency and variable symbol), and runs it through
 * `importMovements`, the code of a real feed. Its id is `DEMO-<Reservation id>`, so a second click is the same payment.
 */
export async function simulateIncomingPayment(db: Database, id: number): Promise<StatusChange> {
  const [row] = await db.select({ pickupDate: reservations.pickupDate }).from(reservations).where(eq(reservations.id, id));
  if (!row) return { kind: "not_found" };

  const amountMinor = await reservationTotal(db, id);
  const order = paymentOrder({ reservationId: id, amountMinor });
  const feed = new SimulatedBankFeed({
    id: `DEMO-${id}`,
    amountMinor,
    currency: order.currency,
    variableSymbol: order.variableSymbol,
    receivedAt: now(),
  });
  const [result] = await importMovements(db, feed);
  return { kind: result === "matched" ? "changed" : "unchanged", pickupDate: row.pickupDate };
}
