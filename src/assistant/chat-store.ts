/**
 * The state of an assistant chat, outside the component: the log, the conversation that goes to the server, the next
 * entry's id and whether a message is on its way. A chat component reads it with `useSyncExternalStore`. It lives here so
 * that a message finishes whether or not a chat is mounted: when the Customer closes the chat panel, changes the page
 * or follows "Celá stránka" to /asistent while the answer is coming, the answer is still written, and the chat that is
 * mounted next shows it. There is one store per storage key (`chatStoreFor`), so the panel and /asistent show the same
 * chat; a chat without a key (Staff phone entry) makes a store of its own (`createChatStore()`).
 * With a key the state is also kept in `sessionStorage` (see `stored-chat.ts`). The stored value is read on the first
 * look at the store, which happens in the browser after hydration (the server's snapshot is the empty chat), and
 * nothing is written before that.
 * A client-safe module: no server imports.
 */

import type { ChatAnswer } from "./chat";
import type { Conversation } from "./conversation";
import { type LogEntry, loadChat, saveChat } from "./stored-chat";
import type { Cart } from "@/lib/cart";

export type ChatSnapshot = { log: LogEntry[]; pending: boolean };

/** The chat before anything has been read or said: what the server renders. */
export const EMPTY_CHAT: ChatSnapshot = { log: [], pending: false };

/** What a message needs besides its text. */
export type ChatRequest = {
  /** Where the message goes: POST /api/assistant or POST /api/staff/assistant. */
  endpoint: string;
  /** Sent with the message when there is one (phone entry only). */
  draft?: Cart;
  /** What the log says when the message did not get an answer. */
  texts: { unauthorized: string; rateLimited: string; overloaded: string };
};

/** How a message ended: it was not sent (blank, or one is on its way), it got an answer, or it failed and is out of the log again. */
export type SendResult = "ignored" | "answered" | "failed";

type Storage = Parameters<typeof loadChat>[0] & Parameters<typeof saveChat>[0];

export type ChatStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ChatSnapshot;
  getServerSnapshot: () => ChatSnapshot;
  send: (message: string, request: ChatRequest) => Promise<SendResult>;
};

/**
 * A chat store. With `key` and `storage` the chat is kept under the key; `storage` is read when it is needed, so a
 * module that is loaded on the server does not touch the browser's storage (it gives null there).
 */
export function createChatStore(options?: { key: string; storage: () => Storage | null }): ChatStore {
  let log: LogEntry[] = [];
  // Null until the first answer: the server starts from an empty conversation.
  let conversation: Conversation | null = null;
  let nextId = 1;
  let pending = false;
  let snapshot: ChatSnapshot = EMPTY_CHAT;
  // Whether what was stored has been read. Until it has, nothing is written, so the empty start cannot overwrite it.
  let loaded = options === undefined;
  const listeners = new Set<() => void>();

  const storage = () => {
    if (options === undefined) return null;
    try {
      return options.storage();
    } catch {
      return null;
    }
  };

  /** Reads the stored chat, once, and only where there is a storage. */
  function load() {
    if (loaded) return;
    const where = storage();
    if (where === null) return;
    loaded = true;
    const saved = loadChat(where, options!.key);
    if (saved) {
      log = saved.log;
      conversation = saved.conversation;
      nextId = saved.nextId;
      snapshot = { log, pending };
    }
  }

  /** Publishes a change: a new snapshot, the stored copy, and a call to every listener. */
  function changed() {
    snapshot = { log, pending };
    const where = storage();
    if (loaded && where !== null) saveChat(where, options!.key, { log, conversation, nextId });
    for (const listener of [...listeners]) listener();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot() {
      load();
      return snapshot;
    },
    getServerSnapshot: () => EMPTY_CHAT,
    async send(message, request) {
      load();
      const trimmed = message.trim();
      if (trimmed === "" || pending) return "ignored";
      const customerId = nextId++;
      log = [...log, { id: customerId, role: "customer", text: trimmed }];
      pending = true;
      changed();

      let failure: string | null = null;
      try {
        const response = await fetch(request.endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: trimmed, conversation, ...(request.draft ? { draft: request.draft } : {}) }),
        });
        const answer: ChatAnswer | null = await response.json().catch(() => null);
        if (response.status === 401) failure = request.texts.unauthorized;
        else if (response.status === 429) failure = request.texts.rateLimited;
        else if (!response.ok || !answer || "error" in answer || answer.kind === "overloaded") failure = request.texts.overloaded;
        else {
          const { conversation: next, ...reply } = answer;
          conversation = next;
          log = [...log, { id: nextId++, role: "assistant", reply }];
        }
      } catch {
        failure = request.texts.overloaded;
      }
      if (failure !== null) {
        // The message did not arrive: take it out of the log.
        log = [...log.filter((entry) => entry.id !== customerId), { id: nextId++, role: "error", text: failure }];
      }
      pending = false;
      changed();
      return failure === null ? "answered" : "failed";
    },
  };
}

const stores = new Map<string, ChatStore>();

/** The browser's `sessionStorage`, or null on the server or where it is blocked. */
function sessionStorageOrNull(): Storage | null {
  return typeof window === "undefined" ? null : window.sessionStorage;
}

/** The one store of a storage key: every chat with that key shows the same log and pending state. */
export function chatStoreFor(key: string): ChatStore {
  let store = stores.get(key);
  if (!store) {
    store = createChatStore({ key, storage: sessionStorageOrNull });
    stores.set(key, store);
  }
  return store;
}
