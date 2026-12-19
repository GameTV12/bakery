/**
 * What the model's answer means, after the server has checked it: which request each entry continues, which
 * Products may be shown, the cards, the notices and the new open requests. Pure. The engine (engine.ts) asks
 * the model, calls this, and then keeps the books of the conversation.
 *
 * Each entry of the answer is one of three kinds: a search (new, refine, reject), a change of a quantity,
 * or a removal. `handleEntry` is the one place that looks at the entry's action and hands it to the function
 * of its kind.
 */

import { oneLine } from "@/catalog/fields";
import type { CartLine, Pickup } from "@/lib/availability";
import { type Cart, clampQuantity, MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";
import { type Candidate, pickCards } from "./cards";
import type { AssistantProduct } from "./catalog";
import type { OpenRequest } from "./conversation";
import type { Card, Notice } from "./engine";
import { DESCRIPTION_MAX, OPEN_REQUESTS_MAX, PHRASE_MAX, PRODUCTS_PER_MESSAGE_MAX, REJECTED_MAX } from "./fields";
import type { AssistantAnswer } from "./prompt";

/** Can this many pieces of the Product be had at a pickup, how many are left there, and when is the next time? */
export type Room = { fits: boolean; left: number; next: Pickup | null };
/** `pickup` is the one the Customer chose, or null: then some pickup in the next 14 days will do. */
export type RoomFor = (productId: number, quantity: number, pickup: Pickup | null) => Room;

type Entry = AssistantAnswer["requests"][number];

type Kind = "search" | "quantity" | "remove";

/** One entry of the answer that was understood. */
type Handled = {
  kind: Kind;
  /** The open request it belongs to, if any (a quantity of a cart line, and a remove, have none). */
  request: OpenRequest | null;
  phrase: string;
  quantity: number;
  /** The Products that may be shown for it, best first, with their certainty. */
  candidates: Candidate[];
  /** The best match, when it was dropped because it cannot be had. */
  unavailable: Notice | null;
  /** A search that counts as a refusal: a "reject" of an open request, or a "refine" that refused all that had been shown for it. */
  refusedShown: boolean;
  /**
   * Nothing new is left to show, though the bakery may well bake it: the Customer had refused all the matches,
   * a "reject" got none, or a "refine" of an open request kept its phrase and got none.
   */
  noMore: boolean;
};

export type Interpretation = {
  cards: Card[];
  notices: Notice[];
  /** The open requests after this message. */
  requests: OpenRequest[];
  /** Did the message search for something? Only searches count as attempts. */
  searched: boolean;
  /** Is a card of a search among the cards? Only then the Customer sees a new list ("the first one"). */
  searchCard: boolean;
  /** Did a search refuse the shown Products: a "reject" of an open request (also with nothing shown since the last refusal), or a "refine" that refused all of them? */
  refusedShown: boolean;
  /** The requests of the searches that found nothing shown: the failed attempts. */
  missed: number[];
  /**
   * The requests whose search found nothing at all (`not_found`): not a "reject" with nothing new (`no_more`),
   * nor matches the Customer refused (`no_more`), nor a "refine" with the open request's own phrase and no
   * matches (`no_more`). A "refine" with a new phrase and no matches is here: its wish may be something not baked.
   */
  notFound: number[];
};

type Context = {
  text: string;
  catalog: AssistantProduct[];
  /** The Customer's carts; only read. */
  carts: Cart[];
  /** The conversation's open requests; never changed. */
  requests: OpenRequest[];
  room: RoomFor;
};

/** The working copy of one interpretation. */
type Work = {
  text: string;
  room: RoomFor;
  carts: Cart[];
  lines: CartLine[];
  known: Set<number>;
  byId: Map<number, AssistantProduct>;
  requests: OpenRequest[];
  /** The requests that were open before this message, by number: only these can be continued. */
  open: Map<number, OpenRequest>;
  handled: Handled[];
};

/** One entry of the answer with what belongs to it. */
type Item = {
  entry: Entry;
  /** Its matches: known Products, one each, best first. */
  matches: Candidate[];
  /** The Products that the answer lists as refused for its request. */
  refused: number[];
  /** The open request with its number, whatever the action. */
  open: OpenRequest | undefined;
};

/** The separator of a request's running description. */
const SEPARATOR = "; ";

const certaintyOf = (value: number) => Math.min(100, Math.max(0, value));
/** Keeps the last `max` of a list. */
const lastOf = <T>(list: T[], max: number) => list.slice(-max);
/** A request never gets more than this many cards (`pickCards`), so room is checked for no more candidates. */
const CANDIDATES_CHECKED_MAX = PRODUCTS_PER_MESSAGE_MAX;
const cut = (phrase: string) => phrase.slice(0, PHRASE_MAX);

/** The matches of one request: known Products only, one each (the most certain), ranked by certainty. */
function rankedMatches(answer: AssistantAnswer, number: number, known: Set<number>): Candidate[] {
  const best = new Map<number, number>();
  for (const m of answer.matches) {
    if (m.request !== number || !known.has(m.product_id)) continue;
    best.set(m.product_id, Math.max(best.get(m.product_id) ?? 0, certaintyOf(m.certainty)));
  }
  // Sort is stable: equal certainties keep the model's order.
  return [...best].map(([productId, certainty]) => ({ productId, certainty })).sort((a, b) => b.certainty - a.certainty);
}

const cartLine = (work: Work, productId: number) => work.lines.find((line) => line.productId === productId);

/** Where a card puts the Product: "+" for a search, "set" for a quantity change of a Product that is in a cart. */
function placeOf(work: Work, kind: Exclude<Kind, "remove">, productId: number): "add" | "set" {
  return kind === "quantity" && cartLine(work, productId) ? "set" : "add";
}

/**
 * Can the Product be had in this quantity, where the card would put it? A "+" adds to the first cart: its
 * pickup limits it, and it must hold what the cart has of the Product already. A "set" changes the line of
 * the first cart that has it: that cart's pickup limits the new quantity alone. `quantity` of the result is
 * the number that was checked.
 */
function roomFor(work: Work, place: "add" | "set", productId: number, quantity: number): Room & { quantity: number } {
  if (place === "set") {
    const cart = work.carts.find((c) => c.lines.some((line) => line.productId === productId));
    return { quantity, ...work.room(productId, quantity, cart?.pickup ?? null) };
  }
  const first = work.carts[0];
  const held = first?.lines.find((line) => line.productId === productId)?.quantity ?? 0;
  const total = Math.min(MAX_QUANTITY, quantity + held);
  return { quantity: total, ...work.room(productId, total, first?.pickup ?? null) };
}

/**
 * The candidates that can be had, among the most certain `CANDIDATES_CHECKED_MAX` of them: a model that lists
 * dozens of matches does not make the server search availability for each. When the best of them cannot, it becomes a notice (with what is left and
 * the next time), so the Customer is told why it is missing.
 */
function checkRoom(work: Work, kind: Exclude<Kind, "remove">, wanted: Candidate[], quantity: number) {
  const checked = wanted.slice(0, CANDIDATES_CHECKED_MAX).map((candidate) => ({ candidate, ...roomFor(work, placeOf(work, kind, candidate.productId), candidate.productId, quantity) }));
  const best = checked[0];
  const unavailable: Notice | null =
    best && !best.fits
      ? { kind: "unavailable", product: work.byId.get(best.candidate.productId)!, quantity: best.quantity, left: best.left, next: best.next }
      : null;
  return { candidates: checked.filter((c) => c.fits).map((c) => c.candidate), unavailable };
}

/** The Customer's words for a search: the entry's own, else the open request's, else what they wrote. */
function searchPhrase(entry: Entry, open: OpenRequest | undefined, text: string): string {
  return cut(oneLine(entry.phrase) || oneLine(entry.description) || open?.phrase || oneLine(text));
}

/** The words for a quantity change or a removal: the open request's first ("koláč s mákem", not "první"). */
function changePhrase(entry: Entry, open: OpenRequest | undefined, text: string): string {
  return cut(open?.phrase || oneLine(entry.phrase) || oneLine(entry.description) || oneLine(text));
}

/** The quantity the entry gives, else the open request's, else 1. */
function quantityOf(entry: Entry, open: OpenRequest | undefined): number {
  return entry.quantity === null ? (open?.quantity ?? MIN_QUANTITY) : clampQuantity(entry.quantity);
}

/** Keeps the first description and the newest refinements, dropping the oldest refinements first. */
function fitDescription(description: string): string {
  const parts = description.split(SEPARATOR);
  while (parts.join(SEPARATOR).length > DESCRIPTION_MAX && parts.length > 2) parts.splice(1, 1);
  return parts.join(SEPARATOR).slice(0, DESCRIPTION_MAX);
}

/**
 * The running description of a request: the old one and what the message says about the Product, joined.
 * A text that the old one has already (in any case) adds nothing; a text that has the old one replaces it.
 */
function runningDescription(old: string, said: string): string {
  const text = oneLine(said).slice(0, DESCRIPTION_MAX);
  if (text === "") return old;
  if (old === "") return text;
  if (old.toLowerCase().includes(text.toLowerCase())) return old;
  if (text.toLowerCase().includes(old.toLowerCase())) return text;
  return fitDescription(`${old}${SEPARATOR}${text}`);
}

/** A request that the message touches becomes the newest, so the one untouched for longest goes first at more than 10. */
function touch(work: Work, request: OpenRequest): void {
  work.requests = [...work.requests.filter((r) => r !== request), request];
}

/**
 * A search: a new request, or the refinement or rejection of an open one. A rejection refuses everything that
 * was shown; a refinement refuses only the Products that the answer lists (and that were shown). Refused
 * Products leave `shown` and are never shown for the request again.
 */
function search(work: Work, { entry, matches, refused, open }: Item, action: "new" | "refine" | "reject"): void {
  const shownBefore = open?.shown ?? [];
  const refusedNow = action === "reject" ? shownBefore : action === "refine" ? shownBefore.filter((id) => refused.includes(id)) : [];
  const quantity = quantityOf(entry, open);
  const phrase = searchPhrase(entry, open, work.text);
  // The phrase as it was before this message: `request.phrase` is overwritten below.
  const samePhrase = open !== undefined && oneLine(open.phrase).toLowerCase() === phrase.toLowerCase();

  const request: OpenRequest = open ?? {
    id: Math.max(0, ...work.requests.map((r) => r.id)) + 1,
    phrase,
    description: "",
    quantity,
    shown: [],
    rejected: [],
  };
  request.rejected = lastOf([...new Set([...request.rejected, ...refusedNow])], REJECTED_MAX);
  request.shown = request.shown.filter((id) => !refusedNow.includes(id));
  request.phrase = phrase;
  request.description = runningDescription(request.description, entry.description) || phrase;
  request.quantity = quantity;
  touch(work, request);

  const wanted = matches.filter((m) => !request.rejected.includes(m.productId));
  work.handled.push({
    kind: "search",
    request,
    phrase,
    quantity,
    ...checkRoom(work, "search", wanted, quantity),
    refusedShown: action === "reject" || (shownBefore.length > 0 && refusedNow.length === shownBefore.length),
    // A refine that keeps the open request's phrase and finds nothing is the Customer refusing what was shown.
    noMore: wanted.length === 0 && (matches.length > 0 || action === "reject" || (action === "refine" && samePhrase)),
  });
}

/**
 * A change of a quantity of an open request, or of a Product that is in a cart. It is no search, so it
 * never shrinks what was shown. Gives false when it is neither: then the caller treats it as a new search.
 */
function changeQuantity(work: Work, { entry, matches, open }: Item): boolean {
  // The best match, else the Product the entry names by its id (a Product of the bakery).
  const named = knownId(work, entry);
  const best = matches[0] ?? (named === undefined ? undefined : { productId: named, certainty: 100 });
  if (!open && !(best && cartLine(work, best.productId))) return false;

  const quantity = quantityOf(entry, open);
  // The best match, or everything shown. A refused Product only when it is in a cart.
  const targets = best ? [best.productId] : (open?.shown ?? []).filter((id) => work.known.has(id));
  const wanted = targets.filter((id) => !open?.rejected.includes(id) || cartLine(work, id));
  if (open) {
    open.quantity = quantity;
    touch(work, open);
  }
  work.handled.push({
    kind: "quantity",
    request: open ?? null,
    phrase: changePhrase(entry, open, work.text),
    quantity,
    ...checkRoom(work, "quantity", wanted.map((productId) => ({ productId, certainty: 100 })), quantity),
    refusedShown: false,
    noMore: targets.length > 0 && wanted.length === 0,
  });
  return true;
}

/** The entry's `product_id` when it is a Product of the bakery. Only a "quantity" and a "remove" look at it. */
const knownId = (work: Work, entry: Entry): number | undefined => (entry.product_id !== null && work.known.has(entry.product_id) ? entry.product_id : undefined);

/** A removal closes the open request. It has a card only when the Product is in a cart. */
function removeEntry(work: Work, { entry, matches, open }: Item): void {
  if (open) work.requests = work.requests.filter((r) => r !== open);
  // The first match that is in a cart, else the entry's own id when it is in a cart, else a shown Product that is.
  const named = knownId(work, entry);
  const target =
    matches.find((m) => cartLine(work, m.productId))?.productId ??
    (named !== undefined && cartLine(work, named) ? named : undefined) ??
    open?.shown.find((id) => work.known.has(id) && cartLine(work, id));
  if (target === undefined) return;
  work.handled.push({
    kind: "remove",
    request: null,
    phrase: changePhrase(entry, open, work.text),
    quantity: cartLine(work, target)!.quantity,
    candidates: [{ productId: target, certainty: 100 }],
    unavailable: null,
    refusedShown: false,
    noMore: false,
  });
}

/**
 * The one place that tells the actions apart. A "refine" or "reject" of a request that is not open, and a
 * "quantity" of something that is neither open nor in a cart, are a new search.
 */
function handleEntry(work: Work, answer: AssistantAnswer, entry: Entry): void {
  const item: Item = {
    entry,
    matches: rankedMatches(answer, entry.request, work.known),
    refused: answer.refused.filter((r) => r.request === entry.request).map((r) => r.product_id),
    open: work.open.get(entry.request),
  };
  switch (entry.action) {
    case "remove":
      return removeEntry(work, item);
    case "quantity":
      if (!changeQuantity(work, item)) search(work, { ...item, open: undefined }, "new");
      return;
    case "refine":
    case "reject":
      return search(work, item, item.open ? entry.action : "new");
    case "new":
      return search(work, { ...item, open: undefined }, "new");
  }
}

/** What stays shown for a request after the cards are known. */
function shownAfter(h: Handled, request: OpenRequest, onCards: Set<number>): number[] {
  const now = h.candidates.map((c) => c.productId).filter((id) => onCards.has(id));
  // A search that shows nothing leaves what was shown; a quantity change only adds to it.
  if (h.kind === "search") return now.length > 0 ? now : request.shown;
  return lastOf([...new Set([...request.shown, ...now])], PRODUCTS_PER_MESSAGE_MAX);
}

/** Interprets the entries of an answer one by one. */
export function interpretAnswer(answer: AssistantAnswer, context: Context): Interpretation {
  const { catalog, carts } = context;
  // Working copies: the conversation that came in is never changed.
  const requests = context.requests.map((r) => ({ ...r, shown: [...r.shown], rejected: [...r.rejected] }));
  const work: Work = {
    text: context.text,
    room: context.room,
    carts,
    lines: carts.flatMap((cart) => cart.lines),
    known: new Set(catalog.map((p) => p.id)),
    byId: new Map(catalog.map((p) => [p.id, p])),
    requests,
    open: new Map(requests.map((r) => [r.id, r])),
    handled: [],
  };

  // One entry per request number (the first); only the first 10 are handled.
  const numbers = new Set<number>();
  const entries = answer.requests.filter((entry) => !numbers.has(entry.request) && numbers.add(entry.request));
  for (const entry of entries.slice(0, PRODUCTS_PER_MESSAGE_MAX)) handleEntry(work, answer, entry);
  const rest = entries.slice(PRODUCTS_PER_MESSAGE_MAX);

  // The cards: only the Products the rule picks, each with the phrase and the quantity of its entry.
  const { handled } = work;
  const picked = pickCards(handled.map((h) => h.candidates));
  const cards: Card[] = picked.map(({ index, productId }) => {
    const h = handled[index];
    return {
      product: work.byId.get(productId)!,
      phrase: h.phrase,
      quantity: h.quantity,
      action: h.kind === "remove" ? "remove" : placeOf(work, h.kind, productId),
    };
  });
  const onCards = new Set(picked.map((card) => card.productId));

  const notices: Notice[] = [];
  const missed: number[] = [];
  const notFound: number[] = [];
  for (const h of handled) {
    if (h.request) h.request.shown = shownAfter(h, h.request, onCards);
    if (h.kind === "remove") continue;
    if (h.unavailable) notices.push(h.unavailable);
    else if (!h.candidates.some((c) => onCards.has(c.productId))) {
      notices.push(h.noMore ? { kind: "no_more", phrase: h.phrase } : { kind: "not_found", phrase: h.phrase });
      if (h.kind === "search" && h.request) {
        missed.push(h.request.id);
        if (!h.noMore) notFound.push(h.request.id);
      }
    }
  }
  if (rest.length > 0) notices.push({ kind: "too_many", phrases: rest.slice(0, PRODUCTS_PER_MESSAGE_MAX).map((entry) => searchPhrase(entry, undefined, context.text)) });

  return {
    cards,
    notices,
    requests: lastOf(work.requests, OPEN_REQUESTS_MAX),
    searched: handled.some((h) => h.kind === "search"),
    searchCard: picked.some(({ index }) => handled[index].kind === "search"),
    refusedShown: handled.some((h) => h.refusedShown),
    missed,
    notFound,
  };
}
