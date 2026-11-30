export type Saved = { kind: "saved" };
/** The wrong fields, all of them. */
export type Invalid<E extends string> = { kind: "invalid"; errors: E[] };

/** What saving a form can answer: saved, wrong fields, or the thing to change is gone. */
export type SaveResult<E extends string> = Saved | Invalid<E> | { kind: "not_found" };
