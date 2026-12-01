import { describe, expect, it } from "vitest";
import { telegramAccountId } from "./telegram-account";

describe("telegramAccountId: a Telegram account is a positive safe integer, given as a number or as digits", () => {
  it.each([
    [100200300, 100200300],
    ["100200300", 100200300],
    [1, 1],
    [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
    ["9007199254740991", Number.MAX_SAFE_INTEGER],
  ])("%j is the account %j", (value, expected) => {
    expect(telegramAccountId(value)).toBe(expected);
  });

  it.each([
    0,
    -5,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    "0",
    "-5",
    "1.5",
    "1e3",
    "0x10",
    " 5",
    "",
    "abc",
    "9007199254740993",
    "12345678901234567",
    null,
    undefined,
    true,
    {},
  ])("%j is not an account", (value) => {
    expect(telegramAccountId(value)).toBeNull();
  });
});
