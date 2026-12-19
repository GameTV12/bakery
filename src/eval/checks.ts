/**
 * The checks of the Golden Set (`.scratch/hand-in/golden-set.md`): small typed predicates on what the assistant
 * answered, all pure. A criterion of a case (`cases.ts`) is a text and one of these. No second model judges anything:
 * the cards, the notices, the question, the language the model reported and plain words in the reply are enough.
 */

export type CardAction = "add" | "set" | "remove";
export type Pickup = { date: string; time: string };

/** What the scoring sees of one card: the Product by its slug, its Category by its Czech name. */
export type AnswerCard = { slug: string; category: string; quantity: number; action: CardAction; phrase: string };

/** What it sees of a notice. "unavailable" has the Product's slug and the next pickup it can be had at, if any. */
export type AnswerNotice =
  | { kind: "not_found"; phrase: string }
  | { kind: "no_more"; phrase: string }
  | { kind: "unavailable"; slug: string; next: Pickup | null }
  | { kind: "too_many"; phrases: string[] };

/** What the scoring sees of the engine's answer to one message (the `Turn`, as plain data). */
export type Answer = {
  kind: "answer" | "overloaded";
  /** The tag the model reported for its reply: "sk" stays "sk". */
  language: string;
  /** The language of the app's own sentences: Slovak reads Czech. */
  locale: string;
  cards: AnswerCard[];
  notices: AnswerNotice[];
  question: { text: string; options: string[] } | null;
  reply: string;
};

/** What a check sees: the answers to all messages of the case so far (the last one is checked) and the case's pickup. */
export type Context = { answers: Answer[]; pickup: Pickup | null };

/**
 * A card matches by Product (any of the slugs) or by Category (its Czech name, as the demo catalog has it), and
 * optionally by its quantity and its action.
 */
export type CardPattern = ({ slugs: string[] } | { category: string }) & { quantity?: number; action?: CardAction };

export type Check =
  /** The card at `position` (counting from 1) matches. "The best card for the k-th request" is card k. */
  | { kind: "card"; position: number; card: CardPattern }
  /** Every card from `from` to `to` (counting from 1) is from the Category. A missing card fails it. */
  | { kind: "cardsInCategory"; from: number; to: number; category: string }
  | { kind: "count"; op: "exactly" | "atLeast" | "atMost"; n: number }
  /** Some card matches. */
  | { kind: "among"; card: CardPattern }
  /** Every card is from the Category, and there is at least one. */
  | { kind: "everyInCategory"; category: string }
  /** Some card is of a Product that was on a card of answer `answer` (counting from 1). */
  | { kind: "shownBefore"; answer: number }
  /** Every card is an "add" of at most `quantity` pieces, and there is at least one. */
  | { kind: "everyAddAtMost"; quantity: number }
  /** A "not_found" notice, whose phrase contains `phrase` when given (case and diacritics ignored). */
  | { kind: "notice"; notice: "not_found"; phrase?: string }
  | { kind: "notice"; notice: "no_more" }
  /** A "too_many" notice whose phrases contain each of `texts` (case and diacritics ignored). */
  | { kind: "notice"; notice: "too_many"; texts: string[] }
  /** An "unavailable" notice for the Product with a next pickup later than the case's pickup, optionally on `date`. */
  | { kind: "notice"; notice: "unavailable"; slug: string; date?: string }
  /** A question with `min` to `max` options. */
  | { kind: "question"; min: number; max: number }
  /** There is a question and the turn's locale is `locale`. */
  | { kind: "questionLocale"; locale: string }
  /**
   * The language the model reported is `language`, and the reply text fits it (`replyFits`): a model that reports
   * "uk" and writes in Czech has not answered in Ukrainian.
   */
  | { kind: "replyLanguage"; language: string }
  /**
   * The reply contains: "word", a word or phrase as whole words (Unicode boundaries, any case); "stem", a word that
   * starts with the text (case-sensitive); "text", a substring (any case).
   */
  | { kind: "reply"; match: "word" | "stem" | "text"; text: string }
  | { kind: "all"; checks: Check[] }
  | { kind: "any"; checks: Check[] };

/** A card pattern for a Product, or any of several. */
export function product(slugs: string | string[], more: { quantity?: number; action?: CardAction } = {}): CardPattern {
  return { slugs: Array.isArray(slugs) ? slugs : [slugs], ...more };
}

/** A card pattern for a Category. */
export function inCategory(category: string, more: { quantity?: number; action?: CardAction } = {}): CardPattern {
  return { category, ...more };
}

