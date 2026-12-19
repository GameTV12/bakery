import type { DeskReservation } from "./desk";

/**
 * The tint of a Reservation's card by its derived status (a No-show included), and the colour of
 * the status word. The class names are written out in full so that Tailwind finds them; the
 * colours are the `tint-*` tokens of `src/app/globals.css`.
 */
const TINT = {
  pending: { card: "bg-tint-pending", label: "text-ink" },
  confirmed: { card: "bg-tint-confirmed", label: "text-tint-confirmed-ink" },
  picked_up: { card: "bg-tint-picked-up", label: "text-ink" },
  cancelled: { card: "bg-tint-cancelled", label: "text-ink" },
  no_show: { card: "bg-tint-no-show", label: "text-ink" },
} as const satisfies Record<DeskReservation["status"], { card: string; label: string }>;

export function statusTint(status: DeskReservation["status"]): { card: string; label: string } {
  return TINT[status];
}
