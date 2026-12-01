import { isPluralElement, isSelectElement, isTagElement, parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

/**
 * Checks a message file of one language against the Czech one. Every problem is one readable line that starts with the
 * language, so a failing test says what to fix. Nothing is returned for a file that is complete: the same keys, a real
 * text in each, valid ICU, the same placeholders as Czech, and every plural category of the language.
 */

/** Every text of a messages object with its path ("Checkout.errors.name"). Anything that is not an object is a text. */
function flatten(value: unknown, prefix = ""): Map<string, unknown> {
  const texts = new Map<string, unknown>();
  const isBranch = typeof value === "object" && value !== null && !Array.isArray(value);
  if (!isBranch) {
    texts.set(prefix, value);
    return texts;
  }
  for (const [key, child] of Object.entries(value)) {
    for (const [path, text] of flatten(child, prefix ? `${prefix}.${key}` : key)) texts.set(path, text);
  }
  return texts;
}

/** The names of the arguments of a parsed message, also inside plural, select and tag branches. */
function argumentNames(elements: MessageFormatElement[], names = new Set<string>()): Set<string> {
  for (const element of elements) {
    if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
    if (isTagElement(element)) {
      argumentNames(element.children, names);
      continue;
    }
    names.add(element.value);
    if (isPluralElement(element) || isSelectElement(element)) {
      for (const option of Object.values(element.options)) argumentNames(option.value, names);
    }
  }
  return names;
}

/** The plurals of a parsed message, also the ones inside other plurals, selects and tags. */
function pluralsOf(elements: MessageFormatElement[]): { options: string[]; type: Intl.PluralRulesOptions["type"] }[] {
  return elements.flatMap((element) => {
    if (isPluralElement(element)) {
      return [{ options: Object.keys(element.options), type: element.pluralType }, ...Object.values(element.options).flatMap((o) => pluralsOf(o.value))];
    }
    if (isSelectElement(element)) return Object.values(element.options).flatMap((o) => pluralsOf(o.value));
    if (isTagElement(element)) return pluralsOf(element.children);
    return [];
  });
}

const placeholderList = (names: string[]) => (names.length > 0 ? names.map((name) => `{${name}}`).join(", ") : "none");

export function localeProblems(locale: string, czech: unknown, own: unknown): string[] {
  const problems: string[] = [];
  const czechTexts = flatten(czech);
  const ownTexts = flatten(own);

  for (const key of czechTexts.keys()) if (!ownTexts.has(key)) problems.push(`${locale}: missing key ${key}`);
  for (const key of ownTexts.keys()) if (!czechTexts.has(key)) problems.push(`${locale}: extra key ${key}`);

  const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  for (const [key, text] of ownTexts) {
    if (!czechTexts.has(key)) continue;
    if (typeof text !== "string" || text.trim() === "") {
      problems.push(`${locale}: ${key} is empty or not a text`);
      continue;
    }

    let elements: MessageFormatElement[];
    try {
      elements = parse(text);
    } catch (error) {
      problems.push(`${locale}: ${key} is not valid ICU (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }

    const ownPlaceholders = [...argumentNames(elements)].sort();
    const czechText = czechTexts.get(key);
    // A Czech text that cannot be read is reported by the Czech file's own check.
    let czechPlaceholders: string[] = ownPlaceholders;
    if (typeof czechText === "string") {
      try {
        czechPlaceholders = [...argumentNames(parse(czechText))].sort();
      } catch {
        czechPlaceholders = ownPlaceholders;
      }
    }
    if (ownPlaceholders.join() !== czechPlaceholders.join()) {
      problems.push(`${locale}: ${key} has the placeholders ${placeholderList(ownPlaceholders)}, Czech has ${placeholderList(czechPlaceholders)}`);
    }

    for (const plural of pluralsOf(elements)) {
      const needed = plural.type === "ordinal" ? new Intl.PluralRules(locale, { type: "ordinal" }).resolvedOptions().pluralCategories : categories;
      const lacking = [...new Set([...needed, "other"])].filter((category) => !plural.options.includes(category));
      for (const category of lacking) problems.push(`${locale}: ${key} has no plural category ${category}`);
    }
  }

  return problems;
}
