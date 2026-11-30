"use server";

import { formInteger, formText } from "@/lib/form-data";
import { parseKc } from "@/lib/money";
import { getServices } from "@/lib/services";
import { type FormResult, formResult } from "@/staff/form-result";
import { requireStaff } from "@/staff/guard";
import { limitsPath } from "@/staff/paths";
import { type LimitsError, saveLimits } from "./service";

/** The limits form (the limits and the after-Cutoff share): the totals are Kč as typed, the rest whole numbers. Changes apply from the next Reservation. */
export async function changeLimits(_previous: FormResult<LimitsError> | null, form: FormData): Promise<FormResult<LimitsError>> {
  // A server action can be posted from any path, so it checks the session itself.
  await requireStaff(limitsPath());

  return formResult(
    await saveLimits(getServices().db, {
      newCustomerTotalMinor: parseKc(formText(form, "newCustomerTotal")),
      newCustomerPiecesPerProduct: formInteger(form, "newCustomerPieces"),
      regularTotalMinor: parseKc(formText(form, "regularTotal")),
      noShowLimit: formInteger(form, "noShowLimit"),
      noShowDays: formInteger(form, "noShowDays"),
      prepaidTotalMinor: parseKc(formText(form, "prepaidTotal")),
      afterCutoffSharePercent: formInteger(form, "afterCutoffShare"),
    }),
  );
}
