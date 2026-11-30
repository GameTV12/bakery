/**
 * The longest Cutoff: 14 days. A run with this Cutoff is past it on every bookable day, so with Counter
 * Stock 0 nobody can reserve from it any more. That is how the owner winds a run down before removing it
 * (13 days would leave the last bookable day open until its oven time).
 */
export const CUTOFF_HOURS_MAX = 336;
/** The largest Counter Stock of a run. */
export const COUNTER_STOCK_MAX = 9999;
/** How far ahead (in days from today) the owner may set one day's own Counter Stock. */
export const OVERRIDE_DAYS_AHEAD = 365;
