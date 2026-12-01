/**
 * QR Platba (ticket 19): the payment order that the Customer scans in a banking app, as the SPAYD string, and the fields
 * that the page shows next to the code. Pure: nothing here reads the clock or the database.
 *
 * The account is a demo one and cannot receive money: its IBAN fails the mod-97 check, its number fails the Czech mod-11
 * check, and its bank code 0000 does not exist (`spayd.test.ts` asserts all three). A real bakery puts its own account here.
 * The variable symbol is the Reservation's id, which is unique for ever; the Pickup Code is reused once a Reservation closes.
 */

const DEMO_IBAN = "CZ0000000000000012345678";
/** The same account in the domestic form: number/bank code. */
const DEMO_ACCOUNT = "12345678/0000";
export const PAYMENT_CURRENCY = "CZK";
const DEMO_MESSAGE = "DEMO NEPLATIT";

export type PaymentOrder = {
  iban: string;
  /** The domestic form of the account. */
  account: string;
  /** In crowns with two decimals: "450.50". */
  amount: string;
  currency: typeof PAYMENT_CURRENCY;
  variableSymbol: string;
  message: string;
};

/** Haléře as crowns with two decimals, by integer arithmetic. */
function crowns(amountMinor: number): string {
  return `${Math.trunc(amountMinor / 100)}.${String(amountMinor % 100).padStart(2, "0")}`;
}

export function paymentOrder({ reservationId, amountMinor }: { reservationId: number; amountMinor: number }): PaymentOrder {
  return {
    iban: DEMO_IBAN,
    account: DEMO_ACCOUNT,
    amount: crowns(amountMinor),
    currency: PAYMENT_CURRENCY,
    variableSymbol: String(reservationId),
    message: DEMO_MESSAGE,
  };
}

/** The text of the QR code: "SPD*1.0*ACC:...*AM:...*CC:...*X-VS:...*MSG:...". */
export function spayd(order: PaymentOrder): string {
  return `SPD*1.0*ACC:${order.iban}*AM:${order.amount}*CC:${order.currency}*X-VS:${order.variableSymbol}*MSG:${order.message}`;
}
