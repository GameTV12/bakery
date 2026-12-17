import { randomInt } from "node:crypto";

const FIRST = 1000;
const LAST = 9999;
/** How many Pickup Codes there are: R-1000 to R-9999. */
export const PICKUP_CODE_COUNT = LAST - FIRST + 1;

const codeOf = (n: number) => `R-${n}`;

/** Is at least one code not in `taken`? */
export function hasFreeCode(taken: ReadonlySet<string>): boolean {
  for (let n = FIRST; n <= LAST; n++) if (!taken.has(codeOf(n))) return true;
  return false;
}

/**
 * A new Pickup Code: "R-" and 4 digits, e.g. R-4821, chosen uniformly among the codes not in `taken`. The service
 * says which ones those are, so there are no blind retries even when most of the 9,000 codes are held.
 */
export function generatePickupCode(taken: ReadonlySet<string> = new Set()): string {
  if (taken.size < PICKUP_CODE_COUNT / 2) {
    // Mostly free: drawing until a free one turns up is still uniform and takes under two draws.
    for (;;) {
      const code = codeOf(randomInt(FIRST, LAST + 1));
      if (!taken.has(code)) return code;
    }
  }
  const free: string[] = [];
  for (let n = FIRST; n <= LAST; n++) if (!taken.has(codeOf(n))) free.push(codeOf(n));
  if (free.length === 0) throw new Error("No free Pickup Code");
  return free[randomInt(free.length)];
}
