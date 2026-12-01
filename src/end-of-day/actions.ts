"use server";

import { clockTimeOf, isoWeekday, now, pragueDate } from "@/lib/clock";
import { formInteger, formText, parseInteger } from "@/lib/form-data";
import { getServices } from "@/lib/services";
import { setDayStock, setWeekdayStock } from "@/schedule/service";
import { type FormResult, formResult } from "@/staff/form-result";
import { requireStaff } from "@/staff/guard";
import { eveningPath, parseDay, suggestionsPath } from "@/staff/paths";
import { isSuggestionDay } from "./fields";
import { recordRunResult, type RunResultError } from "./service";

// Server actions are public POST endpoints: each one checks the session first and every field after.

/** What the evening form of one run sends: `product`, `date`, `ovenTime`, and `leftover` or `soldOutAt` (one of them filled in). */
export async function saveRunResult(
  _previous: FormResult<RunResultError | "notFound"> | null,
  form: FormData,
): Promise<FormResult<RunResultError | "notFound">> {
  const day = parseDay(formText(form, "date"), "");
  await requireStaff(day === "" ? eveningPath() : eveningPath(day));

  const productId = formInteger(form, "product");
  if (productId === null) return { ok: false, errors: ["notFound"] };
  const leftoverText = formText(form, "leftover").trim();
  const soldOutText = formText(form, "soldOutAt").trim();
  return formResult(
    await recordRunResult(getServices().db, {
      productId,
      date: formText(form, "date"),
      ovenTime: formText(form, "ovenTime"),
      // An empty box is "not filled in"; text that is not a whole number stays NaN and is refused by the service.
      leftover: leftoverText === "" ? null : (parseInteger(leftoverText) ?? Number.NaN),
      soldOutAt: soldOutText === "" ? null : clockTimeOf(soldOutText),
    }),
  );
}

type AcceptError = "counterStock" | "madeToOrder" | "day" | "scope";

/**
 * Takes a suggested Counter Stock: for every such weekday (the Standard Schedule) or only for that one day.
 * The day is tomorrow to a week from today, the days the suggestions are made for.
 */
export async function acceptSuggestion(
  _previous: FormResult<AcceptError | "notFound"> | null,
  form: FormData,
): Promise<FormResult<AcceptError | "notFound">> {
  const date = formText(form, "date");
  const day = parseDay(date, "");
  await requireStaff(day === "" ? suggestionsPath() : suggestionsPath(day));

  const productId = formInteger(form, "product");
  if (productId === null) return { ok: false, errors: ["notFound"] };

  const scope = formText(form, "scope");
  const errors: AcceptError[] = [];
  if (!isSuggestionDay(date, pragueDate(now()))) errors.push("day");
  if (scope !== "weekday" && scope !== "day") errors.push("scope");
  if (errors.length > 0) return { ok: false, errors };

  const { db } = getServices();
  const ovenTime = formText(form, "ovenTime");
  const counterStock = formInteger(form, "counterStock");
  return formResult(
    scope === "weekday"
      ? await setWeekdayStock(db, { productId, weekday: isoWeekday(date), ovenTime, counterStock })
      : await setDayStock(db, { productId, date, ovenTime, counterStock }),
  );
}
