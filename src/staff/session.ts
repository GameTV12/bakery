import { getAuth } from "@/lib/auth";

/** The roles that are Staff. Ticket 26 adds "baker". A Customer who signs in later has no role. */
const STAFF_ROLES: readonly string[] = ["owner"];

export const isStaffRole = (role: string | null | undefined): boolean => !!role && STAFF_ROLES.includes(role);

export type StaffMember = { id: string; name: string; email: string; role: string };

/**
 * The signed-in Staff member of a request, or null: no session, an expired one, or a session of a
 * user who is not Staff (a Customer has no role). Every Staff page, route handler and server
 * action asks this, and so does the proxy, because the proxy must not be the only check.
 */
export async function getStaffMember(headers: Headers): Promise<StaffMember | null> {
  const session = await getAuth().api.getSession({ headers });
  const user = session?.user;
  if (!user?.role || !isStaffRole(user.role)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
