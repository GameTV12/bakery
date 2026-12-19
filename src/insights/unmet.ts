/**
 * What Customers asked the assistant for and the bakery does not make. The two chats write a row for each miss
 * (the engine has masked the texts; no conversation, IP, chat id, name or phone is stored), and the owner's page
 * reads them grouped by what was asked for.
 */

import { gte } from "drizzle-orm";
import type { UnmetRequest } from "@/assistant/engine";
import type { Database } from "@/db/client";
import { unmetRequests as unmetTable } from "@/db/schema";
import { DAY_MS, now } from "@/lib/clock";
import { reason } from "@/lib/log-reason";

/** A group shows at most this many descriptions as examples. */
const DESCRIPTIONS_SHOWN = 3;

export type UnmetRow = { at: Date; phrase: string; description: string; language: string };

export type UnmetGroup = {
  /** The newest original phrase of the group. */
  phrase: string;
  count: number;
  /** Each language once, the newest first. */
  languages: string[];
  /** The time of the newest request. */
  last: Date;
  /** Up to 3 distinct descriptions, the newest first. */
  descriptions: string[];
};

/** What makes two phrases the same ask: lower case, no accents, no punctuation, one space between words. */
export function unmetKey(phrase: string): string {
  return phrase
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The first few distinct texts (the same in any case counts once) of a list that is newest first. */
function distinctNewest(texts: string[]): string[] {
  const seen = new Set<string>();
  return texts.filter((text) => !seen.has(text.toLowerCase()) && seen.add(text.toLowerCase())).slice(0, DESCRIPTIONS_SHOWN);
}

/** Groups similar requests: most often asked first, then the newest. A phrase with nothing left of it is kept apart by its text. */
export function groupUnmet(rows: UnmetRow[]): UnmetGroup[] {
  const byKey = new Map<string, UnmetRow[]>();
  for (const row of [...rows].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    const key = unmetKey(row.phrase) || row.phrase;
    const group = byKey.get(key);
    if (group) group.push(row);
    else byKey.set(key, [row]);
  }
  return [...byKey.values()]
    .map((newestFirst) => ({
      phrase: newestFirst[0].phrase,
      count: newestFirst.length,
      languages: [...new Set(newestFirst.map((r) => r.language))],
      last: newestFirst[0].at,
      descriptions: distinctNewest(newestFirst.map((r) => r.description)),
    }))
    .sort((a, b) => b.count - a.count || b.last.getTime() - a.last.getTime());
}

/** Stores the misses of one message, at the time of now. */
export async function recordUnmetRequests(db: Database, requests: UnmetRequest[]): Promise<void> {
  if (requests.length === 0) return;
  const at = now();
  await db.insert(unmetTable).values(requests.map(({ phrase, description, language }) => ({ at, phrase, description, language })));
}

/**
 * What the chats call after `answerMessage`: stores the misses of the turn and never fails. A chat answer does not
 * wait on the owner's list, so an error is logged (only its reason, see `reason`: Drizzle's own message has the statement with the Customer's words) and swallowed.
 */
export async function keepUnmetRequests(db: Database, requests: UnmetRequest[]): Promise<void> {
  try {
    await recordUnmetRequests(db, requests);
  } catch (error) {
    console.error(`assistant: the unmet requests were not stored: ${reason(error)}`);
  }
}

/** The unmet requests of the last `days` days, grouped. */
export async function unmetRequests(db: Database, { days }: { days: number }): Promise<UnmetGroup[]> {
  const since = new Date(now().getTime() - days * DAY_MS);
  const rows = await db
    .select({ at: unmetTable.at, phrase: unmetTable.phrase, description: unmetTable.description, language: unmetTable.language })
    .from(unmetTable)
    .where(gte(unmetTable.at, since));
  return groupUnmet(rows);
}
