/** Kč as a person types them, and as an input shows them. Amounts are whole haléře (1 Kč = 100). */

/**
 * "4,50" -> 450, "4.5" -> 450, "79" -> 7900, "1 000" -> 100000. A space (also a non-breaking one, as Czech
 * number formats write it) may only group thousands: "4 50" could be 4,50 or 450, so it is null like
 * anything else that is not an amount of at most two decimals ("", "abc", "-1", "1,234", "1e3").
 */
export function parseKc(text: string): number | null {
  const match = /^(\d{1,9}|\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1].replace(/\D/g, "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** For the value of an input: 450 -> "4,50", 7900 -> "79", 100000 -> "1000". */
export function formatKc(minor: number): string {
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2).replace(".", ",");
}
