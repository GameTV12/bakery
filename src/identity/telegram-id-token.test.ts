import { createLocalJWKSet, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { NAME_MAX } from "@/reservations/fields";
import { signTestIdToken, TEST_JWKS, TEST_KID } from "./fake-keys";
import { TELEGRAM_ISSUER, verifyTelegramIdToken } from "./telegram-id-token";

const CLIENT_ID = "8123456789";
const AT = new Date("2026-12-01T10:00:00Z");
const NOW_SECONDS = AT.getTime() / 1000;
const keys = createLocalJWKSet(TEST_JWKS);

/** What Telegram puts in an ID token (`id` is the account, `sub` is something else). */
const CLAIMS = {
  iss: TELEGRAM_ISSUER,
  aud: CLIENT_ID,
  sub: "opaque-subject-1",
  id: 777000111,
  name: "Tereza Testová",
  phone_number: "420700000901",
  phone_number_verified: true,
  iat: NOW_SECONDS - 10,
  exp: NOW_SECONDS + 300,
};

const verify = (token: string, at = AT) => verifyTelegramIdToken(token, { keys, clientId: CLIENT_ID, at });
const signed = (claims: Record<string, unknown>) => signTestIdToken(claims);
const without = (name: string) => Object.fromEntries(Object.entries(CLAIMS).filter(([key]) => key !== name));
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("verifyTelegramIdToken", () => {
  it("gives the account, the name and the verified phone of a good token", async () => {
    expect(await verify(await signed(CLAIMS))).toEqual({ id: 777000111, name: "Tereza Testová", phone: "+420700000901" });
  });

  it("takes the account from `id`, never from `sub`", async () => {
    expect((await verify(await signed({ ...CLAIMS, sub: "999", id: 42 })))?.id).toBe(42);
  });

  describe("the id", () => {
    it("may be digits in a string", async () => {
      expect((await verify(await signed({ ...CLAIMS, id: "777000111" })))?.id).toBe(777000111);
    });

    it("may have more than 32 bits", async () => {
      expect((await verify(await signed({ ...CLAIMS, id: 5_000_000_000 })))?.id).toBe(5_000_000_000);
    });

    it.each([
      ["missing", undefined],
      ["zero", 0],
      ["negative", -5],
      ["a fraction", 1.5],
      ["not a safe integer", 2 ** 53],
      ["null", null],
      ["a boolean", true],
      ["an object", { id: 1 }],
      ["letters", "abc"],
      ["digits with a space", "12 3"],
      ["a decimal in text", "1.5"],
      ["a sign in text", "+42"],
      ["an empty text", ""],
      ["a text that is not a safe integer", "9007199254740993"],
    ])("is refused when it is %s", async (_label, id) => {
      expect(await verify(await signed({ ...CLAIMS, id }))).toBeNull();
    });
  });

  describe("the checks of the token", () => {
    it.each([
      ["a wrong issuer", { iss: "https://evil.example" }],
      ["no issuer", { iss: undefined }],
      ["a wrong audience", { aud: "1234" }],
      ["no audience", { aud: undefined }],
      ["an expired time", { exp: NOW_SECONDS - 1 }],
      ["the very second of expiry", { exp: NOW_SECONDS }],
      ["no expiry", { exp: undefined }],
      ["a start in the future", { nbf: NOW_SECONDS + 60 }],
    ])("refuses %s", async (_label, change) => {
      expect(await verify(await signed({ ...CLAIMS, ...change }))).toBeNull();
    });

    it("accepts the last second before expiry", async () => {
      expect(await verify(await signed({ ...CLAIMS, exp: NOW_SECONDS + 1 }))).not.toBeNull();
    });

    it("judges by the instant it is given, not the system clock", async () => {
      const token = await signed(CLAIMS);
      expect(await verify(token, new Date(AT.getTime() + 301_000))).toBeNull();
      expect(await verify(token, new Date(AT.getTime() - 5_000))).not.toBeNull();
    });

    it("refuses a token that another key signed under the same kid", async () => {
      const { privateKey } = await generateKeyPair("ES256");
      const token = await new SignJWT(CLAIMS).setProtectedHeader({ alg: "ES256", kid: TEST_KID }).sign(privateKey);
      expect(await verify(token)).toBeNull();
    });

    it("refuses a payload that was changed after signing", async () => {
      const [header, , signature] = (await signed(CLAIMS)).split(".");
      expect(await verify(`${header}.${base64url({ ...CLAIMS, id: 1 })}.${signature}`)).toBeNull();
    });

    it("refuses alg none", async () => {
      expect(await verify(`${base64url({ alg: "none", typ: "JWT" })}.${base64url(CLAIMS)}.`)).toBeNull();
    });

    it("refuses HS256", async () => {
      const token = await new SignJWT(CLAIMS)
        .setProtectedHeader({ alg: "HS256", kid: TEST_KID })
        .sign(new TextEncoder().encode("a-secret-that-is-long-enough-for-hs256"));
      expect(await verify(token)).toBeNull();
    });

    it.each(["", "not a token", "a.b.c", "a.b", "....", "{}"])("refuses %j without throwing", async (token) => {
      expect(await verify(token)).toBeNull();
    });

    it("refuses without throwing when the keys cannot be fetched", async () => {
      const broken = async () => {
        throw new Error("network down");
      };
      expect(await verifyTelegramIdToken(await signed(CLAIMS), { keys: broken, clientId: CLIENT_ID, at: AT })).toBeNull();
    });
  });

  describe("the phone", () => {
    it("is normalised to E.164, also when Telegram sends it with a plus", async () => {
      expect((await verify(await signed({ ...CLAIMS, phone_number: "+420 700 000 902" })))?.phone).toBe("+420700000902");
    });

    it.each([
      ["no phone claim", without("phone_number")],
      ["a phone that is not verified", { ...CLAIMS, phone_number_verified: false }],
      ["a phone that cannot be read", { ...CLAIMS, phone_number: "not a phone" }],
      ["a phone that is not text", { ...CLAIMS, phone_number: 420700000901 }],
      ["an empty phone", { ...CLAIMS, phone_number: "" }],
    ])("is null for %s, and the account is still known", async (_label, claims) => {
      expect(await verify(await signed(claims))).toEqual({ id: 777000111, name: "Tereza Testová", phone: null });
    });

    it("is kept when the claim that says it is verified is missing", async () => {
      expect((await verify(await signed(without("phone_number_verified"))))?.phone).toBe("+420700000901");
    });
  });

  describe("the name", () => {
    it.each([
      ["missing", without("name"), "Telegram"],
      ["blank", { ...CLAIMS, name: "   " }, "Telegram"],
      ["not text", { ...CLAIMS, name: 5 }, "Telegram"],
      ["trimmed", { ...CLAIMS, name: "  Jana Nováková " }, "Jana Nováková"],
    ])("is %s", async (_label, claims, expected) => {
      expect((await verify(await signed(claims)))?.name).toBe(expected);
    });

    it("is cut to the length of a Reservation's name", async () => {
      const name = (await verify(await signed({ ...CLAIMS, name: "x".repeat(NAME_MAX + 50) })))?.name;
      expect(name).toHaveLength(NAME_MAX);
    });
  });
});
