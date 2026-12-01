/**
 * The signing key of the identity fakes and of the tests of ID tokens. It is a made-up key that belongs to nothing:
 * only `fake.ts` and tests import this file, and the real identity (`identity.ts`) never does. The private half is not
 * exported: the one way to use it is `signTestIdToken`.
 */

import { importJWK, type JSONWebKeySet, type JWTPayload, SignJWT } from "jose";

export const TEST_KID = "bakery8-test-key";

const PUBLIC_KEY = {
  kty: "EC",
  crv: "P-256",
  x: "OIes8XB4134hNRkXvBXqzsN0RX37aXwjZETz2P7robw",
  y: "QjoaE02zXxfOszPuP0uyNuqoISoktwNhlAOFzP5-7I4",
} as const;

const PRIVATE_KEY = { ...PUBLIC_KEY, d: "Q91lVPNw57EFQtqtq-Yp_JUrcJQiswit2GEfwJ0a1PM" } as const;

/** The public half, in the shape of Telegram's `jwks.json`. */
export const TEST_JWKS: JSONWebKeySet = { keys: [{ ...PUBLIC_KEY, kid: TEST_KID, alg: "ES256", use: "sig" }] };

/** An ID token signed with the test key (ES256, header `kid` of `TEST_JWKS`). The claims are exactly what is passed. */
export async function signTestIdToken(claims: JWTPayload): Promise<string> {
  const key = await importJWK(PRIVATE_KEY, "ES256");
  return new SignJWT(claims).setProtectedHeader({ alg: "ES256", kid: TEST_KID }).sign(key);
}
