/**
 * Masks what could identify a Customer in a text before it goes to the model. The assistant has no input for a
 * name or a phone number, but a Customer may type them into the chat, and the browser holds the conversation
 * between messages, so this runs on everything that reaches a prompt.
 */

/** Between two digits of a number: up to 3 of space, dot, dash, en dash, slash and brackets. */
const GAP = "[ \\u00a0.\\-–/()]{0,3}";
/** `count` more digits, each with a gap before it. */
const digits = (count: number | string) => `(?:${GAP}\\d){${count}}`;
/**
 * A phone number has a known length in each country, so a quantity after a number ("777123456 10 housek")
 * is not swallowed by it. The alternatives are tried in this order: the international prefixes of Czechia,
 * Slovakia, Ukraine and Vietnam with 9 digits; Russia and Kazakhstan with 10; any other international number
 * (8 to 14 digits after the plus); a Russian 8 9xx number; a national number with a leading 0 and 9 digits
 * (Slovak); and 9 digits (Czech). Digits that follow without a gap belong to the number, and it cannot start
 * inside a longer run of digits.
 */
const PHONE = new RegExp(
  `(?<!\\d)(?:` +
    [
      `(?:\\+|00)${GAP}(?:420|421|380|84)${digits(9)}`,
      `(?:\\+|00)${GAP}7${digits(10)}`,
      `\\+${GAP}\\d${digits("7,13")}`,
      `8${GAP}9${digits(9)}`,
      `0${digits(9)}`,
      `[1-9]${digits(8)}`,
    ].join("|") +
    `)\\d*`,
  "g",
);
/**
 * An address usually has the name in it ("jana.novakova@..."), so it is masked as well as a name is.
 */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** The apostrophes of Ukrainian "ім'я" and of "name's" as people type them. */
const APOSTROPHE = "['’ʼ`]";
/** How a person introduces themselves, in Czech, Slovak, English, Russian, Ukrainian and Vietnamese. */
const INTRODUCTIONS = [
  "jmenuji se",
  "jmenuju se",
  "se jmenuji",
  "se jmenuju",
  "moje jméno je",
  "mé jméno je",
  "na jméno",
  "volám sa",
  "sa volám",
  "moje meno je",
  "na meno",
  "my name is",
  `my name${APOSTROPHE}s`,
  "меня зовут",
  "моё имя",
  "мое имя",
  "на имя",
  "мене звати",
  "мене звуть",
  `моє ім${APOSTROPHE}я`,
  `на ім${APOSTROPHE}я`,
  "tên tôi là",
  "tôi tên là",
  "tên em là",
  "em tên là",
  "tên mình là",
  "mình tên là",
].map((phrase) => phrase.replace(/ /g, "\\s+"));

const LETTER = "[\\p{L}\\p{M}\\p{N}]";
const INTRODUCTION = `(?:${INTRODUCTIONS.join("|")})(?!${LETTER})`;
const WORD = `[\\p{L}\\p{M}][\\p{L}\\p{M}'’-]*`;
// The introduction, a colon or a dash if there is one, the first word of the name, and up to 3 words that may
// continue it. A word that starts another introduction ends the name: "jmenuji se Jana na jméno Petr" has two.
const NAME = new RegExp(
  `(?<!${LETTER})(${INTRODUCTIONS.join("|")})(?:(\\s*[:\\-–—])\\s*|\\s+)${WORD}((?:\\s+(?!${INTRODUCTION})${WORD}){0,3})`,
  "giu",
);

/** The Czech and Slovak titles that Staff put before a surname ("pro paní Novákovou"), in the cases people use. */
const TITLES = [
  "pan", "pana", "panu", "panem", "pane", "pán", "pána", "pánovi",
  "paní", "pani",
  "slečna", "slečny", "slečně", "slečnu", "slečnou",
];
/** A word in any case, written out letter by letter: the flag `i` would also make `\p{Lu}` match a lower-case letter. */
const anyCase = (word: string) => [...word].map((c) => (c === c.toUpperCase() ? c : `[${c}${c.toUpperCase()}]`)).join("");
// A title, then one to three capitalised words: "paní chce 5 rohlíků" has none, so it stays as it is.
const TITLED_NAME = new RegExp(
  `(?<!${LETTER})(${TITLES.map(anyCase).join("|")})((?:\\s+\\p{Lu}[\\p{L}\\p{M}'’-]*){1,3})(?![\\p{L}\\p{M}])`,
  "gu",
);

/** Words that start the rest of the sentence after a name: "jmenuju se jana a chci rohlík". */
const SENTENCE_STARTERS = new Set(
  (
    "a i aj že chci chcem chtěl chtěla potřebuji potřebuju prosím and want would need please " +
    "и а хочу хотел хотела і й та хотів хотіла và muốn cần cho"
  ).split(" "),
);

const startsWithCapital = (word: string) => word[0] !== word[0].toLowerCase();

/** One pass over the names of a text. */
function maskNames(text: string): string {
  return text.replace(NAME, (_match, introduction: string, separator: string | undefined, rest: string) => {
    const words = rest.match(/\s+\S+/g) ?? [];
    // The first word is always a name. The second one too, in any case, unless it starts the rest of the sentence;
    // the third and fourth only while they are capitalised.
    let consumed = 0;
    const [second] = words;
    if (second !== undefined && !SENTENCE_STARTERS.has(second.trim().toLowerCase())) {
      consumed = 1;
      while (consumed < words.length && startsWithCapital(words[consumed].trim())) consumed++;
    }
    return `${introduction}${separator ?? ""} [name]${words.slice(consumed).join("")}`;
  });
}

/** The name after a title: "pro paní Novákovou 5 rohlíků" gives "pro paní [name] 5 rohlíků". */
function maskTitledNames(text: string): string {
  return text.replace(TITLED_NAME, (_match, title: string) => `${title} [name]`);
}

/**
 * Hides phone numbers, e-mail addresses and names in a text. A name is hidden after an introduction
 * ("jmenuji se", "my name is", "меня зовут" ...): the first two words after it in any case (the second unless
 * it starts the rest of the sentence), the next ones while they are capitalised. Staff on the phone write the
 * caller's name after a Czech or Slovak title ("pro paní Novákovou"): one to three capitalised words after
 * "pan", "paní", "slečna" in their cases are hidden too, and only capitalised ones, because "paní chce 5 rohlíků"
 * has no name in it. This is best effort: a lower-case surname is not hidden, and a name without an introduction
 * or a title cannot be told from a Product. The chats ask the user not to write one.
 * Idempotent: masking a masked text changes nothing.
 */
export function maskPersonalData(text: string): string {
  let masked = text.normalize("NFC").replace(EMAIL, "[e-mail]").replace(PHONE, "[phone]");
  // Repeat until nothing changes, so that two introductions that stand close together are both masked.
  for (let previous = ""; previous !== masked; ) {
    previous = masked;
    masked = maskTitledNames(maskNames(masked));
  }
  return masked;
}
