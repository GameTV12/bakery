/** Reading what a form sent. A server action and a route handler are public endpoints, so every field is checked. */

/** A text field, or "" when it is missing or a file. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** A whole number written in plain digits (up to 9, spaces around it allowed), or null. */
export function formInteger(form: FormData, name: string): number | null {
  const value = formText(form, name).trim();
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
}
