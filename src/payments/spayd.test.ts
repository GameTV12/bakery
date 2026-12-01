import { describe, expect, it } from "vitest";
import { qrDataUrl } from "@/lib/qr";
import { decodeQr } from "../../tests/support/qr";
import { paymentOrder, spayd } from "./spayd";

/** The IBAN check: move the first four characters to the end, letters become 10..35, and the number mod 97 is 1. */
function ibanMod97(iban: string): number {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest;
}

/** The Czech check of a number of 10 digits at most (the base number or the prefix): the weighted sum mod 11 is 0. */
function mod11(number: string, weights: number[]): number {
  const padded = number.padStart(weights.length, "0");
  return [...padded].reduce((sum, digit, i) => sum + Number(digit) * weights[i], 0) % 11;
}
const BASE_WEIGHTS = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
const PREFIX_WEIGHTS = [10, 5, 8, 4, 2, 1];

/** The parts of a Czech IBAN: bank code (4), prefix (6) and base number (10). */
function parts(iban: string) {
  return { bankCode: iban.slice(4, 8), prefix: iban.slice(8, 14), base: iban.slice(14, 24) };
}

describe("the SPAYD string", () => {
  it("is exactly the expected string for a known Reservation", () => {
    const order = paymentOrder({ reservationId: 4821, amountMinor: 45_050 });
    expect(spayd(order)).toBe("SPD*1.0*ACC:CZ0000000000000012345678*AM:450.50*CC:CZK*X-VS:4821*MSG:DEMO NEPLATIT");
  });

  it("is what the QR code encodes", async () => {
    const text = spayd(paymentOrder({ reservationId: 4821, amountMinor: 45_050 }));
    expect(await decodeQr(await qrDataUrl(text))).toBe(text);
  });

  it("writes the amount with two decimals and without floating point", () => {
    const amount = (amountMinor: number) => paymentOrder({ reservationId: 1, amountMinor }).amount;
    expect(amount(45_000)).toBe("450.00");
    expect(amount(5)).toBe("0.05");
    expect(amount(1_499)).toBe("14.99");
    expect(amount(250_000)).toBe("2500.00");
    expect(amount(2_147_483_647)).toBe("21474836.47");
  });

  it("gives the fields that the screen shows, with the Reservation's id as the variable symbol", () => {
    expect(paymentOrder({ reservationId: 7, amountMinor: 1_050 })).toEqual({
      iban: "CZ0000000000000012345678",
      account: "12345678/0000",
      amount: "10.50",
      currency: "CZK",
      variableSymbol: "7",
      message: "DEMO NEPLATIT",
    });
  });
});

describe("the demo account", () => {
  const { iban } = paymentOrder({ reservationId: 1, amountMinor: 100 });
  const { bankCode, prefix, base } = parts(iban);

  it("checks that the checkers can tell a valid account from an invalid one", () => {
    const real = "CZ6508000000192000145399";
    expect(ibanMod97(real)).toBe(1);
    const { prefix: realPrefix, base: realBase } = parts(real);
    expect(mod11(realPrefix, PREFIX_WEIGHTS)).toBe(0);
    expect(mod11(realBase, BASE_WEIGHTS)).toBe(0);
  });

  it("fails the IBAN check", () => {
    expect(ibanMod97(iban)).toBe(3);
  });

  it("fails the Czech account check", () => {
    expect(mod11(prefix, PREFIX_WEIGHTS)).toBe(0); // the prefix is fine (empty): the base number is what fails
    expect(mod11(base, BASE_WEIGHTS)).toBe(7);
  });

  it("has a bank code that does not exist", () => {
    expect(bankCode).toBe("0000");
  });
});
