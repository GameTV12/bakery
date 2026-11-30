import type { NextRequest, NextResponse } from "next/server";
import { answerChat, type ChatAnswer } from "@/assistant/chat";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { parseDraft } from "@/phone-entry/draft";
import { unauthorized } from "@/staff/http";
import { getStaffMember } from "@/staff/session";

// The model client gives up after 30 seconds, and Staff must still get the reply.
export const maxDuration = 60;

/**
 * One message of the assistant on the Staff phone-entry screen: the shared chat handler with Staff's own bucket of
 * the rate limit (the demo Staff account is public, so this is no unlimited way to spend the AI credit, and the
 * Customers on the website must not use up Staff's messages), Czech whatever the browser says, and the draft in the body
 * (`draft`: the lines and the chosen pickup) as the only cart. The Customer's cart cookie plays no part. The session
 * is checked first, before anything is counted or asked.
 */
export async function POST(request: NextRequest): Promise<NextResponse<ChatAnswer> | NextResponse<{ error: "unauthorized" }>> {
  if (!(await getStaffMember(request.headers))) return unauthorized();
  return answerChat(request, {
    bucket: "staff-assistant",
    locale: DEFAULT_LOCALE,
    carts: (body) => {
      const draft = parseDraft(body.draft);
      return draft ? [draft] : [];
    },
  });
}
