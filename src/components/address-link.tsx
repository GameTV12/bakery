"use client";

import { useSyncExternalStore } from "react";
import { PinIcon } from "./icons";
import { BAKERY_ADDRESS } from "@/lib/bakery";
import { GOOGLE_MAP_URL, mapLink } from "@/lib/map-link";

const subscribe = () => () => {};
// A string, so the snapshot is stable between renders. The server and the first render of the browser say Google.
const serverSnapshot = () => GOOGLE_MAP_URL;
const clientSnapshot = () => mapLink(navigator.userAgent, navigator.maxTouchPoints);

/**
 * The address of the bakery, as a link to the metro station next to it. The server renders the Google Maps link; in the
 * browser it becomes the maps app of the phone (`geo:` on Android, Apple Maps on iPhone and iPad). Only the Google link opens a new tab.
 */
export function AddressLink({ title, className }: { title: string; className?: string }) {
  const href = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const google = href === GOOGLE_MAP_URL;

  return (
    <a
      href={href}
      title={title}
      {...(google ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={
        className ??
        "inline-flex items-center gap-1 border-b border-dashed border-line text-[13px] text-muted transition-colors duration-150 hover:text-accent"
      }
    >
      <PinIcon className="size-3.5 shrink-0" />
      {BAKERY_ADDRESS}
    </a>
  );
}
