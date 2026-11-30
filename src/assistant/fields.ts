/** The assistant's limits. No imports: the chat in the browser reads them too. */

/** The longest message a Customer can send, in characters. */
export const MESSAGE_MAX = 500;
/** How many of the last messages of a conversation are kept and sent to the model. */
export const MESSAGES_KEPT = 4;
/** How many open requests a conversation keeps; the oldest go. */
export const OPEN_REQUESTS_MAX = 10;
/** At most this many Products of one message get cards; the assistant asks for the rest in the next message. */
export const PRODUCTS_PER_MESSAGE_MAX = 10;
/** The longest phrase of a request (the Customer's own words for a Product), in characters. */
export const PHRASE_MAX = 80;
/** The longest running description of a request, in characters. */
export const DESCRIPTION_MAX = 300;
/** The longest reply, and so the longest kept message of the assistant, in characters. */
export const REPLY_MAX = 800;
/** How many failed attempts in a row make the assistant ask a question with buttons. */
export const FAILED_ATTEMPTS_LIMIT = 3;
/** The longest question, in characters. */
export const QUESTION_MAX = 200;
/** The longest button of a question, in characters. */
export const OPTION_MAX = 40;
/** How many refused Products a request remembers; the oldest go. */
export const REJECTED_MAX = 50;
