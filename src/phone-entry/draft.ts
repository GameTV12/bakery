/**
 * The Reservation that Staff are typing in during a call, as the server reads it: the lines and the chosen
 * pickup, a `Cart` of `src/lib/cart.ts`. The draft lives in the browser (`src/components/phone-draft.ts`, which
 * reads its own storage with `parseCart`) and comes back with every chat message and every availability check,
 * so it is checked like any other input. The create route does not use `parseDraft`: it has its own body, and the
 * Reservation service has the last word on the lines and the pickup.
 */

import { z } from "zod";
import { type Cart, MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";

/** The largest id of a Postgres `integer` column: a Product id above it cannot exist, and the query would fail. */
const PRODUCT_ID_MAX = 2_147_483_647;
/** A draft of more lines than any menu has is garbage. */
export const DRAFT_LINES_MAX = 100;

export const productIdSchema = z.number().int().min(1).max(PRODUCT_ID_MAX);

const draftSchema = z.object({
  lines: z
    .array(z.object({ productId: productIdSchema, quantity: z.number().int().min(MIN_QUANTITY).max(MAX_QUANTITY) }))
    .max(DRAFT_LINES_MAX)
    .refine((lines) => new Set(lines.map((line) => line.productId)).size === lines.length),
  pickup: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/) }).nullable(),
});

/**
 * The draft in a request, or null when it is not one: anything wrong makes the whole draft garbage. The chat route
 * then goes on with an empty draft, and the plan route answers 400. A pickup is a date and a time in shape only;
 * whether it can be booked is the availability rules' to say.
 */
export function parseDraft(raw: unknown): Cart | null {
  const parsed = draftSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
