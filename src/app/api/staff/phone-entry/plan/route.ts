import { type NextRequest, NextResponse } from "next/server";
import { loadAvailabilityInput } from "@/db/availability";
import { now } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { parseDraft } from "@/phone-entry/draft";
import { type DraftPlan, planDraft } from "@/phone-entry/plan";
import { unauthorized } from "@/staff/http";
import { getStaffMember } from "@/staff/session";

/** Every JSON body of this route except the 401 of `unauthorized()` (the screen reads that one by its status). */
type PlanAnswer = DraftPlan | { error: "bad_request" };

// A Route Handler is a public endpoint: the draft is checked before it is used.

/**
 * The plan of the draft that Staff are typing in: the body is the draft (`{ lines, pickup }`). It answers after every
 * change on the screen, so what Staff see about the availability is always the server's: 401 without a Staff session,
 * 400 when the body is not a draft, otherwise 200 with the plan.
 */
export async function POST(request: NextRequest): Promise<NextResponse<PlanAnswer> | NextResponse<{ error: "unauthorized" }>> {
  if (!(await getStaffMember(request.headers))) return unauthorized();

  const draft = parseDraft(await request.json().catch(() => null));
  if (!draft) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  return NextResponse.json(planDraft(await loadAvailabilityInput(getServices().db, now()), draft));
}
