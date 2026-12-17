/** The longest Product name, in characters. */
export const PRODUCT_NAME_MAX = 100;
/** The longest Product description, in characters. */
export const PRODUCT_DESCRIPTION_MAX = 300;
/** The highest price: 100,000 Kč, in haléře. */
export const PRICE_MAX_MINOR = 10_000_000;

/** Does the text have 1 to `max` characters? */
export const fits = (text: string, max: number): boolean => text.length >= 1 && text.length <= max;

/**
 * A name and a description are one line. A browser sends the line breaks of a textarea as CRLF; each
 * one, with the spaces around it, becomes one space, and the ends are trimmed. So a pasted line break
 * breaks nothing on the menu and does not make the Czech text look changed. Linear: it splits at the breaks
 * instead of matching the spaces around them, which a long run of spaces would make quadratic.
 */
export const oneLine = (text: string): string =>
  text
    .split(/[\r\n\u2028\u2029]/)
    .map((piece) => piece.trim())
    .filter((piece) => piece !== "")
    .join(" ");
