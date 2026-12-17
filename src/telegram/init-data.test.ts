import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetClock, setNow } from "@/lib/clock";
import { initDataOf, signInitData, TEST_BOT_TOKEN } from "../../tests/support/init-data";
import { currentAccount, readInitData } from "./init-data";

// A vector computed in Python from the token, not by this code.
const TOKEN = "123456789:TEST-bot-token-for-Bakery8-unit-tests";
const HASH = "336b01f5f111f59505c8082c685a668f8ec2e06c2f2865030a384f062015d0d0";
const RAW =
  "query_id=AAHdF6IQAAAAAN0XohDhrOrc&user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Lucie%22%2C%22last_name%22%3A%22Nov%C3%A1kov%C3%A1%22%2C%22username%22%3A%22lucie_n%22%2C%22language_code%22%3A%22cs%22%2C%22allows_write_to_pm%22%3Atrue%2C%22photo_url%22%3A%22https%3A%5C%2F%5C%2Ft.me%5C%2Fi%5C%2Fuserpic%5C%2F320%5C%2Fx.svg%22%7D&auth_date=1796115600&signature=abc_DEF-123&hash=" +
  HASH;
const AT = new Date("2026-12-01T10:00:00+01:00");
const HOUR = 3_600_000;

describe("readInitData", () => {
  it("accepts the vector and gives the Telegram account", () => {
    expect(readInitData(RAW, TOKEN, AT)).toEqual({ id: 279058397, firstName: "Lucie", lastName: "Nováková" });
  });

  it("the test signer makes the vector's hash", () => {
    const fields = Object.fromEntries(new URLSearchParams(RAW));
    delete fields.hash;
    expect(signInitData(fields, TOKEN)).toContain(`hash=${HASH}`);
    expect(TEST_BOT_TOKEN).toBe(TOKEN);
  });

  it.each([
    ["a changed byte in user", RAW.replace("Lucie", "Lucia")],
    ["a changed byte in signature", RAW.replace("abc_DEF-123", "abc_DEF-124")],
    ["a changed auth_date", RAW.replace("1796115600", "1796115601")],
    ["a wrong hash", RAW.replace(HASH, "0".repeat(64))],
    ["a shorter hash", RAW.replace(HASH, HASH.slice(0, 62))],
    ["a longer hash", RAW.replace(HASH, `${HASH}00`)],
    ["no hash", RAW.replace(`&hash=${HASH}`, "")],
    ["the hash twice", `${RAW}&hash=${HASH}`],
  ])("rejects %s", (_label, raw) => {
    expect(readInitData(raw, TOKEN, AT)).toBeNull();
  });

  it("rejects another token and no token", () => {
    expect(readInitData(RAW, "123456789:another-token", AT)).toBeNull();
    expect(readInitData(RAW, undefined, AT)).toBeNull();
    expect(readInitData(RAW, "", AT)).toBeNull();
  });

  it("accepts an auth date of exactly 24 hours ago and rejects one second more", () => {
    expect(readInitData(RAW, TOKEN, new Date(AT.getTime() + 24 * HOUR))).not.toBeNull();
    expect(readInitData(RAW, TOKEN, new Date(AT.getTime() + 24 * HOUR + 1000))).toBeNull();
  });

  it("accepts an auth date that is a little in the future (clocks differ), as long as it is a plain number", () => {
    expect(readInitData(RAW, TOKEN, new Date(AT.getTime() - 5000))).not.toBeNull();
  });

  const user = JSON.stringify({ id: 5, first_name: "Eva" });
  const auth = String(Math.floor(AT.getTime() / 1000));

  it.each([
    ["an auth_date that is not plain digits", { auth_date: "+1796115600", user }],
    ["an auth_date with a fraction", { auth_date: "1796115600.5", user }],
    ["an auth_date in words", { auth_date: "yesterday", user }],
    ["no auth_date", { user }],
    ["no user", { auth_date: auth }],
    ["a user that is not JSON", { auth_date: auth, user: "{nope" }],
    ["a user that is a number", { auth_date: auth, user: "5" }],
    ["a user without an id", { auth_date: auth, user: JSON.stringify({ first_name: "Eva" }) }],
    ["a user with id 0", { auth_date: auth, user: JSON.stringify({ id: 0 }) }],
    ["a user with a negative id", { auth_date: auth, user: JSON.stringify({ id: -4 }) }],
    ["a user with a fractional id", { auth_date: auth, user: JSON.stringify({ id: 1.5 }) }],
    ["a user with an id that is not safe", { auth_date: auth, user: '{"id":9007199254740993}' }],
    ["a user with a string id", { auth_date: auth, user: JSON.stringify({ id: "5" }) }],
  ])("rejects a signed message with %s", (_label, fields) => {
    expect(readInitData(signInitData(fields), TOKEN, AT)).toBeNull();
  });

  it("leaves out a name that is not a string", () => {
    const raw = signInitData({ auth_date: auth, user: JSON.stringify({ id: 5, first_name: 7, last_name: null }) });
    expect(readInitData(raw, TOKEN, AT)).toEqual({ id: 5 });
  });

  it("accepts the signer's own init data", () => {
    expect(readInitData(initDataOf({ id: 77, first_name: "Eva" }, AT), TOKEN, AT)).toEqual({ id: 77, firstName: "Eva" });
  });

  it.each(["", "   ", "hash=", "&&&", "%", "%E0%A4%A", "a=b=c", "hash=1&hash=2", "\u0000", "user={}"])("never throws on rubbish: %j", (raw) => {
    expect(readInitData(raw, TOKEN, AT)).toBeNull();
  });

  it("reads init data of exactly 4,096 characters and refuses one more, signed or not (real init data is about 1 KB)", () => {
    const padded = (length: number) => {
      const base = { auth_date: auth, user };
      const empty = signInitData({ ...base, pad: "" }).length;
      return signInitData({ ...base, pad: "a".repeat(length - empty) });
    };
    expect(padded(4096)).toHaveLength(4096);
    expect(readInitData(padded(4096), TOKEN, AT)).toEqual({ id: 5, firstName: "Eva" });
    expect(readInitData(padded(4097), TOKEN, AT)).toBeNull();
  });

  it("does not parse init data of any length: a huge one of distinct keys is refused at once", () => {
    const raw = Array.from({ length: 400_000 }, (_, i) => `k${i}=1`).join("&");
    const started = performance.now();
    expect(readInitData(raw, TOKEN, AT)).toBeNull();
    expect(performance.now() - started).toBeLessThan(50);
  });

  it("never throws on a value that is not a string", () => {
    expect(readInitData(undefined as unknown as string, TOKEN, AT)).toBeNull();
    expect(readInitData(null as unknown as string, TOKEN, AT)).toBeNull();
    expect(readInitData(5 as unknown as string, TOKEN, AT)).toBeNull();
  });
});

describe("currentAccount", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    setNow(AT);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetClock();
  });

  it("reads the init data with the bot token of the environment at the time of the app", () => {
    expect(currentAccount(RAW)).toEqual({ id: 279058397, firstName: "Lucie", lastName: "Nováková" });
    setNow(new Date(AT.getTime() + 24 * HOUR + 1000));
    expect(currentAccount(RAW)).toBeNull();
  });

  it("gives null when the environment has no token", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(currentAccount(RAW)).toBeNull();
  });
});
