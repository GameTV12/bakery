import { fakeAssistantAnswer } from "@/assistant/fake";
import { ASSISTANT_ANSWER } from "@/assistant/prompt";
import { fakeProductTexts, PRODUCT_TEXTS } from "@/catalog/texts";
import { getDb, type Database } from "@/db/client";
import { recordModelCall } from "@/insights/usage";
import { createFakeIdentity } from "@/identity/fake";
import { createRealIdentity, type Identity } from "@/identity/identity";
import { type CardPayments, createRealCard } from "@/payments/stripe";
import { sharedFakeCard } from "@/payments/stripe-fake";
import { createContainer } from "./container";
import { createFakeModel, createGatewayModel, DEFAULT_MODEL_ID, type Model, type ModelCallLog } from "./model";
import { createTelegram, type Telegram } from "./telegram";
import { createDeepgram, type Speech } from "./speech";
import { createFakeSpeech } from "./speech-fake";
import { createFakeTelegram } from "./telegram-fake";
import { createFakeTurnstile, createRealTurnstile, type Turnstile } from "./turnstile";

/**
 * Every outside service the app uses. Postgres is real everywhere, tests included. Turnstile, the
 * language model, the Telegram Bot API, the Customers' sign-in (Google, Telegram), card payments and speech to text are real by default and fakes in
 * fakes mode (the model goes through the Vercel AI Gateway, `AI_MODEL` overrides its ID; the bot needs
 * `TELEGRAM_BOT_TOKEN`; a sign-in provider is offered when its keys are set; card payments need `STRIPE_SECRET_KEY` and
 * `STRIPE_WEBHOOK_SECRET`, and the fake card client pays a session at once; speech is Deepgram with `DEEPGRAM_API_KEY`,
 * and without the key it is not available).
 */
export type Services = {
  db: Database;
  turnstile: Turnstile;
  model: Model;
  telegram: Telegram;
  identity: Identity;
  card: CardPayments;
  speech: Speech;
};

/** Every call to the model is stored for the AI usage page. */
const logModelCall = (log: ModelCallLog) => recordModelCall(getDb(), log);

const services = createContainer<Services>({
  real: () => ({
    db: getDb(),
    turnstile: createRealTurnstile({
      secret: process.env.TURNSTILE_SECRET_KEY,
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    }),
    model: createGatewayModel({ model: process.env.AI_MODEL || DEFAULT_MODEL_ID, onCall: logModelCall }),
    telegram: createTelegram({ token: process.env.TELEGRAM_BOT_TOKEN }),
    identity: createRealIdentity(getDb()),
    card: createRealCard({ secretKey: process.env.STRIPE_SECRET_KEY, webhookSecret: process.env.STRIPE_WEBHOOK_SECRET }),
    speech: createDeepgram({ key: process.env.DEEPGRAM_API_KEY }),
  }),
  fake: () => ({
    db: getDb(),
    turnstile: createFakeTurnstile(),
    model: createFakeModel({ [PRODUCT_TEXTS]: fakeProductTexts, [ASSISTANT_ANSWER]: fakeAssistantAnswer }, { onCall: logModelCall }),
    telegram: createFakeTelegram(),
    identity: createFakeIdentity(getDb()),
    card: sharedFakeCard(),
    speech: createFakeSpeech(),
  }),
});

export const getServices = services.get;
export const overrideServices = services.override;
export const resetServices = services.reset;
