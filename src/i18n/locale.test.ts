import { describe, expect, it } from "vitest";
import { resolveLocale, toLocale } from "./locale";

describe("resolveLocale", () => {
  it("uses a valid cookie before anything else", () => {
    expect(resolveLocale({ cookie: "uk", acceptLanguage: "en-US,en;q=0.9" })).toBe("uk");
  });

  it("ignores an invalid cookie and falls back to Accept-Language", () => {
    expect(resolveLocale({ cookie: "de", acceptLanguage: "ru" })).toBe("ru");
    expect(resolveLocale({ cookie: "sk", acceptLanguage: "en" })).toBe("en");
    expect(resolveLocale({ cookie: "", acceptLanguage: "vi" })).toBe("vi");
  });

  it("picks the best supported language by q-value, ignoring the region", () => {
    expect(resolveLocale({ acceptLanguage: "en-US" })).toBe("en");
    expect(resolveLocale({ acceptLanguage: "de;q=0.9, vi;q=0.8, en;q=0.4" })).toBe("vi");
    expect(resolveLocale({ acceptLanguage: "en;q=0.5, ru;q=0.8" })).toBe("ru");
  });

  it("keeps the browser's order when q-values tie", () => {
    expect(resolveLocale({ acceptLanguage: "uk, en" })).toBe("uk");
    expect(resolveLocale({ acceptLanguage: "en;q=0.8, ru;q=0.8" })).toBe("en");
  });

  it("skips languages with q=0 and malformed entries", () => {
    expect(resolveLocale({ acceptLanguage: "en;q=0, ru;q=0.1" })).toBe("ru");
    expect(resolveLocale({ acceptLanguage: ";q=abc, *, , en" })).toBe("en");
  });

  it("falls back to Czech for unknown languages", () => {
    expect(resolveLocale({ acceptLanguage: "de-DE,de;q=0.9" })).toBe("cs");
    expect(resolveLocale({ acceptLanguage: "fr, de;q=0.5" })).toBe("cs");
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"])("does not take the word %s for a language (Accept-Language)", (word) => {
    expect(resolveLocale({ acceptLanguage: word })).toBe("cs");
    expect(resolveLocale({ acceptLanguage: `${word}, en` })).toBe("en");
    expect(resolveLocale({ acceptLanguage: `${word}-GB;q=0.9, ru;q=0.5` })).toBe("ru");
  });

  it("treats Slovak as Czech", () => {
    expect(resolveLocale({ acceptLanguage: "sk-SK,sk;q=0.9" })).toBe("cs");
    expect(resolveLocale({ acceptLanguage: "sk, en;q=0.5" })).toBe("cs");
  });

  it("returns Czech when there is no signal at all", () => {
    expect(resolveLocale({})).toBe("cs");
    expect(resolveLocale({ cookie: null, acceptLanguage: null })).toBe("cs");
  });

  it("answers Czech for a Staff request, before the cookie and Accept-Language", () => {
    expect(resolveLocale({ staffArea: true, cookie: "en", acceptLanguage: "en-US" })).toBe("cs");
    expect(resolveLocale({ staffArea: true, acceptLanguage: "ru" })).toBe("cs");
  });

  it("changes nothing when staffArea is false or absent", () => {
    expect(resolveLocale({ staffArea: false, cookie: "en", acceptLanguage: "en-US" })).toBe("en");
    expect(resolveLocale({ staffArea: false, acceptLanguage: "ru" })).toBe("ru");
    expect(resolveLocale({ cookie: "uk" })).toBe("uk");
  });
});

describe("toLocale", () => {
  it("reads a language tag: the primary language, in any case, with Slovak as Czech", () => {
    expect(["cs-CZ", "EN-gb", "vi", "uk-UA", "ru", "sk", "SK-sk"].map(toLocale)).toEqual(["cs", "en", "vi", "uk", "ru", "cs", "cs"]);
  });

  it.each(["de", "", "constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "constructor-x"])("gives nothing for %j", (tag) => {
    expect(toLocale(tag)).toBeUndefined();
  });
});
