import { describe, expect, it } from "vitest";
import { formInteger, formText, parseInteger } from "./form-data";

const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

describe("formText", () => {
  it("gives the text as it was sent", () => {
    expect(formText(form({ name: "  Jana " }), "name")).toBe("  Jana ");
  });

  it("is empty when the field is missing or a file", () => {
    expect(formText(form({}), "name")).toBe("");
    expect(formText(form({ name: new Blob(["x"]) }), "name")).toBe("");
  });
});

describe("formInteger", () => {
  it.each([
    ["42", 42],
    ["0", 0],
    ["007", 7],
    [" 12 ", 12],
    ["999999999", 999_999_999],
  ])("reads %j as %s", (value, expected) => {
    expect(formInteger(form({ n: value }), "n")).toBe(expected);
  });

  it.each(["", " ", "abc", "-1", "1.5", "1,5", "1e3", "1 2", "1234567890", "+1", "0x10"])("is null for %j", (value) => {
    expect(formInteger(form({ n: value }), "n")).toBeNull();
  });

  it("is null when the field is missing or a file", () => {
    expect(formInteger(form({}), "n")).toBeNull();
    expect(formInteger(form({ n: new Blob(["1"]) }), "n")).toBeNull();
  });
});

describe("parseInteger", () => {
  it.each([
    ["42", 42],
    ["0", 0],
    ["007", 7],
    [" 12 ", 12],
    ["999999999", 999_999_999],
  ])("reads %j as %s", (text, expected) => {
    expect(parseInteger(text)).toBe(expected);
  });

  it.each(["", " ", "abc", "-1", "1.5", "1,5", "1e3", "1 2", "1234567890", "+1", "0x10"])("is null for %j", (text) => {
    expect(parseInteger(text)).toBeNull();
  });
});
