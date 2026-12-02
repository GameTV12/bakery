import { deskPath, planPath, planPrintPath } from "./paths";

/** The roles that are Staff. A Customer who signs in later has no role. */
export const STAFF_ROLES = ["owner", "baker"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const isStaffRole = (role: string | null | undefined): role is StaffRole =>
  !!role && (STAFF_ROLES as readonly string[]).includes(role);

/** The default of every check: only the owner. A Staff page, action or route that the baker may use says so with `STAFF_ROLES`. */
export const OWNER: readonly StaffRole[] = ["owner"];

/** The only Staff pages a baker opens: the Bake Plan and its print view. */
const BAKER_PATHS = [planPath(), planPrintPath()];

/** Whether a role may open a Staff path (a pathname, no query): the owner every one, the baker the Bake Plan and its print view. */
export function mayOpen(role: StaffRole, pathname: string): boolean {
  if (role === "owner") return true;
  return BAKER_PATHS.includes(pathname.replace(/\/+$/, ""));
}

/** Where a role starts, and where it is sent from a place it may not open. */
export function homePath(role: StaffRole): string {
  return role === "baker" ? planPath() : deskPath();
}
