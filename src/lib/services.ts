import { getDb, type Database } from "@/db/client";
import { createContainer } from "./container";
import { createFakeTurnstile, createRealTurnstile, type Turnstile } from "./turnstile";

/**
 * Every outside service the app uses. Postgres is real everywhere, tests included. Turnstile is
 * real by default and a fake in fakes mode. Later tickets add the model, Telegram, Stripe and
 * Deepgram here, each with its fake.
 */
export type Services = {
  db: Database;
  turnstile: Turnstile;
};

const services = createContainer<Services>({
  real: () => ({
    db: getDb(),
    turnstile: createRealTurnstile({
      secret: process.env.TURNSTILE_SECRET_KEY,
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    }),
  }),
  fake: () => ({ db: getDb(), turnstile: createFakeTurnstile() }),
});

export const getServices = services.get;
export const overrideServices = services.override;
export const resetServices = services.reset;
