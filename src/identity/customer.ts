/** The signed-in Customer of a request on the website (Google sign-in). */

import { getAuth } from "@/lib/auth";

export type SignedInCustomer = {
  userId: string;
  name: string;
};

/**
 * The Customer of a request, or null: nobody is signed in, the session has expired, or the user has a role. Staff who
 * look at the shop are Guests like everyone else, so a Reservation never carries a Staff member's identity.
 */
export async function getCustomer(headers: Headers): Promise<SignedInCustomer | null> {
  const session = await getAuth().api.getSession({ headers });
  const user = session?.user;
  if (!user || user.role) return null;
  return { userId: user.id, name: user.name };
}
