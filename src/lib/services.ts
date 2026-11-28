import { getDb, type Database } from "@/db/client";
import { createContainer } from "./container";

/**
 * Every outside service the app uses. For now that is only Postgres, which is
 * real everywhere, tests included. Later tickets add the model, Telegram,
 * Stripe, Turnstile and Deepgram here, each with its fake.
 */
export type Services = {
  db: Database;
};

const services = createContainer<Services>({
  real: () => ({ db: getDb() }),
  fake: () => ({ db: getDb() }),
});

export const getServices = services.get;
export const overrideServices = services.override;
export const resetServices = services.reset;
