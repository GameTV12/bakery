"use server";

import { formInteger, formText } from "@/lib/form-data";
import { getServices } from "@/lib/services";
import { type FormResult, formResult } from "@/staff/form-result";
import { requireStaff } from "@/staff/guard";
import { dayStockPath, parseDay, schedulePath } from "@/staff/paths";
import { addRun, clearDayStock, type DayStockError, removeRun, type RunError, setDayStock, updateRun } from "./service";

// Server actions are public POST endpoints: each one checks the session first and every field after.

/** "6:00" is as good as "06:00" (a browser without a time input sends what was typed). */
const ovenTimeOf = (text: string) => (/^\d:\d{2}$/.test(text) ? `0${text}` : text);

/** The run form: with a `run` id it changes that run, otherwise it adds one to the Product `product`. */
export async function saveRun(_previous: FormResult<RunError | "notFound"> | null, form: FormData): Promise<FormResult<RunError | "notFound">> {
  const productId = formInteger(form, "product");
  await requireStaff(productId === null ? schedulePath() : schedulePath(productId));

  const run = {
    ovenTime: ovenTimeOf(formText(form, "ovenTime").trim()),
    // A box that is not a number stays NaN and is refused by the service.
    weekdays: form.getAll("weekday").map((day) => Number(day)),
    cutoffHours: formInteger(form, "cutoffHours"),
    counterStock: formInteger(form, "counterStock"),
  };
  const { db } = getServices();

  if (formText(form, "run") !== "") {
    const runId = formInteger(form, "run");
    return runId === null ? { ok: false, errors: ["notFound"] } : formResult(await updateRun(db, runId, run));
  }
  return productId === null ? { ok: false, errors: ["notFound"] } : formResult(await addRun(db, productId, run));
}

/** Removes a run. A run that still holds Reservations stays. */
export async function deleteRun(_previous: FormResult<"reserved" | "notFound"> | null, form: FormData): Promise<FormResult<"reserved" | "notFound">> {
  await requireStaff(schedulePath());
  const runId = formInteger(form, "run");
  return runId === null ? { ok: false, errors: ["notFound"] } : formResult(await removeRun(getServices().db, runId));
}

/** The day form's `product`, `date` and `ovenTime` say which run of which day; `requireStaff` gets the page of that day. */
async function requireStaffOfDay(form: FormData) {
  const day = parseDay(formText(form, "date"), "");
  await requireStaff(day === "" ? dayStockPath() : dayStockPath(day));
}

/** Sets the Counter Stock of one run on one day. */
export async function saveDayStock(_previous: FormResult<DayStockError | "notFound"> | null, form: FormData): Promise<FormResult<DayStockError | "notFound">> {
  await requireStaffOfDay(form);
  const productId = formInteger(form, "product");
  if (productId === null) return { ok: false, errors: ["notFound"] };
  const result = await setDayStock(getServices().db, {
    productId,
    date: formText(form, "date"),
    ovenTime: formText(form, "ovenTime"),
    counterStock: formInteger(form, "counterStock"),
  });
  return formResult(result);
}

/** Takes the Counter Stock of one run on one day back to the Standard Schedule. A run past its Cutoff stays as it is. */
export async function resetDayStock(_previous: FormResult<"final" | "notFound"> | null, form: FormData): Promise<FormResult<"final" | "notFound">> {
  await requireStaffOfDay(form);
  const productId = formInteger(form, "product");
  if (productId === null) return { ok: false, errors: ["notFound"] };
  const result = await clearDayStock(getServices().db, {
    productId,
    date: formText(form, "date"),
    ovenTime: formText(form, "ovenTime"),
  });
  return formResult(result);
}
