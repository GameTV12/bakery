import { describe, expect, it } from "vitest";
import { declaredTooLarge, readCapped, readJsonCapped } from "./body";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://localhost/x", { method: "POST", body, headers });

/** A body of `chunks` chunks that counts how many of them were pulled. */
function counting(chunks: number, size: number) {
  const state = { pulled: 0 };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled >= chunks) return controller.close();
      state.pulled++;
      controller.enqueue(new Uint8Array(size));
    },
  });
  return { state, request: new Request("http://localhost/x", { method: "POST", body: stream, duplex: "half" } as RequestInit) };
}

describe("readCapped", () => {
  it("returns the bytes of a body within the cap, and an empty array for no body", async () => {
    expect(await readCapped(post(new Uint8Array([1, 2, 3])).body, 3)).toEqual(new Uint8Array([1, 2, 3]));
    expect(await readCapped(null, 3)).toEqual(new Uint8Array());
  });

  it("returns null for a body over the cap, and stops reading at once", async () => {
    const { state, request } = counting(1000, 10);
    expect(await readCapped(request.body, 25)).toBeNull();
    expect(state.pulled).toBeLessThan(10);
  });

  it("returns null all the same when the stream cannot be cancelled", async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new Uint8Array(10)),
      cancel: () => {
        throw new Error("cannot cancel");
      },
    });
    expect(await readCapped(stream, 25)).toBeNull();
  });
});

describe("declaredTooLarge", () => {
  it("is true only for a content-length over the cap", () => {
    expect(declaredTooLarge(post("x", { "content-length": "101" }), 100)).toBe(true);
    expect(declaredTooLarge(post("x", { "content-length": "100" }), 100)).toBe(false);
    expect(declaredTooLarge(post("x", { "content-length": "nonsense" }), 100)).toBe(false);
    expect(declaredTooLarge(post(null), 100)).toBe(false);
  });
});

describe("readJsonCapped", () => {
  it("parses JSON within the cap, whatever it is", async () => {
    expect(await readJsonCapped(post('{"a":1}'), 100)).toEqual({ kind: "ok", json: { a: 1 } });
    expect(await readJsonCapped(post("null"), 100)).toEqual({ kind: "ok", json: null });
  });

  it("says invalid for text that is not JSON, or no body, and too_large over the cap, also with a lying content-length", async () => {
    expect(await readJsonCapped(post("{nope"), 100)).toEqual({ kind: "invalid" });
    expect(await readJsonCapped(post(null), 100)).toEqual({ kind: "invalid" });
    expect(await readJsonCapped(post(JSON.stringify({ a: "x".repeat(200) })), 100)).toEqual({ kind: "too_large" });
    expect(await readJsonCapped(post("{}", { "content-length": "5000" }), 100)).toEqual({ kind: "too_large" });
  });
});
