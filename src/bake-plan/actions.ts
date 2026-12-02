"use server";

import { now } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { parseDay, planPath } from "@/staff/paths";
import { STAFF_ROLES } from "@/staff/roles";
import { recordPlanVisit } from "./visits";

/**
 * Records that the signed-in Staff member has seen the Bake Plan of `day`, as it was read at `seenAt`
 * (an ISO instant, taken by the page before it read its data). The plan page calls this from the
 * browser after it has loaded: rendering a page must not write, because Next may render or prefetch
 * it without anyone looking.
 */
export async function markPlanSeen(day: string, seenAt: string): Promise<void> {
  if (!day || parseDay(day, "") !== day) return;
  // A server action can be posted from any path, so it checks the session itself.
  const staff = await requireStaff(planPath(day), STAFF_ROLES);

  // A visit cannot be in the future: a wrong instant from the browser falls back to now.
  const at = now();
  const given = new Date(seenAt);
  await recordPlanVisit(getServices().db, staff.id, day, given.getTime() <= at.getTime() ? given : at);
}
