import { openInTelegram } from "./telegram-mini-app";

/**
 * Goes to the Stripe payment page. In the Telegram Mini App the page opens in the browser and the app stays where it is
 * (true: the caller shows the confirmation page); anywhere else this page is replaced (false).
 */
export function leaveForPayment(url: string): boolean {
  if (openInTelegram(url)) return true;
  window.location.assign(url);
  return false;
}
