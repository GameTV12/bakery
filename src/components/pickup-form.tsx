"use client";

import { useState } from "react";
import { chooseTime } from "@/cart/actions";
import type { PickupOptions } from "@/i18n/pickup-options";
import { PickupSelects } from "./pickup-selects";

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
      <PickupSelects options={props.options} value={pickup} onChange={setPickup} labels={props.labels} />
      <button type="submit" className="rounded bg-amber-800 px-3 py-1.5 text-sm text-white hover:bg-amber-900">
        {props.labels.submit}
      </button>
    </form>
  );
}
