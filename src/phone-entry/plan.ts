/**
 * What Staff are told about the Reservation they are typing in: when everything is ready, what time is chosen,
 * a note for every line at that time, which times of the day fit, and the options of the selects. Pure: the
 * caller loads the availability and passes it. It is built on `planCart` and the helpers of the cart, so the
 * website and phone entry cannot disagree about what can be booked. The sentences are written here, in Czech
 * with `createTranslator` (as the assistant's are), so no request scope is needed and tests can call it.
 */

import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { pickupFormatter } from "@/i18n/pickup";
import { lineWarning, type PickupOptions, pickupOptions } from "@/i18n/pickup-options";
import { type AvailabilityInput, earliestPickup, fittingTimes, type Pickup, planCart } from "@/lib/availability";
import type { Cart } from "@/lib/cart";
import { pragueDate } from "@/lib/clock";
import cs from "../../messages/cs.json";

export type DraftPlan = {
  /**
   * The pickup the plan is made for: the chosen one while it can be booked, otherwise the earliest time for
   * everything, otherwise (nothing fits in 14 days, or there are no lines) the first bookable time. Null only when the
   * bakery has no bookable time at all.
   */
  pickup: Pickup | null;
  /**
   * When everything is ready at the earliest ("dnes v 14:30"). Null without lines, and null with lines that can never be
   * had together in the next 14 days.
   */
  earliest: string | null;
  /** The Product whose own earliest time sets `earliest`, or null when all lines are equal or there is no such time. */
  setBy: number | null;
  /** For each line, at `pickup`: does it fit, and a sentence that says how many there are or why not. */
  lines: { productId: number; ok: boolean; note: string }[];
  /** The times of `pickup`'s day at which every line fits. */
  fitting: string[];
  /** What the day and time selects offer. */
  options: PickupOptions;
};

export function planDraft(input: AvailabilityInput, draft: Cart): DraftPlan {
  const t = createTranslator({ locale: DEFAULT_LOCALE, messages: cs, namespace: "PhoneEntry" });
  const tCart = createTranslator({ locale: DEFAULT_LOCALE, messages: cs, namespace: "Cart" });
  const format = pickupFormatter(
    createTranslator({ locale: DEFAULT_LOCALE, messages: cs, namespace: "Pickup" }),
    DEFAULT_LOCALE,
    pragueDate(input.now),
  );

  // Without a pickup that works for everything (nothing is chosen, or nothing fits in 14 days) the plan still has
  // a time to talk about: the first bookable one.
  let plan = planCart(input, draft.lines, draft.pickup);
  if (!plan.pickup) plan = planCart(input, draft.lines, earliestPickup(input, []));
  const { pickup } = plan;

  return {
    pickup,
    earliest: plan.earliest && draft.lines.length > 0 ? format.when(plan.earliest) : null,
    // Lines that can never be had together have no time that any one of them sets.
    setBy: plan.earliest ? plan.setBy : null,
    lines: plan.lines.map((line) => ({
      productId: line.productId,
      ok: line.ok,
      note:
        lineWarning(line, tCart, format.when) ??
        (line.run?.available == null ? t("noteAny") : t("noteLeft", { count: line.run.available })),
    })),
    fitting: pickup ? fittingTimes(input, draft.lines, pickup.date) : [],
    options: pickupOptions(input, format),
  };
}
