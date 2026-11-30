/** The bot's database access, in one place: which updates were taken, and what each chat remembers. */

import { and, eq, lt, sql } from "drizzle-orm";
import { type Conversation, parseConversation } from "@/assistant/conversation";
import type { Database, Queryable } from "@/db/client";
import { telegramChats, telegramUpdates } from "@/db/schema";
import { type CartState, keepProducts, parse, serialize } from "@/lib/cart";
import { now } from "@/lib/clock";
import { type CreateResult, createReservation } from "@/reservations/service";

/** Telegram keeps an update for 24 hours; its numbers may restart at random after a week. Twice the first is plenty. */
const UPDATE_KEPT_MS = 48 * 3_600_000;

/**
 * Takes an update: true for the first delivery, false for every repeat, also one that arrives at the same moment
 * (the insert of the second waits for the first). Rows older than 48 hours go, so an old number can come again.
 */
export async function claimUpdate(db: Database, updateId: number): Promise<boolean> {
  const at = now();
  await db.delete(telegramUpdates).where(lt(telegramUpdates.receivedAt, new Date(at.getTime() - UPDATE_KEPT_MS)));
  const taken = await db.insert(telegramUpdates).values({ updateId, receivedAt: at }).onConflictDoNothing().returning();
  return taken.length === 1;
}

type ChatState = { conversation: Conversation; cart: CartState; questionMessageId: number | null };

/**
 * What the chat remembers: the assistant's conversation, the cart and the newest question that can still be pressed
 * (the one `saveConversation` is given back later). Nothing yet is an empty state.
 */
export async function loadChat(db: Queryable, chatId: number): Promise<ChatState> {
  const [row] = await db.select().from(telegramChats).where(eq(telegramChats.chatId, chatId));
  return { conversation: parseConversation(readJson(row?.conversation)), cart: parse(row?.cart), questionMessageId: row?.questionMessageId ?? null };
}

function readJson(text: string | null | undefined): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * Stores the conversation that the assistant returned. An answer with a question gives the id of the message that
 * carries it, which makes that question the only one that can be pressed. An answer without one (null) takes away only
 * the question that the chat had when the answer began (`seen`, from `loadChat`), in the same UPDATE: a newer question
 * that was asked while the model was thinking stays. Two messages of one chat at the same moment both read the old
 * state and the last writer wins: a Customer who writes twice in a row loses at worst one turn of memory.
 */
export async function saveConversation(
  db: Database,
  chatId: number,
  conversation: Conversation,
  questionMessageId: number | null,
  seen: number | null,
): Promise<void> {
  const json = JSON.stringify(conversation);
  const kept = sql`CASE WHEN ${telegramChats.questionMessageId} IS NOT DISTINCT FROM ${seen}::bigint THEN NULL ELSE ${telegramChats.questionMessageId} END`;
  await db
    .insert(telegramChats)
    .values({ chatId, conversation: json, questionMessageId })
    .onConflictDoUpdate({ target: telegramChats.chatId, set: { conversation: json, questionMessageId: questionMessageId ?? kept } });
}

/**
 * Takes the question that a press belongs to: true only for the newest question and only once, so two quick taps make one
 * answer and an older question can no longer be pressed. One conditional UPDATE: of two presses at the same moment the
 * second waits for the first and then finds nothing to take.
 */
export async function takeQuestion(db: Database, chatId: number, messageId: number): Promise<boolean> {
  const taken = await db
    .update(telegramChats)
    .set({ questionMessageId: null })
    .where(and(eq(telegramChats.chatId, chatId), eq(telegramChats.questionMessageId, messageId)))
    .returning({ chatId: telegramChats.chatId });
  return taken.length === 1;
}

/**
 * Changes the chat's cart in one transaction that first locks the chat's row, so two presses at the same moment both
 * count and an older state is never shown over a newer one. `change` gets the cart without the lines of Products that
 * are not in `known` (taken off the menu since) and gives the new cart and what to say about it. `show` then shows the
 * cart in the cart message and gives the id of the message that carries it (null: none), and it is the only call to
 * Telegram inside the transaction. It runs when the cart changed, when the chat has a cart message, or with `always`.
 * Gives what `change` said and the old cart message when it was replaced by another one (the caller deletes it).
 *
 * The price of the lock: while Telegram is slow, the transaction holds one of the pool's 5 connections for every chat
 * that presses at that moment, and a press of the same chat waits behind it. Inside, only `tx` is used: a second
 * connection could wait for a pool that this transaction is holding.
 */
export async function changeCart(
  db: Database,
  chatId: number,
  known: ReadonlySet<number>,
  change: (cart: CartState) => { cart: CartState; toast: string },
  show: (cart: CartState, messageId: number | null) => Promise<number | null>,
  { always = false }: { always?: boolean } = {},
): Promise<{ toast: string; replaced: number | null }> {
  return db.transaction(async (tx) => {
    await tx.insert(telegramChats).values({ chatId }).onConflictDoNothing();
    const [row] = await tx.select().from(telegramChats).where(eq(telegramChats.chatId, chatId)).for("update");

    const stored = serialize(parse(row.cart));
    const { cart, toast } = change(keepProducts(parse(row.cart), known));
    const changed = serialize(cart) !== stored;

    // Nothing to show for an empty cart that has no message yet (a press on a Product that is gone, say).
    const messageId = changed || always || row.cartMessageId !== null ? await show(cart, row.cartMessageId) : row.cartMessageId;
    if (changed || messageId !== row.cartMessageId) {
      await tx
        .update(telegramChats)
        .set({ cart: cart.carts.length > 0 ? serialize(cart) : null, cartMessageId: messageId })
        .where(eq(telegramChats.chatId, chatId));
    }
    return { toast, replaced: messageId !== row.cartMessageId ? row.cartMessageId : null };
  });
}

/** What `reserveCart` did: the service's answer, or why there was nothing to reserve. */
export type Reserved =
  | (Extract<CreateResult, { kind: "created" }> & {
      /** The cart message that the Reservation has made useless (the caller deletes it); null: the chat had none. */
      cartMessageId: number | null;
    })
  | Exclude<CreateResult, { kind: "created" }>
  | { kind: "empty" }
  | { kind: "no_pickup" };

/**
 * Reserves the chat's cart for the Customer who shared their contact, in one transaction that first locks the chat's
 * row, as `changeCart` does: two contacts at the same moment make one Reservation, and the second finds the cart gone.
 * The cart is read as it is: the lines of a Product that has left the menu are not dropped, because the Customer must
 * never get fewer Products than the cart message showed (the service then says "invalid" and the caller shows the cart
 * again). A Reservation that is created takes the cart and its message with it. There is no call to Telegram in here:
 * the transaction holds the locks of the Bake Runs.
 */
export async function reserveCart(
  db: Database,
  chatId: number,
  customer: { name: string; phone: string; telegramUserId: number },
): Promise<Reserved> {
  return db.transaction(async (tx) => {
    await tx.insert(telegramChats).values({ chatId }).onConflictDoNothing();
    const [row] = await tx.select().from(telegramChats).where(eq(telegramChats.chatId, chatId)).for("update");

    const cart = parse(row.cart).carts[0];
    if (!cart) return { kind: "empty" };
    if (!cart.pickup) return { kind: "no_pickup" };

    const result = await createReservation(tx, { channel: "telegram", note: "", lines: cart.lines, pickup: cart.pickup, ...customer });
    if (result.kind !== "created") return result;
    await tx.update(telegramChats).set({ cart: null, cartMessageId: null }).where(eq(telegramChats.chatId, chatId));
    return { ...result, cartMessageId: row.cartMessageId };
  });
}
