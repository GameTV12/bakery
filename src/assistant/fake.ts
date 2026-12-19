/**
 * The answer of the fake model in fakes mode (Playwright): no real model, but one that behaves well enough
 * to click through the chat. It reads the catalog from the first message and the Customer's text from the
 * last one, makes one "new" request of each part of the text and matches its words with the Products.
 */

import type { ModelCall } from "@/lib/model";
import type { AssistantAnswer } from "./prompt";

/** Letters without accents, lower case. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The words of 3 or more letters. */
const wordsOf = (text: string) => plain(text).match(/\p{L}{3,}/gu) ?? [];
/** Words match when their first letters are the same (4 at most: "rohlíky" is "rohlík"). */
const sameStart = (a: string, b: string) => a.slice(0, Math.min(4, a.length, b.length)) === b.slice(0, Math.min(4, a.length, b.length));
/** At most this many matches for a request, as the instructions ask. */
const MATCHES_MAX = 5;

type CatalogEntry = { id: number; names: string[]; words: string[] };

export function fakeAssistantAnswer(call: ModelCall<unknown>): AssistantAnswer {
  const { catalog } = JSON.parse(call.messages[0].content) as { catalog: CatalogEntry[] };
  const text = call.messages[call.messages.length - 1].content;
  const parts = text.split(/,|\s+(?:a|and)\s+/i).map((part) => part.trim()).filter(Boolean);

  const answer: AssistantAnswer = {
    reply: "Tady je, co jsem našel.",
    language: "cs",
    requests: [],
    matches: [],
    refused: [],
    question: null,
    options: [],
  };
  parts.forEach((part, index) => {
    const number = index + 1;
    const quantity = /\d+/.exec(part);
    const phrase = part.replace(/\d+/, "").replace(/\s+/g, " ").trim();
    answer.requests.push({ request: number, action: "new", phrase, description: phrase, quantity: quantity ? Number(quantity[0]) : null, product_id: null });

    const wanted = wordsOf(phrase);
    const found = catalog
      .map((product) => {
        const known = wordsOf([...product.names, ...product.words].join(" "));
        const hits = wanted.filter((word) => known.some((k) => sameStart(word, k))).length;
        return { request: number, product_id: product.id, certainty: wanted.length ? Math.round((100 * hits) / wanted.length) : 0 };
      })
      .filter((m) => m.certainty > 0);
    answer.matches.push(...found.sort((a, b) => b.certainty - a.certainty).slice(0, MATCHES_MAX));
  });
  return answer;
}
