"use client";

import { useState } from "react";
import { chooseTime } from "@/cart/actions";
import type { PickupOptions } from "@/i18n/pickup-options";
import { PickupSelects } from "./pickup-selects";

// Per DESIGN.md: a white select with a 1px line, a 12px radius and 46px of height.
const LOOK = {
  label: "flex flex-col text-[13px] text-muted",
  select: "mt-1 min-h-[46px] rounded-xl border border-line bg-card px-3 text-[15px] text-ink",
};

/**
 * The date and time form of a cart: the shared selects and the button that saves the choice in the cart. The labels and
 * the lists come from the server (it owns the clock and the opening hours).
 */
export function PickupForm(props: {
  cartIndex: number;
  options: PickupOptions;
  date: string;
  time: string;
  labels: { day: string; time: string; submit: string };
}) {
  const [pickup, setPickup] = useState({ date: props.date, time: props.time });

  return (
    <form action={chooseTime} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="cart" value={props.cartIndex} />
      <PickupSelects options={props.options} value={pickup} onChange={setPickup} labels={props.labels} look={LOOK} />
      <button
        type="submit"
        className="min-h-[46px] rounded-xl border border-accent px-4 text-[15px] font-medium text-accent transition-colors duration-150 hover:bg-soft"
      >
        {props.labels.submit}
      </button>
    </form>
  );
}
