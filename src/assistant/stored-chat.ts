/**
 * The assistant chat of the website, kept in `sessionStorage` under one key, so that the page `/asistent` and the
 * chat widget show the same conversation, and a reload or a trip to the menu does not lose it. A client-safe module
 * (no server imports): the chat in the browser reads it. What is stored is what the log shows and what the client
 * sends back to the server as the conversation. A value that cannot be read, because it is not JSON, has another
 * version or a shape that the chat no longer renders (after a deploy), is removed and counts as no value.
 */

import { z } from "zod";
import { conversationSchema } from "./conversation";

/** The key of the website's chat. */
export const CHAT_KEY = "bakery8-assistant";
/** How many of the last entries of the log are kept. */
export const LOG_KEPT = 50;

const card = z.object({
  productId: z.number().int(),
  name: z.string(),
  description: z.string(),
  price: z.string(),
  photo: z.string().nullable(),
  phrase: z.string(),
  quantity: z.number().int(),
  action: z.enum(["add", "set", "remove"]),
});

// What the chat renders of an answer: the reply, the notes, the cards and the question. Not the conversation
// that came with it: the state keeps the newest one, and a copy in every reply (about 10 KB each) only fills the
// storage. An old save that has the copy still loads: zod drops the key.
const reply = z.object({
  kind: z.enum(["answer", "overloaded"]),
  reply: z.string(),
  notes: z.array(z.string()),
  cards: z.array(card),
  question: z.object({ text: z.string(), options: z.array(z.string()) }).nullable(),
});

/** What the log shows: what the Customer wrote, an answer of the assistant, or a failure. */
const logEntry = z.discriminatedUnion("role", [
  z.object({ id: z.number().int(), role: z.literal("customer"), text: z.string() }),
  z.object({ id: z.number().int(), role: z.literal("assistant"), reply }),
  z.object({ id: z.number().int(), role: z.literal("error"), text: z.string() }),
]);

export type LogEntry = z.infer<typeof logEntry>;

const stored = z.object({
  version: z.literal(1),
  log: z.array(logEntry),
  // Null until the first answer: the server starts from an empty conversation.
  conversation: conversationSchema.nullable(),
  nextId: z.number().int().positive(),
});

/** The state of the chat that is kept: the log, the conversation that goes to the server, and the next entry's id. */
export type ChatState = Omit<z.infer<typeof stored>, "version">;

/** Reads the chat. Nothing stored, or a value that cannot be read (which is removed), gives null. */
export function loadChat(storage: Pick<Storage, "getItem" | "removeItem">, key: string): ChatState | null {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    try {
      const parsed = stored.safeParse(JSON.parse(raw));
      if (parsed.success) {
        const { log, conversation, nextId } = parsed.data;
        return { log, conversation, nextId };
      }
    } catch {
      // Not JSON.
    }
    storage.removeItem(key);
  } catch {
    // A storage that cannot be read (private mode, blocked): there is no chat to restore.
  }
  return null;
}

/** Keeps the chat, with the last entries of its log. A storage that refuses (a full quota, private mode) is ignored. */
export function saveChat(storage: Pick<Storage, "setItem">, key: string, state: ChatState): void {
  try {
    const value = { version: 1, log: state.log.slice(-LOG_KEPT), conversation: state.conversation, nextId: state.nextId };
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // The chat goes on without being kept.
  }
}
