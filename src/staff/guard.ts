import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInPath } from "./paths";
import { getStaffMember, type StaffMember } from "./session";

/**
 * For Staff pages and server actions: the Staff member of this request, or a redirect to sign-in
 * that comes back to `returnTo`. The proxy has already checked, but a server action can be posted
 * from any path and the proxy must not be the only line of defence, so each page and each action
 * that does Staff work calls this itself. (Route handlers use `getStaffMember` and answer 401.)
 */
export async function requireStaff(returnTo: string): Promise<StaffMember> {
  const staff = await getStaffMember(await headers());
  if (!staff) redirect(signInPath(returnTo));
  return staff;
}
