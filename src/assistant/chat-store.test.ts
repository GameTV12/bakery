import { afterEach, describe, expect, it, vi } from "vitest";
import { type ChatRequest, chatStoreFor, createChatStore, EMPTY_CHAT } from "./chat-store";
import { loadChat, saveChat } from "./stored-chat";

const KEY = "test-chat-store";

/** A storage in a Map, with the methods the stored chat uses. */
function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const conversation = { requests: [], messages: [{ role: "user" as const, content: "koláč" }], lastCards: [], failedAttempts: 0 };

const answer = { kind: "answer", reply: "Tady jsou koláče.", notes: [], cards: [], question: null, conversation };
/** What the log keeps of it: the conversation is kept once, in the state, not in every reply. */
const shown = { kind: answer.kind, reply: answer.reply, notes: answer.notes, cards: answer.cards, question: answer.question };

const request: ChatRequest = {
  endpoint: "/api/assistant",
  texts: { unauthorized: "Přihlaste se.", rateLimited: "Příliš mnoho zpráv.", overloaded: "Asistent má plno." },
};

/** A fetch that answers when the test lets it. */
function heldFetch(response: () => Response | Promise<Response>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    await gate;
    return response();
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, release };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("the chat store", () => {
  it("starts empty, and the server's snapshot is the empty chat", () => {
    const store = createChatStore({ key: KEY, storage: () => fakeStorage() });
    expect(store.getSnapshot()).toEqual({ log: [], pending: false });
    expect(store.getServerSnapshot()).toBe(EMPTY_CHAT);
  });

  it("writes the reply when no chat is subscribed", async () => {
    const storage = fakeStorage();
    const store = createChatStore({ key: KEY, storage: () => storage });
    const { fetch, release } = heldFetch(() => json(answer));

    const sending = store.send("koláč", request);
    expect(store.getSnapshot().pending).toBe(true);
    expect(store.getSnapshot().log).toEqual([{ id: 1, role: "customer", text: "koláč" }]);
    release();

    expect(await sending).toBe("answered");
    expect(store.getSnapshot().pending).toBe(false);
    expect(store.getSnapshot().log).toEqual([
      { id: 1, role: "customer", text: "koláč" },
      { id: 2, role: "assistant", reply: shown },
    ]);
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toEqual({ message: "koláč", conversation: null });
  });

  it("sends the conversation of the last answer with the next message, and the draft when there is one", async () => {
    const store = createChatStore();
    const first = heldFetch(() => json(answer));
    first.release();
    await store.send("koláč", request);

    const second = heldFetch(() => json(answer));
    second.release();
    await store.send("a rohlík", { ...request, draft: { lines: [], pickup: null } });
    expect(JSON.parse(second.fetch.mock.calls[0][1]!.body as string)).toEqual({
      message: "a rohlík",
      conversation,
      draft: { lines: [], pickup: null },
    });
  });

  it("takes the question out and adds the failure when the request fails", async () => {
    const store = createChatStore();
    const { release } = heldFetch(() => {
      throw new Error("offline");
    });
    const sending = store.send("koláč", request);
    release();

    expect(await sending).toBe("failed");
    expect(store.getSnapshot().pending).toBe(false);
    expect(store.getSnapshot().log).toEqual([{ id: 2, role: "error", text: "Asistent má plno." }]);
  });

  it.each([
    [401, "Přihlaste se."],
    [429, "Příliš mnoho zpráv."],
    [500, "Asistent má plno."],
  ])("shows the text of a %s", async (status, text) => {
    const store = createChatStore();
    heldFetch(() => json({ error: "x" }, status)).release();
    expect(await store.send("koláč", request)).toBe("failed");
    expect(store.getSnapshot().log).toEqual([{ id: 2, role: "error", text }]);
  });

  it("treats the overloaded answer as a failure", async () => {
    const store = createChatStore();
    heldFetch(() => json({ ...answer, kind: "overloaded" })).release();
    expect(await store.send("koláč", request)).toBe("failed");
    expect(store.getSnapshot().log).toEqual([{ id: 2, role: "error", text: "Asistent má plno." }]);
  });

  it("ignores a message while one is on its way, and blank ones", async () => {
    const store = createChatStore();
    const { fetch, release } = heldFetch(() => json(answer));
    const first = store.send("koláč", request);
    expect(await store.send("rohlík", request)).toBe("ignored");
    expect(await store.send("   ", request)).toBe("ignored");
    release();
    await first;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shows two subscribers the same log and the same pending state", async () => {
    const store = chatStoreFor("test-shared-chat");
    expect(chatStoreFor("test-shared-chat")).toBe(store);
    const seen: string[] = [];
    const first = store.subscribe(() => seen.push(`a:${store.getSnapshot().pending}`));
    const second = store.subscribe(() => seen.push(`b:${store.getSnapshot().pending}`));
    const { release } = heldFetch(() => json(answer));

    const sending = chatStoreFor("test-shared-chat").send("koláč", request);
    expect(seen).toEqual(["a:true", "b:true"]);
    first();
    release();
    await sending;
    // The one that is still subscribed hears the reply; the one that left does not.
    expect(seen.at(-1)).toBe("b:false");
    expect(seen.filter((entry) => entry.startsWith("a:"))).toEqual(["a:true"]);
    expect(store.getSnapshot().log).toHaveLength(2);
    second();
  });

  it("keeps a store of its own for a chat without a key", async () => {
    const one = createChatStore();
    const two = createChatStore();
    heldFetch(() => json(answer)).release();
    await one.send("koláč", request);
    expect(one.getSnapshot().log).toHaveLength(2);
    expect(two.getSnapshot().log).toEqual([]);
  });

  describe("with a storage key", () => {
    it("keeps the chat as stored-chat does after every change", async () => {
      const storage = fakeStorage();
      const store = createChatStore({ key: KEY, storage: () => storage });
      const { release } = heldFetch(() => json(answer));
      const sending = store.send("koláč", request);
      // The question is kept at once, so that a reload on the way shows it.
      expect(loadChat(storage, KEY)).toMatchObject({ log: [{ id: 1, role: "customer", text: "koláč" }], conversation: null, nextId: 2 });
      release();
      await sending;
      expect(loadChat(storage, KEY)).toEqual({
        log: [
          { id: 1, role: "customer", text: "koláč" },
          { id: 2, role: "assistant", reply: shown },
        ],
        conversation,
        nextId: 3,
      });
    });

    it("starts from what is stored, and writes nothing before it has read it", async () => {
      const storage = fakeStorage();
      const stored = { log: [{ id: 4, role: "customer" as const, text: "dřív" }], conversation, nextId: 5 };
      saveChat(storage, KEY, stored);
      const store = createChatStore({ key: KEY, storage: () => storage });
      // Not read yet: a message sent first still goes on top of what was stored, and the conversation goes with it.
      const { fetch, release } = heldFetch(() => json(answer));
      const sending = store.send("koláč", request);
      release();
      await sending;
      expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).conversation).toEqual(conversation);
      expect(store.getSnapshot().log.map((entry) => entry.id)).toEqual([4, 5, 6]);
      expect(loadChat(storage, KEY)?.nextId).toBe(7);
    });

    it("reads the stored chat on the first look", () => {
      const storage = fakeStorage();
      saveChat(storage, KEY, { log: [{ id: 1, role: "customer", text: "dřív" }], conversation, nextId: 2 });
      const store = createChatStore({ key: KEY, storage: () => storage });
      expect(store.getSnapshot().log).toEqual([{ id: 1, role: "customer", text: "dřív" }]);
    });

    it("works without a storage (the server, a blocked browser)", async () => {
      const store = createChatStore({ key: KEY, storage: () => null });
      expect(store.getSnapshot()).toEqual({ log: [], pending: false });
      heldFetch(() => json(answer)).release();
      expect(await store.send("koláč", request)).toBe("answered");
    });
  });
});
