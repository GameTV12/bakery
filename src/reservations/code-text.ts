/**
 * Reading a Pickup Code from text. No `node:` imports on purpose: the browser's QR scanner uses it
 * too (`pickup-code.ts`, which makes codes, needs `node:crypto`).
 */

/** "R-" or "R", then 4 digits, or just the 4 digits; dashes, spaces and case do not matter. */
const TYPED_CODE = /^(?:r[\s-]*)?(\d{4})$/i;

/** The canonical Pickup Code ("R-4821") for what a person typed or a QR code held, or null when it is no code. */
export function parsePickupCode(text: string): string | null {
  const digits = TYPED_CODE.exec(text.trim())?.[1];
  return digits ? `R-${digits}` : null;
}
