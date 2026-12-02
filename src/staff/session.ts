import { getAuth } from "@/lib/auth";
import { isStaffRole, OWNER, type StaffRole } from "./roles";

export type StaffMember = { id: string; name: string; email: string; role: StaffRole };

/**
 * The signed-in Staff member of a request, or null: no session, an expired one, a session of a
 * user who is not Staff (a Customer has no role), or a Staff member whose role is not in `allowed`.
 * The default is the owner only, so a route that a baker may use must say so (`STAFF_ROLES`).
 * Every Staff page, route handler and server action asks this, and so does the proxy, because the
 * proxy must not be the only check.
 */
export async function getStaffMember(headers: Headers, allowed: readonly StaffRole[] = OWNER): Promise<StaffMember | null> {
  const session = await getAuth().api.getSession({ headers });
  const user = session?.user;
  if (!isStaffRole(user?.role) || !allowed.includes(user.role)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