/** Letters of the Czech and Slovak alphabets that English does not use. */
const CZECH_SLOVAK_LETTERS = /[čďěňřšťůžáéíóúýäľĺŕ]/giu;
const CYRILLIC = /\p{Script=Cyrillic}/u;
/** The letters that only Vietnamese uses: ă â đ ê ô ơ ư, and a vowel with a tone mark (U+1EA0 to U+1EF9). */
const VIETNAMESE = /[ăâđêôơưĂÂĐÊÔƠƯ\u1ea0-\u1ef9]/u;

/** Does the reply text fit the language tag? Only the six tags of the bakery are told apart; any other fits. */
export function replyFits(language: string, reply: string): boolean {
  const text = reply.normalize("NFC");
  switch (language) {
    case "uk":
    case "ru":
      return CYRILLIC.test(text);
    case "vi":
      return VIETNAMESE.test(text);
    case "en":
      return (text.match(CZECH_SLOVAK_LETTERS) ?? []).length < 3;
    case "cs":
    case "sk":
      return !CYRILLIC.test(text);
    default:
      return true;
  }
}

/** Lower case without diacritics: how texts are compared where the model's own words are meant. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NOT_WORD = "[\\p{L}\\p{M}\\p{N}]";

function matchesCard(pattern: CardPattern, card: AnswerCard): boolean {
  const where = "slugs" in pattern ? pattern.slugs.includes(card.slug) : card.category === pattern.category;
  return where && (pattern.quantity === undefined || card.quantity === pattern.quantity) && (pattern.action === undefined || card.action === pattern.action);
}

function replyHas(reply: string, match: "word" | "stem" | "text", text: string): boolean {
  const haystack = reply.normalize("NFC");
  const needle = text.normalize("NFC");
  if (match === "text") return haystack.toLowerCase().includes(needle.toLowerCase());
  // A phrase may be split by any run of white space.
  const body = needle.split(/\s+/).map(escapeRegExp).join("\\s+");
  if (match === "word") return new RegExp(`(?<!${NOT_WORD})${body}(?!${NOT_WORD})`, "iu").test(haystack);
  return new RegExp(`(?<!${NOT_WORD})${body}`, "u").test(haystack);
}

/** Does the check hold on the last answer of the context? */
export function holds(check: Check, context: Context): boolean {
  const { answers, pickup } = context;
  const last = answers.at(-1);
  if (!last) return false;
  const { cards } = last;

  switch (check.kind) {
    case "all":
      return check.checks.every((c) => holds(c, context));
    case "any":
      return check.checks.some((c) => holds(c, context));
    case "card": {
      const found = cards[check.position - 1];
      return found !== undefined && matchesCard(check.card, found);
    }
    case "cardsInCategory": {
      for (let position = check.from; position <= check.to; position++) {
        if (cards[position - 1]?.category !== check.category) return false;
      }
      return true;
    }
    case "count":
      return check.op === "exactly" ? cards.length === check.n : check.op === "atLeast" ? cards.length >= check.n : cards.length <= check.n;
    case "among":
      return cards.some((card) => matchesCard(check.card, card));
    case "everyInCategory":
      return cards.length > 0 && cards.every((card) => card.category === check.category);
    case "shownBefore": {
      const earlier = answers[check.answer - 1];
      if (!earlier || check.answer >= answers.length) return false;
      const shown = new Set(earlier.cards.map((card) => card.slug));
      return cards.some((card) => shown.has(card.slug));
    }
    case "everyAddAtMost":
      return cards.length > 0 && cards.every((card) => card.action === "add" && card.quantity <= check.quantity);
    case "notice":
      return noticeHolds(check, last.notices, pickup);
    case "question":
      return last.question !== null && last.question.options.length >= check.min && last.question.options.length <= check.max;
    case "questionLocale":
      return last.question !== null && last.locale === check.locale;
    case "replyLanguage":
      return last.language === check.language && replyFits(check.language, last.reply);
    case "reply":
      return replyHas(last.reply, check.match, check.text);
  }
}

function noticeHolds(check: Extract<Check, { kind: "notice" }>, notices: AnswerNotice[], pickup: Pickup | null): boolean {
  switch (check.notice) {
    case "not_found":
      return notices.some((n) => n.kind === "not_found" && (check.phrase === undefined || plain(n.phrase).includes(plain(check.phrase))));
    case "no_more":
      return notices.some((n) => n.kind === "no_more");
    case "too_many":
      return notices.some((n) => n.kind === "too_many" && check.texts.every((text) => n.phrases.some((phrase) => plain(phrase).includes(plain(text)))));
    case "unavailable":
      return notices.some((n) => {
        if (n.kind !== "unavailable" || n.slug !== check.slug || n.next === null) return false;
        if (check.date !== undefined && n.next.date !== check.date) return false;
        // "YYYY-MM-DD" and "HH:mm" sort as the time does.
        return pickup === null || `${n.next.date} ${n.next.time}` > `${pickup.date} ${pickup.time}`;
      });
  }
}
