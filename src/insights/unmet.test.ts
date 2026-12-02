import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { unmetRequests as unmetTable } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { groupUnmet, recordUnmetRequests, unmetKey, unmetRequests } from "./unmet";

const db = getDb();

const row = (at: string, phrase: string, more: { description?: string; language?: string } = {}) => ({
  at: new Date(at),
  phrase,
  description: more.description ?? phrase,
  language: more.language ?? "cs",
});

describe("the key of a phrase", () => {
  it.each([
    ["Pizza", "pizza"],
    ["  PIZZA!  ", "pizza"],
    ["Pizzá", "pizza"],
    ["koláč   s  mákem", "kolac s makem"],
    ["koláč, s mákem.", "kolac s makem"],
    ["Čokoládový dort", "cokoladovy dort"],
    ["dort (bez lepku)", "dort bez lepku"],
  ])("makes %j into %j", (phrase, key) => {
    expect(unmetKey(phrase)).toBe(key);
  });

  it("keeps words of other alphabets, and digits", () => {
    expect(unmetKey("Пицца 2")).toBe("пицца 2");
    expect(unmetKey("bánh mì")).toBe("banh mi");
  });
});

describe("grouping the unmet requests", () => {
  it("groups the same words in other case, accents, punctuation and spacing, and counts them", () => {
    const groups = groupUnmet([
      row("2026-12-01T10:00:00Z", "pizza"),
      row("2026-12-01T11:00:00Z", "Pizza!"),
      row("2026-12-01T12:00:00Z", "PIZZÁ "),
      row("2026-12-01T13:00:00Z", "sushi"),
    ]);

    expect(groups.map((g) => [g.phrase, g.count])).toEqual([
      ["PIZZÁ ", 3],
      ["sushi", 1],
    ]);
  });

  it("shows the newest original phrase and the time of the last request", () => {
    const [group] = groupUnmet([row("2026-12-01T12:00:00Z", "Pizza!"), row("2026-12-03T09:00:00Z", "pizza"), row("2026-12-02T09:00:00Z", "PIZZA")]);

    expect(group.phrase).toBe("pizza");
    expect(group.last).toEqual(new Date("2026-12-03T09:00:00Z"));
  });

  it("lists each language once", () => {
    const [group] = groupUnmet([
      row("2026-12-01T10:00:00Z", "pizza", { language: "cs" }),
      row("2026-12-01T11:00:00Z", "pizza", { language: "en" }),
      row("2026-12-01T12:00:00Z", "pizza", { language: "cs" }),
    ]);

    expect([...group.languages].sort()).toEqual(["cs", "en"]);
  });

  it("keeps the 3 newest distinct descriptions, newest first", () => {
    const [group] = groupUnmet([
      row("2026-12-01T10:00:00Z", "pizza", { description: "oldest" }),
      row("2026-12-01T11:00:00Z", "pizza", { description: "second" }),
      row("2026-12-01T12:00:00Z", "pizza", { description: "Third" }),
      row("2026-12-01T13:00:00Z", "pizza", { description: "third" }),
      row("2026-12-01T14:00:00Z", "pizza", { description: "newest" }),
    ]);

    expect(group.descriptions).toEqual(["newest", "third", "second"]);
  });

  it("sorts by count, then by the newest", () => {
    const groups = groupUnmet([
      row("2026-12-01T10:00:00Z", "a"),
      row("2026-12-05T10:00:00Z", "b"),
      row("2026-12-03T10:00:00Z", "c"),
      row("2026-12-03T11:00:00Z", "c"),
      row("2026-12-02T10:00:00Z", "d"),
    ]);

    expect(groups.map((g) => g.phrase)).toEqual(["c", "b", "d", "a"]);
  });

  it("gives nothing for nothing", () => {
    expect(groupUnmet([])).toEqual([]);
  });
});

describe("storing and reading the unmet requests", () => {
  beforeEach(async () => {
    setNow("2026-12-01T10:00:00+01:00");
    await db.delete(unmetTable);
  });
  afterEach(resetClock);

  it("stores the requests at the time of now, and nothing but the three texts", async () => {
    await recordUnmetRequests(db, [
      { phrase: "pizza", description: "pizza s houbami", language: "cs" },
      { phrase: "sushi", description: "sushi", language: "en" },
    ]);

    const rows = await db.select().from(unmetTable).orderBy(unmetTable.id);
    expect(rows.map(({ at, phrase, description, language }) => ({ at, phrase, description, language }))).toEqual([
      { at: new Date("2026-12-01T09:00:00Z"), phrase: "pizza", description: "pizza s houbami", language: "cs" },
      { at: new Date("2026-12-01T09:00:00Z"), phrase: "sushi", description: "sushi", language: "en" },
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(["at", "description", "id", "language", "phrase"]);
  });

  it("stores nothing for an empty list", async () => {
    await recordUnmetRequests(db, []);
    expect(await db.select().from(unmetTable)).toEqual([]);
  });

  it("reads the last 90 days, grouped", async () => {
    await db.insert(unmetTable).values([
      row("2026-12-01T08:00:00Z", "Pizza"),
      row("2026-11-20T08:00:00Z", "pizza!", { language: "en" }),
      // Now is 2026-12-01T09:00Z and 90 days before it is 2026-09-02T09:00Z.
      row("2026-09-02T10:00:00Z", "pizza"), // in
      row("2026-09-02T08:00:00Z", "pizza"), // just out
      row("2026-08-01T08:00:00Z", "old news"), // out
      row("2026-11-01T08:00:00Z", "sushi"),
    ]);
    const groups = await unmetRequests(db, { days: 90 });

    expect(groups.map((g) => [g.phrase, g.count])).toEqual([
      ["Pizza", 3],
      ["sushi", 1],
    ]);
    expect([...groups[0].languages].sort()).toEqual(["cs", "en"]);
  });
});
