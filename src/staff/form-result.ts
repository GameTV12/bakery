import { refresh } from "next/cache";
import type { Invalid, Saved, SaveResult } from "@/lib/save-result";

/** The answer of a settings action: codes only, the form knows the texts. */
export type FormResult<E extends string> = { ok: true } | { ok: false; errors: E[] };

/**
 * Turns what a settings service answered into the answer of the action. Saved: the page is read
 * again (so the form shows what is stored) and the answer is ok. Invalid: its error codes. A thing
 * that is gone is the code "notFound".
 */
export function formResult<E extends string>(result: Saved | Invalid<E>): FormResult<E>;
export function formResult<E extends string>(result: SaveResult<E>): FormResult<E | "notFound">;
export function formResult<E extends string>(result: SaveResult<E>): FormResult<E | "notFound"> {
  switch (result.kind) {
    case "saved":
      refresh();
      return { ok: true };
    case "invalid":
      return { ok: false, errors: result.errors };
    case "not_found":
      return { ok: false, errors: ["notFound"] };
  }
}
