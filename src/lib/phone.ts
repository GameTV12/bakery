import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/** The country a number without a country code belongs to. */
const DEFAULT_COUNTRY = "CZ";

/**
 * A phone number as E.164 ("+420777123456"), or null when it cannot be one. A number without a
 * country code is Czech; "00" counts as "+". It checks the length only (`isPossible`), not whether
 * the number exists: the demo numbers are made up, and so are the ones testers type.
 */
export function normalizePhone(raw: string): string | null {
  const phone = parsePhoneNumberFromString(raw.trim(), DEFAULT_COUNTRY);
  return phone?.isPossible() ? phone.number : null;
}

/** An E.164 number for people to read: "+420700000118" -> "+420 700 000 118". Anything unreadable is returned as it is. */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}
