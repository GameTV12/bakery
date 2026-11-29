import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Database } from "@/db/client";
import * as schema from "@/db/schema";

/**
 * Better Auth on our Postgres. Sign-up is off: the demo owner comes from the seed.
 * Ticket 07 adds the route handler, the sign-in page, the secret and the base URL.
 */
export function createAuth(db: Database) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: {
      additionalFields: {
        // "owner" for the demo owner. Customers who sign in later have no role.
        role: { type: "string", required: false, input: false },
      },
    },
  });
}
