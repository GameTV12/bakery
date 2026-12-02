import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInPath } from "./paths";
import { homePath, OWNER, type StaffRole, STAFF_ROLES } from "./roles";
import { getStaffMember, type StaffMember } from "./session";

/**
 * For Staff pages and server actions: the Staff member of this request, or a redirect. Without a
 * Staff session (of any role) it is the sign-in page, which comes back to `returnTo`; a Staff
 * member whose role is not in `allowed` goes to their own home (the baker to the Bake Plan).
 * The default is the owner only: what the baker may use passes `STAFF_ROLES`. The proxy has already
 * checked, but a server action can be posted from any path and the proxy must not be the only line
 * of defence, so each page and each action that does Staff work calls this itself. (Route handlers
 * use `getStaffMember` and answer 401.)
 */
export async function requireStaff(returnTo: string, allowed: readonly StaffRole[] = OWNER): Promise<StaffMember> {
  const staff = await getStaffMember(await headers(), STAFF_ROLES);
  if (!staff) redirect(signInPath(returnTo));
  if (!allowed.includes(staff.role)) redirect(homePath(staff.role));
  return staff;
}
