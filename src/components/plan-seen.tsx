"use client";

import { useEffect, useState } from "react";
import { markPlanSeen } from "@/bake-plan/actions";

/**
 * Tells the server, once the Bake Plan is on the screen, that this Staff member has seen it (for "new
 * since your last visit"). It renders nothing visible; the hidden marker appears when the visit is
 * recorded. Running twice, as React strict mode does, is harmless: the server never moves a visit back.
 */
export function PlanSeen({ day, seenAt }: { day: string; seenAt: string }) {
  const [recorded, setRecorded] = useState(false);

  useEffect(() => {
    let current = true;
    markPlanSeen(day, seenAt).then(
      () => current && setRecorded(true),
      () => {}, // a lost connection only means the next visit shows a few more changes
    );
    return () => {
      current = false;
    };
  }, [day, seenAt]);

  return recorded ? <span hidden data-testid="plan-seen" /> : null;
}
