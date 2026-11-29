"use client";

import { useState } from "react";
import { chooseTime } from "@/cart/actions";

type Option = { value: string; label: string };

/**
 * The date and time selects of a cart. The labels and the lists come from the server (it owns the
 * clock and the opening hours). Today shows only the times that are still ahead, which is why this
 * one is a client component: the time list follows the chosen day.
 */
export function PickupForm(props: {
  cartIndex: number;
  days: Option[];
  /** The times of a whole day. */
  times: Option[];
  /** Today's date, and its times that are still ahead. */
  today: string;
  todayTimes: Option[];
  date: string;
  time: string;
  labels: { day: string; time: string; submit: string };
}) {
  const [date, setDate] = useState(props.date);
  const [time, setTime] = useState(props.time);

  const times = date === props.today ? props.todayTimes : props.times;
  // Keep the chosen time when the new day has it, otherwise the first one.
  const shownTime = times.some((t) => t.value === time) ? time : (times[0]?.value ?? "");

  return (
    <form action={chooseTime} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="cart" value={props.cartIndex} />
      <label className="flex flex-col text-sm text-stone-700">
        {props.labels.day}
        <select
          name="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 rounded border border-stone-300 bg-white px-2 py-1.5"
        >
          {props.days.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col text-sm text-stone-700">
        {props.labels.time}
        <select
          name="time"
          value={shownTime}
          onChange={(e) => setTime(e.target.value)}
          className="mt-1 rounded border border-stone-300 bg-white px-2 py-1.5"
        >
          {times.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="rounded bg-amber-800 px-3 py-1.5 text-sm text-white hover:bg-amber-900">
        {props.labels.submit}
      </button>
    </form>
  );
}
