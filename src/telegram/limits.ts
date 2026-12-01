/** What the Bot API allows, named once for the bot. (The fake client has its own numbers on purpose: it is the check.) */

import { shorten } from "@/lib/shorten";

/** A message's text: 1 to 4096 characters. */
export const TEXT_MAX = 4096;
/** A photo's caption: 0 to 1024 characters. */
export const CAPTION_MAX = 1024;
/** A toast that answers a press: 0 to 200 characters. */
export const TOAST_MAX = 200;
/** The text of an inline button. The Bot API has no documented limit, but a button that is wider than this is cut by the clients. */
const BUTTON_TEXT_MAX = 64;
/** The number of buttons in one keyboard: not documented, 100 in practice. */
export const KEYBOARD_BUTTONS_MAX = 100;

/** The text of a button. */
export const buttonText = (text: string): string => shorten(text, BUTTON_TEXT_MAX);
