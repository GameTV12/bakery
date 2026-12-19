"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import type { CreateAnswer } from "@/app/api/staff/reservations/route";
import { BOOKABLE_DAYS, type Pickup } from "@/lib/availability";
import { formInteger } from "@/lib/form-data";
import type { DraftPlan } from "@/phone-entry/plan";
import { AssistantChat } from "./assistant-chat";
import type { CardActions } from "./assistant-card";
import { type Contact, PhoneContactForm, type Refusal, refusalOf } from "./phone-contact-form";
import { phoneDraft, usePhoneDraft } from "./phone-draft";
import { type LineNote, PhoneLines } from "./phone-lines";
import { PhoneMenuPicker, type PhoneMenu } from "./phone-menu-picker";
import { useDraftPlan } from "./phone-plan";
import { PickupSelects } from "./pickup-selects";

const CREATE_URL = "/api/staff/reservations";
/** The create request gives up after this long: "Vytvářím…" must not hang, and a silent server is "unsure". */
const CREATE_TIMEOUT_MS = 20_000;

type Props = { menu: PhoneMenu; initialPlan: DraftPlan };

/**
 * Staff phone entry. It holds only the number of the call: "Začít znovu" clears the draft and starts the next call, and
 * a new call is a new `PhoneCall`, so the chat, the fields, the messages and the time that was asked for all start empty
 * at once. (The page gives this component a key of the Reservation that was just created, which does the same for the
 * chat and the fields; it is `phoneDraft.clear()` that empties the draft, which lives in the tab's storage.)
 */
export function PhoneEntry(props: Props) {
  const [call, setCall] = useState(0);
  return <PhoneCall key={call} {...props} onNextCall={() => setCall((n) => n + 1)} />;
}

/**
 * One call: the assistant and the menu picker put Products into the Reservation being typed in (the draft of this browser
 * tab, `phone-draft.ts`), the server says after every change what the availability is (`useDraftPlan`), and the caller's
 * details create the Reservation (`/api/staff/reservations`). What Staff see on the screen is what is created: the request
 * carries the lines and the pickup shown.
 */
