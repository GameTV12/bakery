import { fakeAssistantAnswer } from "@/assistant/fake";
import { ASSISTANT_ANSWER } from "@/assistant/prompt";
import { fakeProductTexts, PRODUCT_TEXTS } from "@/catalog/texts";
import { getDb, type Database } from "@/db/client";
import { createContainer } from "./container";
import { createFakeModel, createGatewayModel, DEFAULT_MODEL_ID, type Model } from "./model";
import { createFakeTurnstile, createRealTurnstile, type Turnstile } from "./turnstile";

/**
 * Every outside service the app uses. Postgres is real everywhere, tests included. Turnstile and the
 * language model are real by default and fakes in fakes mode (the model goes through the Vercel AI
 * Gateway, `AI_MODEL` overrides its ID). Later tickets add Telegram, Stripe and Deepgram here, each
 * with its fake.
 */
export type Services = {
  db: Database;
  turnstile: Turnstile;
  model: Model;
};

const services = createContainer<Services>({
  real: () => ({
    db: getDb(),
    turnstile: createRealTurnstile({
      secret: process.env.TURNSTILE_SECRET_KEY,
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    }),
    model: createGatewayModel({ model: process.env.AI_MODEL || DEFAULT_MODEL_ID }),
  }),
  fake: () => ({
    db: getDb(),
    turnstile: createFakeTurnstile(),
    model: createFakeModel({ [PRODUCT_TEXTS]: fakeProductTexts, [ASSISTANT_ANSWER]: fakeAssistantAnswer }),
  }),
});

export const getServices = services.get;
export const overrideServices = services.override;
export const resetServices = services.reset;
