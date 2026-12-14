"use client";

import { useTranslations } from "next-intl";
import type { CreateAnswer } from "@/app/api/staff/reservations/route";
import { formText } from "@/lib/form-data";
import { NAME_MAX, NOTE_MAX } from "@/reservations/fields";
import { FIELD } from "./staff-look";

/** What Staff typed about the caller. */
export type Contact = { name: string; phone: string; note: string };

/** Why the Reservation was not created, as far as the screen tells the cases apart. */
export type Refusal =
  /** A network error, a timeout or a 5xx: nobody knows whether the Reservation was saved. */
  | { kind: "unsure" }
  /** The session has run out (the 401 of `unauthorized()` has a body that is not in `CreateAnswer`). */
  | { kind: "unauthorized" }
  /** The server answered, but not in a way that says more (another 4xx). */
  | { kind: "failed" }
  /** The route's own refusal: 409, 422 or 400. */
  | { kind: "answer"; answer: Extract<CreateAnswer, { error: string }> };

/** The refusal that a response that did not create the Reservation stands for. `answer` is its JSON body, when it had one. */
export function refusalOf(status: number, answer: CreateAnswer | null): Refusal {
  if (status === 401) return { kind: "unauthorized" };
  // A 5xx, or an answer that is none of ours, does not say whether the Reservation was saved.
  if (status >= 500 || status < 400) return { kind: "unsure" };
  return answer && "error" in answer ? { kind: "answer", answer } : { kind: "failed" };
}

/**
 * The caller's name, phone and note, and the buttons that create the Reservation or start the call over. The fields are
 * uncontrolled and the form stays on the screen whatever happens to the lines, so what Staff typed is still there after
 * an error or a change of the Reservation. It never holds anything but its own fields: Enter in a field creates the
 * Reservation, which is why the lines are outside it. While the Reservation is being created the fields only keep what
 * they hold (`readOnly`, so the focus stays) and both buttons are off. A change in a field tells the parent (`onEdit`), so
 * a sentence about the last try does not outlive what it says.
 */
export function PhoneContactForm(props: {
  pending: boolean;
  refusal: Refusal | null;
  onEdit: () => void;
  onCreate: (contact: Contact) => void;
  onStartOver: () => void;
}) {
  const t = useTranslations("PhoneEntry");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    props.onCreate({ name: formText(form, "name"), phone: formText(form, "phone"), note: formText(form, "note") });
  }

  /** The sentences for a refusal, one for each thing that is wrong. */
  function messagesFor(refusal: Refusal): string[] {
    switch (refusal.kind) {
      case "unsure":
        return [t("unsure")];
      case "unauthorized":
        return [t("unauthorized")];
      case "failed":
        return [t("failed")];
      case "answer":
        switch (refusal.answer.error) {
          case "unavailable":
            return [t("unavailable")];
          case "bad_request":
            return [t("failed")];
          case "invalid": {
            const { fields } = refusal.answer;
            const found = [
              fields.includes("name") && t("invalidName"),
              fields.includes("phone") && t("invalidPhone"),
              fields.includes("note") && t("invalidNote"),
              fields.includes("lines") && t("invalidLines"),
              fields.includes("pickup") && t("invalidPickup"),
            ].filter((message): message is string => message !== false);
            return found.length > 0 ? found : [t("failed")];
          }
        }
    }
  }

  const messages = props.refusal ? messagesFor(props.refusal) : [];

  return (
    // A form that is submitted before the page has loaded would be sent by the browser as a GET, and the caller's name and
    // phone would land in the address and in the server log. As a POST they are in the body, and the page just renders.
    <form method="post" onSubmit={submit} onChange={props.onEdit} className="mt-4 space-y-3 border-t border-line pt-4">
      <label className="flex flex-col text-sm text-ink">
        {t("name")}
        <input type="text" name="name" required maxLength={NAME_MAX} autoComplete="off" readOnly={props.pending} className={FIELD} />
      </label>
      <label className="flex flex-col text-sm text-ink">
        {t("phone")}
        <input type="tel" name="phone" required autoComplete="off" readOnly={props.pending} className={FIELD} />
      </label>
      <label className="flex flex-col text-sm text-ink">
        {t("note")}
        <textarea name="note" rows={2} maxLength={NOTE_MAX} autoComplete="off" readOnly={props.pending} className={FIELD} />
      </label>
      {messages.length > 0 && (
        <p role="alert" className="font-semibold text-red-800">
          {messages.map((message) => (
            <span key={message} className="block">
              {message}
            </span>
          ))}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={props.pending}
          className="min-h-12 rounded-xl bg-accent px-5 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
        >
          {props.pending ? t("submitting") : t("submit")}
        </button>
        <button
          type="button"
          onClick={props.onStartOver}
          disabled={props.pending}
          className="min-h-12 rounded-xl border border-line px-5 py-2 font-semibold text-ink transition-colors duration-150 hover:bg-soft disabled:opacity-60"
        >
          {t("startOver")}
        </button>
      </div>
    </form>
  );
}
