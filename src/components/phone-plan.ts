"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Cart } from "@/lib/cart";
import type { DraftPlan } from "@/phone-entry/plan";

const PLAN_URL = "/api/staff/phone-entry/plan";
/** A plan older than this is asked for again at the next press of a key or the pointer. */
const STALE_AFTER_MS = 60_000;

/** The key of one plan request: the draft it is for, and how many times it has been asked for again. */
const keyOf = (attempt: number, body: string) => `${attempt}:${body}`;

/**
 * What the server says about the draft on the screen (`planDraft`): the plan of the last answer, and whether it is the
 * one for this draft. After every change of the draft it asks again; an answer that arrives late is dropped, so it never
 * replaces the answer to a newer draft. A failed check is remembered for the draft it failed for only: the next answer
 * for it, or for any other draft, clears it.
 *
 * The page may stay open for hours (a tablet at the counter), so "tomorrow", today's times, the availability and the
 * prices on the screen get old. The plan and the menu behind the page (`router.refresh()`) are asked for again when the
 * page becomes visible, and at the first press of a pointer or a key after the last plan is more than a minute old. There
 * is no timer: nobody is at the screen between two calls, and the database may sleep. The age is a stopwatch
 * (`performance.now()`), so a change of the wall clock does not matter.
 */
export function useDraftPlan(
  draft: Cart,
  initialPlan: DraftPlan,
): {
  /** The last plan that arrived: the page's own at first. */
  plan: DraftPlan;
  /** The plan is the answer for this draft. */
  current: boolean;
  /** The answer for this draft is on its way. */
  loading: boolean;
  /** The check of this draft failed, and nothing has answered for it since. */
  failed: boolean;
  /** Asks again for this draft (after a Reservation was refused, the pieces may have changed). */
  refresh: () => void;
} {
  const router = useRouter();
  const body = JSON.stringify(draft);
  const [attempt, setAttempt] = useState(0);
  const key = keyOf(attempt, body);
  // The page's plan is the plan of the empty draft.
  const [answer, setAnswer] = useState({ key: keyOf(0, JSON.stringify({ lines: [], pickup: null })), plan: initialPlan });
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const answeredKey = useRef(answer.key);
  // Milliseconds on the stopwatch when the plan was last asked for or arrived.
  const askedAt = useRef(0);

  useEffect(() => {
    if (answeredKey.current === key) return;
    const controller = new AbortController();
    askedAt.current = performance.now();
    fetch(PLAN_URL, { method: "POST", headers: { "content-type": "application/json" }, body, signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<DraftPlan>) : Promise.reject(new Error(String(response.status)))))
      .then((plan) => {
        if (controller.signal.aborted) return;
        answeredKey.current = key;
        askedAt.current = performance.now();
        setAnswer({ key, plan });
        setFailedKey(null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedKey(key);
      });
    // A late answer must never replace a newer one: this request is cancelled when the draft changes again.
    return () => controller.abort();
  }, [key, body]);

  useEffect(() => {
    askedAt.current = performance.now();
    function askAgain() {
      askedAt.current = performance.now();
      setAttempt((n) => n + 1);
      router.refresh();
    }
    const onPress = () => {
      if (performance.now() - askedAt.current > STALE_AFTER_MS) askAgain();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") askAgain();
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onPress, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onPress, true);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  const current = answer.key === key;
  const failed = failedKey === key;
  return { plan: answer.plan, current, loading: !current && !failed, failed, refresh: () => setAttempt((n) => n + 1) };
}
