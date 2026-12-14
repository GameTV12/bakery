"use client";

import { type FormEvent, type ReactNode, startTransition, useActionState } from "react";
import type { FormResult } from "@/staff/form-result";

const BUTTON = "min-h-12 rounded-xl px-5 py-2 font-semibold disabled:opacity-60";
const LOOK = {
  primary: `${BUTTON} bg-accent text-white transition-colors duration-150 hover:bg-accent-hover`,
  danger: `${BUTTON} border border-red-800 text-red-900 transition-colors duration-150 hover:bg-red-50`,
  quiet: `${BUTTON} border border-line text-ink transition-colors duration-150 hover:bg-soft`,
};

/**
 * A form of the settings screens that runs a server action and shows its answer. The action answers
 * with error codes and this form knows the texts. The form has an `action` (it works without
 * JavaScript) and an `onSubmit` that sends the data itself: React empties a form whose `action` it
 * ran, and a refused form must keep what the owner typed.
 *
 * Saved values show up because the page is read again after a save (`refresh()` in the action) and
 * puts the fields in a `<fieldset key={...}>` made of the stored values: they start again from them.
 * After an error nothing is read again and the typed text stays.
 */
export function ActionForm<E extends string>({
  action,
  errors,
  labels,
  look = "primary",
  className,
  children,
}: {
  action: (previous: FormResult<E> | null, form: FormData) => Promise<FormResult<E>>;
  /** The text of every code the action can answer with. */
  errors: Record<E, string>;
  labels: { submit: string; submitting: string; saved?: string };
  look?: keyof typeof LOOK;
  className?: string;
  children: ReactNode;
}) {
  const [result, dispatch, pending] = useActionState(action, null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }

  return (
    <form action={dispatch} onSubmit={submit} className={className}>
      {children}
      <button type="submit" disabled={pending} className={`mt-3 ${LOOK[look]}`}>
        {pending ? labels.submitting : labels.submit}
      </button>
      {result && !result.ok && (
        <p role="alert" className="mt-3 basis-full font-semibold text-red-800">
          {result.errors.map((code) => (
            <span key={code} className="block">
              {errors[code]}
            </span>
          ))}
        </p>
      )}
      {result?.ok && labels.saved && (
        <p role="status" className="mt-3 basis-full font-semibold text-green-800">
          {labels.saved}
        </p>
      )}
    </form>
  );
}
