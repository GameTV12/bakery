/**
 * The identity for tests and Playwright (fakes mode): Google with no network. The Customer is not sent to the provider
 * but straight to our own callback with a code that the fake `getToken` accepts, and the Customer is fixed. A test
 * changes who signs in through `customers`.
 */

import { authBaseUrl } from "@/lib/auth-url";
import type { Identity } from "./identity";

const FAKE_GOOGLE_CLIENT_ID = "fake-google-client-id";

export type FakeCustomers = {
  google: { id: string; name: string; email: string };
};

export type FakeIdentity = Identity & { customers: FakeCustomers };

export function createFakeIdentity(baseUrl: string = authBaseUrl()): FakeIdentity {
  const customers: FakeCustomers = {
    google: { id: "fake-google-1", name: "Gustav Testovací", email: "gustav.testovaci@customers.test" },
  };

  const google = {
    providerId: "google",
    name: "Google",
    clientId: FAKE_GOOGLE_CLIENT_ID,
    scopes: ["openid", "email", "profile"],
    // Our own callback, with a code that stands for "the Customer agreed". Better Auth adds the state.
    authorizationUrl: `${baseUrl}/api/auth/callback/google`,
    authorizationUrlParams: { code: "fake" },
    accountSubject: () => customers.google.id,
    getToken: async () => ({ tokenType: "Bearer", accessToken: "fake-google-access-token" }),
    getUserInfo: async () => ({
      id: customers.google.id,
      name: customers.google.name,
      email: customers.google.email,
      emailVerified: true,
    }),
  };

  return { providers: ["google"], socialProviders: {}, oauth: [google], customers };
}
