import { describe, expect, it } from "vitest";
import { type ChatState, LOG_KEPT, loadChat, saveChat } from "./stored-chat";

const KEY = "test-chat";

/** A storage in a Map, with the three methods the module uses. */
function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const conversation = {
  requests: [{ id: 1, phrase: "rohlíky", description: "rohlíky", quantity: 2, shown: [7], rejected: [] }],
  messages: [
    { role: "user" as const, content: "2 rohlíky" },
    { role: "assistant" as const, content: "Tady jsou rohlíky." },
  ],
  lastCards: [7],
  failedAttempts: 0,
};

const reply = {
  kind: "answer" as const,
  reply: "Tady jsou rohlíky.",
  notes: ["Poznámka"],
  cards: [
    {
      productId: 7,
      name: "Rohlík",
      description: "Půlměsíc.",
      price: "4,50 Kč",
      photo: "/photos/rohlik.webp",
      phrase: "rohlíky",
      quantity: 2,
      action: "add" as const,
    },
  ],
  question: { text: "Který?", options: ["Žitný", "Pšeničný"] },
};

const state: ChatState = {
  log: [
    { id: 1, role: "customer", text: "2 rohlíky" },
    { id: 2, role: "assistant", reply },
    { id: 3, role: "error", text: "Přetíženo" },
  ],
  conversation,
  nextId: 4,
};

describe("the stored chat", () => {
  it("gives back what was saved, with its cards, its question and its conversation", () => {
    const storage = fakeStorage();
    saveChat(storage, KEY, state);
    expect(loadChat(storage, KEY)).toEqual(state);
  });

  it("loads an old save that kept a copy of the conversation in each reply, without the copy", () => {
    const old = { version: 1, log: [{ id: 2, role: "assistant", reply: { ...reply, conversation } }], conversation, nextId: 3 };
    const storage = fakeStorage({ [KEY]: JSON.stringify(old) });

    const loaded = loadChat(storage, KEY);
    expect(loaded).toEqual({ log: [{ id: 2, role: "assistant", reply }], conversation, nextId: 3 });
    expect(loaded?.log[0]).not.toHaveProperty("reply.conversation");
  });

  it("does not write a copy of the conversation into the replies", () => {
    const storage = fakeStorage();
    saveChat(storage, KEY, state);
    expect(JSON.stringify(JSON.parse(storage.items.get(KEY)!).log)).not.toContain("lastCards");
  });

  it("keeps a chat that has no conversation yet (nothing was answered)", () => {
    const storage = fakeStorage();
    const empty: ChatState = { log: [], conversation: null, nextId: 1 };
    saveChat(storage, KEY, empty);
    expect(loadChat(storage, KEY)).toEqual(empty);
  });

  it("gives null when nothing is stored", () => {
    expect(loadChat(fakeStorage(), KEY)).toBeNull();
  });

  it("gives null, and removes the key, for a value that is not JSON", () => {
    const storage = fakeStorage({ [KEY]: "{not json" });
    expect(loadChat(storage, KEY)).toBeNull();
    expect(storage.items.has(KEY)).toBe(false);
  });

  it("gives null, and removes the key, for another version", () => {
    const storage = fakeStorage({ [KEY]: JSON.stringify({ version: 2, log: [], conversation: null, nextId: 1 }) });
    expect(loadChat(storage, KEY)).toBeNull();
    expect(storage.items.has(KEY)).toBe(false);
  });

  it("gives null, and removes the key, for an entry of a stale shape (a card without a price)", () => {
    const card = { ...reply.cards[0], price: undefined }; // JSON leaves it out
    const stale = { version: 1, log: [{ id: 2, role: "assistant", reply: { ...reply, cards: [card] } }], conversation, nextId: 3 };
    const storage = fakeStorage({ [KEY]: JSON.stringify(stale) });
    expect(loadChat(storage, KEY)).toBeNull();
    expect(storage.items.has(KEY)).toBe(false);
  });

  it("gives null for an entry with an unknown role and for a conversation that fails its schema", () => {
    const unknownRole = { version: 1, log: [{ id: 1, role: "robot", text: "x" }], conversation: null, nextId: 2 };
    expect(loadChat(fakeStorage({ [KEY]: JSON.stringify(unknownRole) }), KEY)).toBeNull();
    const badConversation = { version: 1, log: [], conversation: { ...conversation, failedAttempts: 99 }, nextId: 1 };
    expect(loadChat(fakeStorage({ [KEY]: JSON.stringify(badConversation) }), KEY)).toBeNull();
  });

  it("keeps only the last entries of a long log, and the ids go on", () => {
    const storage = fakeStorage();
    const log = Array.from({ length: LOG_KEPT + 20 }, (_, index) => ({ id: index + 1, role: "customer" as const, text: `zpráva ${index + 1}` }));
    saveChat(storage, KEY, { log, conversation: null, nextId: log.length + 1 });

    const loaded = loadChat(storage, KEY);
    expect(loaded?.log).toHaveLength(LOG_KEPT);
    expect(loaded?.log[0].id).toBe(21);
    expect(loaded?.log.at(-1)?.id).toBe(LOG_KEPT + 20);
    expect(loaded?.nextId).toBe(LOG_KEPT + 21);
  });

  it("ignores a storage that refuses to write (a full quota, private mode)", () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(() => saveChat(refusing, KEY, state)).not.toThrow();
  });

  it("gives null for a storage that refuses to read", () => {
    const refusing = {
      getItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {},
    };
    expect(loadChat(refusing, KEY)).toBeNull();
  });
});
