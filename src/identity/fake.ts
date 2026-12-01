/**
 * The identity for tests and Playwright (fakes mode): Google and Telegram with no network. The Customer is not sent to
 * the provider but straight to our own callback with a code that the fake `getToken` accepts, and the Customer is fixed.
 * Telegram's token is a real ID token, signed with the test key of `fake-keys.ts`, and goes through the very same
 * verification as in production. A test changes who signs in through `customers`.
 */

import { createLocalJWKSet } from "jose";
import type { Database } from "@/db/client";
import { authBaseUrl } from "@/lib/auth-url";
import { now } from "@/lib/clock";
import { signTestIdToken, TEST_JWKS } from "./fake-keys";
import type { Identity } from "./identity";
import { TELEGRAM_PROVIDER_ID } from "./telegram-account";
import { TELEGRAM_ISSUER } from "./telegram-id-token";
import { telegramConfig } from "./telegram-provider";

export const FAKE_TELEGRAM_CLIENT_ID = "8000000001";
const FAKE_GOOGLE_CLIENT_ID = "fake-google-client-id";

export type FakeCustomers = {
  telegram: {
    id: number;
    name: string;
    /** E.164. Null: the Customer did not agree to share it, so the token has no phone claim. */
    phone: string | null;
    /** Claims that replace the ones of a good token, to make a bad one (`{ aud: "other" }`). */
    claims: Record<string, unknown>;
  };
  google: { id: string; name: string; email: string };
};

export type FakeIdentity = Identity & { customers: FakeCustomers };

export function createFakeIdentity(db: Database, baseUrl: string = authBaseUrl()): FakeIdentity {
  const customers: FakeCustomers = {
    telegram: { id: 100200300, name: "Tereza Testová", phone: "+420700000901", claims: {} },
    google: { id: "fake-google-1", name: "Gustav Testovací", email: "gustav.testovaci@customers.test" },
  };
  /** Our own callback, with a code that stands for "the Customer agreed". Better Auth adds the state. */
  const callback = (provider: string) => ({
    authorizationUrl: `${baseUrl}/api/auth/callback/${provider}`,
    authorizationUrlParams: { code: "fake" },
  });

  const google = {
    providerId: "google",
    name: "Google",
    clientId: FAKE_GOOGLE_CLIENT_ID,
    scopes: ["openid", "email", "profile"],
    ...callback("google"),
    accountSubject: () => customers.google.id,
    getToken: async () => ({ tokenType: "Bearer", accessToken: "fake-google-access-token" }),
    getUserInfo: async () => ({
      id: customers.google.id,
      name: customers.google.name,
      email: customers.google.email,
      emailVerified: true,
    }),
  };

  const telegram = telegramConfig({
    db,
    clientId: FAKE_TELEGRAM_CLIENT_ID,
    keys: createLocalJWKSet(TEST_JWKS),
    ...callback(TELEGRAM_PROVIDER_ID),
    async getToken() {
      const { id, name, phone, claims } = customers.telegram;
      const seconds = Math.floor(now().getTime() / 1000);
      const idToken = await signTestIdToken({
        iss: TELEGRAM_ISSUER,
        aud: FAKE_TELEGRAM_CLIENT_ID,
        sub: `fake-subject-${id}`,
        id,
        name,
        ...(phone ? { phone_number: phone.replace("+", ""), phone_number_verified: true } : {}),
        iat: seconds,
        exp: seconds + 300,
        ...claims,
      });
      return { tokenType: "Bearer", accessToken: "fake-telegram-access-token", idToken };
    },
  });

  return { providers: ["google", "telegram"], socialProviders: {}, oauth: [google, telegram], customers };
}
