import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../../src/db/client";
import { account, user } from "../../src/db/schema";
import { getAuth } from "../../src/lib/auth";

/**
 * Sessions for tests. A test gets a real Better Auth session cookie: a user and a credential
 * account are inserted, then `signInEmail` is called the way the sign-in page does.
 *
 *   const cookie = await staffCookie();
 *   await POST(new NextRequest(url, { method: "POST", headers: { cookie } }));
 *
 * `customerCookie()` is a signed-in user with no role (a Customer who signed in with Google or
 * Telegram later): a session that is not Staff.
 */

const PASSWORD = "test-password-0123";

async function createUser(role: string | null): Promise<string> {
  const id = randomUUID();
  const email = `${role ?? "customer"}-${id}@bakery8.test`;
  await getDb().insert(user).values({ id, name: role ?? "Customer", email, emailVerified: true, role });
  await getDb()
    .insert(account)
    .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD) });
  return email;
}

/** The `cookie` request header of a signed-in user with this role (null: no role at all). */
export async function sessionCookie(role: string | null): Promise<string> {
  const email = await createUser(role);
  const response = await getAuth().api.signInEmail({ body: { email, password: PASSWORD }, asResponse: true });
  const cookies = response.headers.getSetCookie().map((setCookie) => setCookie.split(";")[0]);
  if (cookies.length === 0) throw new Error("Sign-in set no cookie");
  return cookies.join("; ");
}

/** A signed-in owner (Staff). */
export const staffCookie = () => sessionCookie("owner");

/** A signed-in baker (Staff who sees only the Bake Plan). */
export const bakerCookie = () => sessionCookie("baker");

/** A signed-in user without a role: not Staff. */
export const customerCookie = () => sessionCookie(null);
