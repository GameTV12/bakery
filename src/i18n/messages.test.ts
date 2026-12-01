import { describe, expect, it } from "vitest";
import { localeProblems } from "../../tests/support/messages";
import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uk from "../../messages/uk.json";
import vi from "../../messages/vi.json";
import { LOCALES } from "./locale";

const FILES = { cs, en, vi, uk, ru };

describe("localeProblems", () => {
  const czech = {
    Menu: { add: "Přidat do košíku", earliest: "Nejdříve: {when}" },
    Packing: { count: "{count, plural, one {# rezervace} few {# rezervace} many {# rezervace} other {# rezervací}}" },
  };

  it("finds nothing in a file that is complete", () => {
    const english = {
      Menu: { add: "Add to cart", earliest: "Earliest: {when}" },
      Packing: { count: "{count, plural, one {# reservation} other {# reservations}}" },
    };
    expect(localeProblems("en", czech, english)).toEqual([]);
  });

  it("finds a key that is missing", () => {
    const own = { Menu: { add: "Add to cart" }, Packing: czech.Packing };
    expect(localeProblems("vi", czech, own)).toEqual(["vi: missing key Menu.earliest"]);
  });

  it("finds a key that Czech does not have", () => {
    const own = { ...czech, Menu: { ...czech.Menu, extra: "More" } };
    expect(localeProblems("cs", czech, own)).toEqual(["cs: extra key Menu.extra"]);
  });

  it.each([
    ["an empty text", ""],
    ["a blank text", "   "],
    ["a number", 5],
    ["a null", null],
  ])("finds %s", (_name, value) => {
    const own = { ...czech, Menu: { ...czech.Menu, add: value } };
    expect(localeProblems("cs", czech, own)).toEqual(["cs: Menu.add is empty or not a text"]);
  });

  it("finds placeholders that differ from Czech, also inside plural and select branches", () => {
    const own = {
      Menu: { add: "Add", earliest: "Earliest: {time}" },
      Packing: { count: "{total, plural, one {# reservation} other {# reservations}}" },
    };
    expect(localeProblems("en", czech, own)).toEqual([
      "en: Menu.earliest has the placeholders {time}, Czech has {when}",
      "en: Packing.count has the placeholders {total}, Czech has {count}",
    ]);

    const withSelect = { Menu: { add: "{kind, select, a {x {name}} other {y}}" } };
    expect(localeProblems("en", { Menu: { add: "{kind, select, a {x} other {y {name}}}" } }, withSelect)).toEqual([]);
    expect(localeProblems("en", { Menu: { add: "{kind, select, a {x} other {y}}" } }, withSelect)).toEqual([
      "en: Menu.add has the placeholders {kind}, {name}, Czech has {kind}",
    ]);
  });

  it("finds a message that is not valid ICU", () => {
    const own = { ...czech, Menu: { ...czech.Menu, earliest: "Earliest: {when" } };
    const problems = localeProblems("en", czech, own);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^en: Menu\.earliest is not valid ICU/);
  });

  it("finds a plural that lacks a category of the language", () => {
    const own = {
      ...czech,
      Packing: { count: "{count, plural, one {# резервация} few {# резервации} other {# резерваций}}" },
    };
    expect(localeProblems("ru", czech, own)).toEqual(["ru: Packing.count has no plural category many"]);
  });

  it("asks for no category that the language does not have", () => {
    const own = { ...czech, Packing: { count: "{count, plural, other {{count} đặt chỗ}}" } };
    expect(localeProblems("vi", czech, own)).toEqual([]);
  });
});

describe("the message files", () => {
  it.each(LOCALES)("messages/%s.json has every key of Czech, with the same placeholders, valid and nothing empty", (locale) => {
    expect(localeProblems(locale, cs, FILES[locale])).toEqual([]);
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
});
