/**
 * Masks what could identify a Customer in a text before it goes to the model. The assistant has no input for a
 * name or a phone number, but a Customer may type them into the chat, and the browser holds the conversation
 * between messages, so this runs on everything that reaches a prompt.
 */

/** A digit: ASCII, or full-width (U+FF10 to U+FF19), as an East Asian keyboard types them. */
const DIGIT = "[\\d\\uff10-\\uff19]";
/**
 * Between two digits of a number: up to 3 of space, no-break space, thin space, narrow no-break space, dot,
 * dash, en dash, em dash, underscore, slash and brackets.
 */
const GAP = "[ \\u00a0\\u2009\\u202f.\\-–—_/()]{0,3}";
/** `count` more digits, each with a gap before it. */
const digits = (count: number | string) => `(?:${GAP}${DIGIT}){${count}}`;
/**
 * A date (d.m.yyyy, d. m. yyyy) and a time (h:mm) are not phone numbers, but their digits would add up to one
 * ("24.12.2026 10:00" has 10 digits in a row of gaps). Both are matched first and left as they are.
 */
const DATE = `\\d{1,2}\\.[ \\u00a0]?\\d{1,2}\\.[ \\u00a0]?\\d{4}(?!\\d)`;
const TIME = `\\d{1,2}:\\d{2}(?!\\d)`;
/**
 * A phone number has a known length in each country, so a quantity after a number ("777123456 10 housek")
 * is not swallowed by it. The alternatives are tried in this order: the international prefixes of Czechia,
 * Slovakia, Ukraine and Vietnam with 9 digits; Russia and Kazakhstan with 10; any other international number
 * (8 to 14 digits after the plus); a Russian 8 9xx number; a national number with a leading 0 and 9 digits
 * (Slovak); and 9 digits (Czech). Digits that follow without a gap belong to the number, and it cannot start
 * inside a longer run of digits.
 */
const PHONE =
  `(?:` +
  [
    `(?:\\+|00)${GAP}(?:420|421|380|84)${digits(9)}`,
    `(?:\\+|00)${GAP}7${digits(10)}`,
    `\\+${GAP}${DIGIT}${digits("7,13")}`,
    `8${GAP}9${digits(9)}`,
    `[0\uff10]${digits(9)}`,
    `[1-9\uff11-\uff19]${digits(8)}`,
  ].join("|") +
  `)${DIGIT}*`;
/** A date or a time (group 1, kept), else a phone number (masked). */
const PHONE_OR_DATE = new RegExp(`(?<!${DIGIT})(?:(${DATE}|${TIME})|${PHONE})`, "g");
/**
 * An address usually has the name in it ("jana.novakova@..."), so it is masked as well as a name is. A match
 * starts only at the beginning of a run of the characters that can precede the at sign: otherwise every
 * start inside a long run would read the rest of it again, and the time would grow with the square of its length.
 */
const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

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
/**
 * The short introductions that people write in a chat ("Jsem Jana Nováková", "I'm John"). They are common words too
 * ("jsem rád", "I'm hungry", "я хочу"), so a name after them is only a capitalised word, the way a name after a
 * title is: a lower-case word is not a name.
 */
const SHORT_INTRODUCTIONS = [
  "já jsem",
  "jsem",
  "ja som",
  "som",
  "tady",
  "this is",
  "i am",
  "я",
  "это",
  "це",
  "tôi là",
  "em là",
  "mình là",
].map((phrase) => anyCase(phrase).replace(/ /g, "\\s+"));
// "I'm" has an apostrophe that people type in more than one way.
SHORT_INTRODUCTIONS.push(`[iI]${APOSTROPHE}[mM]`);
const INTRODUCED_NAME = new RegExp(
  `(?<!${LETTER})(${SHORT_INTRODUCTIONS.join("|")})\\s+\\p{Lu}[\\p{L}\\p{M}'’-]*(?:\\s+\\p{Lu}[\\p{L}\\p{M}'’-]*){0,2}(?![\\p{L}\\p{M}])`,
  "gu",
);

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

/** The capitalised name after a short introduction: "Jsem Jana Nováková, telefon" gives "Jsem [name], telefon". */
function maskIntroducedNames(text: string): string {
  return text.replace(INTRODUCED_NAME, (_match, introduction: string) => `${introduction} [name]`);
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
 * has no name in it. The short introductions ("jsem", "I'm", "я" ...) are common words, so after them only
 * capitalised words are hidden ("Jsem Jana Nováková"; "jsem rád" stays), one to three. This is best effort: a lower-case surname is not hidden, and a name without an introduction
 * or a title cannot be told from a Product. The chats ask the user not to write one.
 * Idempotent: masking a masked text changes nothing.
 */
export function maskPersonalData(text: string): string {
  let masked = text.normalize("NFC").replace(EMAIL, "[e-mail]").replace(PHONE_OR_DATE, (match, kept: string | undefined) => kept ?? "[phone]");
  // Repeat until nothing changes, so that two introductions that stand close together are both masked.
  for (let previous = ""; previous !== masked; ) {
    previous = masked;
    masked = maskIntroducedNames(maskTitledNames(maskNames(masked)));
  }
  return masked;
}
