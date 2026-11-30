/** Reading what a form sent. A server action and a route handler are public endpoints, so every field is checked. */

/** A text field, or "" when it is missing or a file. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** A whole number written in plain digits (up to 9, spaces around it allowed), or null. */
export function parseInteger(text: string): number | null {
  const value = text.trim();
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
}

/** A form field that holds a whole number (see `parseInteger`), or null. */
export function formInteger(form: FormData, name: string): number | null {
  return parseInteger(formText(form, name));
}
