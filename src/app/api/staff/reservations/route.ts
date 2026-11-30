import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServices } from "@/lib/services";
import { DRAFT_LINES_MAX, productIdSchema } from "@/phone-entry/draft";
import { createReservation, type InvalidField } from "@/reservations/service";
import { unauthorized } from "@/staff/http";
import { phoneEntryPath } from "@/staff/paths";
import { getStaffMember } from "@/staff/session";

/**
 * Every JSON body of this route except the 401 of `unauthorized()` (the phone entry screen reads that one by its
 * status). The screen imports the type only.
 */
export type CreateAnswer =
  | { url: string }
  | { error: "unavailable" | "bad_request" }
  | { error: "invalid"; fields: InvalidField[] };

// Only the types are checked here, and the number of lines is capped. Whether a quantity or a pickup is a good one is
// the service's to say (422), so that every channel has the same rules; a Product id that Postgres could not hold would
// fail the query, so it is a 400.
const bodySchema = z.object({
  name: z.string(),
  phone: z.string(),
  note: z.string(),
  lines: z.array(z.object({ productId: productIdSchema, quantity: z.number() })).max(DRAFT_LINES_MAX),
  pickup: z.object({ date: z.string(), time: z.string() }).nullish(),
});

function answer(body: CreateAnswer, status = 200): NextResponse<CreateAnswer> {
  return NextResponse.json(body, { status });
}

// A Route Handler is a public endpoint: every field is checked before it is used.

/**
 * Staff create a Reservation from the phone entry screen. The body is JSON: `{ name, phone, note, lines, pickup }`.
 * The channel is "phone" (the one a Staff route passes), so the Reservation skips the limits and is confirmed.
 * 200 with the address of the screen to go to, 409 when the pieces are gone, 422 when a field is wrong (also no lines
 * or a missing pickup), 400 when the body has the wrong shape, 401 without a Staff session.
 */
export async function POST(request: NextRequest): Promise<NextResponse<CreateAnswer> | NextResponse<{ error: "unauthorized" }>> {
  if (!(await getStaffMember(request.headers))) return unauthorized();

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return answer({ error: "bad_request" }, 400);
  const { pickup, ...rest } = parsed.data;

  const result = await createReservation(getServices().db, {
    ...rest,
    channel: "phone",
    // No pickup is the service's "invalid" too: an empty date is not one.
    pickup: pickup ?? { date: "", time: "" },
  });

  switch (result.kind) {
    case "created":
      return answer({ url: phoneEntryPath(result.id) });
    case "unavailable":
      return answer({ error: "unavailable" }, 409);
    case "invalid":
      return answer({ error: "invalid", fields: result.fields }, 422);
    case "call_us":
      // Staff skip the limits, so the service never asks for a call.
      throw new Error("A Reservation entered by Staff cannot ask the Customer to call");
  }
}
