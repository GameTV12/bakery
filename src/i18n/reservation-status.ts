import type { PaymentState, ReservationView } from "@/reservations/service";

/** The message key (in `Reservation`) of each status a Reservation can show, "no_show" included. */
export const STATUS_LABEL = {
  confirmed: "statusConfirmed",
  pending: "statusPending",
  cancelled: "statusCancelled",
  picked_up: "statusPickedUp",
  no_show: "statusNoShow",
} as const satisfies Record<ReservationView["status"], string>;

/** The message key (in `PickupView`) of each payment state. The text may use `{total}`. */
export const PAYMENT_LABEL = {
  unpaid: "paymentUnpaid",
  paid: "paymentPaid",
  refunded: "paymentRefunded",
} as const satisfies Record<PaymentState, string>;
