import { describe, expect, it } from "vitest";
import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uk from "../../messages/uk.json";
import vi from "../../messages/vi.json";
import { LOCALES } from "./locale";

const FILES = { cs, en, vi, uk, ru };
/** The namespaces that exist in all five languages. */
const SHARED = ["Pickup", "ProductPhoto", "SignIn", "Telegram"] as const;

/** Every key of a namespace with its text ("Telegram.start" -> "..."). */
function flatten(namespace: unknown, prefix = ""): [string, string][] {
  return Object.entries(namespace as Record<string, unknown>).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value] as [string, string]] : flatten(value, `${prefix}${key}.`),
  );
}

/** The placeholders of a message, sorted: "{count}× {name}" -> ["count", "name"]. */
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

describe("the message files of the bot", () => {
  describe.each(SHARED)("the namespace %s", (namespace) => {
    const czech = new Map(flatten(cs[namespace]));

    it.each(["en", "vi", "uk", "ru"] as const)("has in %s the keys and the placeholders of Czech, and nothing empty", (locale) => {
      const own = new Map(flatten(FILES[locale][namespace]));

      expect([...own.keys()].sort()).toEqual([...czech.keys()].sort());
      for (const [key, text] of own) {
        expect(text.trim(), `${locale} ${namespace}.${key}`).not.toBe("");
        expect(placeholders(text), `${locale} ${namespace}.${key}`).toEqual(placeholders(czech.get(key)!));
      }
    });

    it("has no empty text in Czech", () => {
      for (const [key, text] of czech) expect(text.trim(), key).not.toBe("");
    });
  });

  it("fits what Telegram allows: a command description of 1 to 256 characters", () => {
    for (const locale of LOCALES) {
      for (const key of ["commandStart", "commandMenu"] as const) {
        const description = FILES[locale].Telegram[key];
        expect(description.length, `${locale} ${key}`).toBeGreaterThanOrEqual(1);
        expect(description.length, `${locale} ${key}`).toBeLessThanOrEqual(256);
      }
    }
  });

  it("says the same overloaded sentence in Czech as the web chat does", () => {
    expect(cs.Telegram.overloaded).toBe(cs.Assistant.overloaded);
    expect(cs.Telegram.overloaded).toBe("AI pomocník je teď přetížený, vyberte prosím z menu");
  });
});