function PhoneCall({ menu, initialPlan, onNextCall }: Props & { onNextCall: () => void }) {
  const t = useTranslations("PhoneEntry");
  const router = useRouter();
  const titleId = useId();
  const stored = usePhoneDraft();

  const products = useMemo(() => new Map(menu.flatMap((category) => category.products).map((product) => [product.id, product])), [menu]);
  // The one place that drops the lines of Products this page does not know (the owner added them after it was loaded):
  // the lines on the screen, the plan, the chat and the creation all use this draft.
  const draft = useMemo(() => ({ ...stored, lines: stored.lines.filter((line) => products.has(line.productId)) }), [stored, products]);
  const draftKey = JSON.stringify(draft);

  const { plan, current, loading, failed, refresh } = useDraftPlan(draft, initialPlan);

  // The pickup on the screen: the plan's when it is for these lines (it replaces a chosen time that cannot be booked any
  // more), otherwise the chosen one.
  const pickup: Pickup | null = (current ? plan.pickup : null) ?? draft.pickup ?? plan.pickup;
  const replaced =
    current && draft.pickup !== null && plan.pickup !== null && (plan.pickup.date !== draft.pickup.date || plan.pickup.time !== draft.pickup.time);
  const notes = new Map<number, LineNote>(plan.lines.map((line) => [line.productId, { ok: line.ok, note: line.note }]));
  const setBy = plan.setBy === null ? undefined : products.get(plan.setBy)?.name;
  // Lines that have no time at all in the next 14 days (the plan has no "earliest" for them).
  const never = current && draft.lines.length > 0 && plan.earliest === null;

  const [pending, setPending] = useState(false);
  // The last refusal, with the draft it was about: it is shown until the draft or a contact field changes.
  const [refused, setRefused] = useState<{ refusal: Refusal; draft: string } | null>(null);
  const refusal = refused?.draft === draftKey ? refused.refusal : null;

  const actions: CardActions = {
    add(form) {
      const productId = formInteger(form, "product");
      if (productId === null) return;
      phoneDraft.add(productId, formInteger(form, "quantity") ?? 1);
      // A Product that is not on this page yet: read the menu again, so its line is not left half-shown.
      if (!products.has(productId)) router.refresh();
    },
    set(form) {
      const productId = formInteger(form, "product");
      const quantity = formInteger(form, "quantity");
      if (productId !== null && quantity !== null) phoneDraft.setQuantity(productId, quantity);
    },
    remove(form) {
      const productId = formInteger(form, "product");
      if (productId !== null) phoneDraft.remove(productId);
    },
  };

  async function create(contact: Contact) {
    setPending(true);
    setRefused(null);
    let failure: Refusal;
    let status = 0;
    try {
      const response = await fetch(CREATE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...contact, lines: draft.lines, pickup }),
        signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
      });
      status = response.status;
      const answer: CreateAnswer | null = await response.json().catch(() => null);
      if (answer && "url" in answer) {
        phoneDraft.clear();
        router.push(answer.url);
        return; // stay "pending" until the page changes
      }
      failure = refusalOf(status, answer);
    } catch {
      failure = { kind: "unsure" };
    }
    // Someone else took the pieces: the pickup that was refused stays on the screen, so the notes say what does not fit
    // and when it would, and the availability is looked at again.
    const shown = status === 409 && pickup ? { ...draft, pickup } : draft;
    if (status === 409 && pickup) phoneDraft.choosePickup(pickup);
    if (status === 409) refresh();
    setRefused({ refusal: failure, draft: JSON.stringify(shown) });
    setPending(false);
  }

  function startOver() {
    phoneDraft.clear();
    onNextCall();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      {/* While the Reservation is being created nothing that changes it can be touched: a line added now would go with the draft. */}
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-6">
        <AssistantChat endpoint="/api/staff/assistant" actions={actions} lines={draft.lines.map((line) => ({ cart: 0, ...line }))} draft={draft} />
        <PhoneMenuPicker menu={menu} onAdd={(productId, quantity) => phoneDraft.add(productId, quantity)} />
      </fieldset>

      <section aria-labelledby={titleId} className="min-w-0 rounded-xl border border-line bg-card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={titleId} className="text-xl font-semibold text-ink">
            {t("draftTitle")}
          </h2>
          {/* In the heading row, so that nothing below it moves while the answer is on its way. */}
          {loading && (
            <p role="status" className="text-sm text-ink">
              {t("checking")}
            </p>
          )}
        </div>

        <fieldset disabled={pending} className="mt-3 min-w-0" aria-busy={loading}>
          <PhoneLines
            draft={draft}
            products={products}
            notes={notes}
            stale={!current}
            onQuantity={phoneDraft.setQuantity}
            onRemove={phoneDraft.remove}
          />

          {failed && (
            <p role="status" className="mt-2 text-sm font-medium text-red-800">
              {t("planFailed")}
            </p>
          )}

          <div className={`mt-3 ${current ? "" : "opacity-60"}`}>
            {plan.earliest && draft.lines.length > 0 && <p className="font-semibold">{t("earliest", { when: plan.earliest })}</p>}
            {plan.earliest && setBy && <p className="text-sm text-ink">{t("setBy", { name: setBy })}</p>}
            {never && <p className="font-semibold text-red-800">{t("never", { days: BOOKABLE_DAYS })}</p>}
          </div>

          {pickup ? (
            <>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <PickupSelects
                  options={plan.options}
                  value={pickup}
                  onChange={phoneDraft.choosePickup}
                  labels={{ day: t("day"), time: t("time") }}
                  // The marks belong to the plan of the draft on the screen, so they wait for it.
                  timeLabel={(option) => (current && !plan.fitting.includes(option.value) ? t("doesNotFit", { time: option.label }) : option.label)}
                  large
                />
              </div>
              {replaced && <p className="mt-2 text-sm font-medium text-red-800">{t("replaced")}</p>}
            </>
          ) : (
            <p className="mt-3 font-medium text-red-800">{t("noPickup", { days: BOOKABLE_DAYS })}</p>
          )}
        </fieldset>

        <PhoneContactForm pending={pending} refusal={refusal} onEdit={() => setRefused(null)} onCreate={create} onStartOver={startOver} />
      </section>
    </div>
  );
}
