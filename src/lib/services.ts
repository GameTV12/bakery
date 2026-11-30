import { fakeAssistantAnswer } from "@/assistant/fake";
import { ASSISTANT_ANSWER } from "@/assistant/prompt";
import { fakeProductTexts, PRODUCT_TEXTS } from "@/catalog/texts";
import { getDb, type Database } from "@/db/client";
import { createContainer } from "./container";
import { createFakeModel, createGatewayModel, DEFAULT_MODEL_ID, type Model } from "./model";
import { createTelegram, type Telegram } from "./telegram";
import { createFakeTelegram } from "./telegram-fake";
import { createFakeTurnstile, createRealTurnstile, type Turnstile } from "./turnstile";

/**
 * Every outside service the app uses. Postgres is real everywhere, tests included. Turnstile, the
 * language model and the Telegram Bot API are real by default and fakes in fakes mode (the model goes
 * through the Vercel AI Gateway, `AI_MODEL` overrides its ID; the bot needs `TELEGRAM_BOT_TOKEN`). Later
 * tickets add Stripe and Deepgram here, each with its fake.
 */
export type Services = {
  db: Database;
  turnstile: Turnstile;
  model: Model;
  telegram: Telegram;
};

const services = createContainer<Services>({
  real: () => ({
    db: getDb(),
    turnstile: createRealTurnstile({
      secret: process.env.TURNSTILE_SECRET_KEY,
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    }),
    model: createGatewayModel({ model: process.env.AI_MODEL || DEFAULT_MODEL_ID }),
    telegram: createTelegram({ token: process.env.TELEGRAM_BOT_TOKEN }),
  }),
  fake: () => ({
    db: getDb(),
    turnstile: createFakeTurnstile(),
    model: createFakeModel({ [PRODUCT_TEXTS]: fakeProductTexts, [ASSISTANT_ANSWER]: fakeAssistantAnswer }),
    telegram: createFakeTelegram(),
  }),
});

export const getServices = services.get;
export const overrideServices = services.override;
export const resetServices = services.reset;
