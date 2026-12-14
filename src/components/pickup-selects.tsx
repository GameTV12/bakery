"use client";

import { useState } from "react";
import type { PickupOption, PickupOptions } from "@/i18n/pickup-options";
import type { Pickup } from "@/lib/availability";

/**
 * The day and time selects of a pickup, controlled by the parent. The options come from the server (it owns the clock and
 * the opening hours). Today shows only the times that are still ahead, which is why the time list follows the chosen day.
 * The selects remember the time the person asked for: a day that does not have it (today, when it has passed) shows its
 * first time, and the way back to a day that has it gives the asked time again. The selects are named "date" and "time"
 * for a form that posts them. Used by the website's cart and by Staff phone entry.
 */
export function PickupSelects(props: {
  options: PickupOptions;
  value: Pickup;
  onChange: (pickup: Pickup) => void;
  labels: { day: string; time: string };
  /** The text of a time option, when it is not the plain label (phone entry marks the times that do not fit). */
  timeLabel?: (option: PickupOption) => string;
  /** Bigger touch targets, for the Staff screens. */
  large?: boolean;
  /** The look of the website's Cart page instead of the Staff one: the classes of a label and of a select. */
  look?: { label: string; select: string };
}) {
  const { options, value } = props;
  const timesOf = (date: string) => (date === options.today ? options.todayTimes : options.times);
  const times = timesOf(value.date);
  // The value is shown as the select shows it: the first time when the chosen one is not in the list.
  const shownTime = times.some((t) => t.value === value.time) ? value.time : (times[0]?.value ?? "");
  const select = props.look?.select ?? `mt-1 rounded border border-stone-300 bg-white px-2 py-1.5 ${props.large ? "min-h-12 text-base" : ""}`;
  const label = props.look?.label ?? "flex flex-col text-sm text-stone-700";

  // `time` is the time that was asked for, `seen` the time of the value when it was last looked at. A value that changes
  // without this component having sent it (the page's plan replaced the chosen time) is a new wish.
  const [wish, setWish] = useState({ time: value.time, seen: value.time });
  if (value.time !== wish.seen) setWish({ time: value.time, seen: value.time });

  function changeDay(date: string) {
    const dayTimes = timesOf(date);
    const time = dayTimes.some((t) => t.value === wish.time) ? wish.time : (dayTimes[0]?.value ?? "");
    setWish({ time: wish.time, seen: time });
    props.onChange({ date, time });
  }

  function changeTime(time: string) {
    setWish({ time, seen: time });
    props.onChange({ date: value.date, time });
  }

  return (
    <>
      <label className={label}>
        {props.labels.day}
        <select name="date" value={value.date} onChange={(e) => changeDay(e.target.value)} className={select}>
          {options.days.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        {props.labels.time}
        <select name="time" value={shownTime} onChange={(e) => changeTime(e.target.value)} className={select}>
          {times.map((t) => (
            <option key={t.value} value={t.value}>
              {props.timeLabel ? props.timeLabel(t) : t.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
