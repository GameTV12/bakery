import { createTelegram } from "../src/lib/telegram";
import { registerBot } from "../src/telegram/setup";

// Run through `npm run telegram:setup` after the site is deployed. TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and
// PRODUCTION_URL come from .env.local: the secret and the address must be the ones the deployed site has in Vercel.
// It tells Telegram where the webhook is, sets the bot's commands and makes its menu button open the site as the Mini App.
// It can run again at any time.
const missing = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET", "PRODUCTION_URL"].filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Not set in .env.local: ${missing.join(", ")}. Nothing was sent to Telegram.`);
  console.error("Run `bash scripts/setup.sh` to fill them in, and deploy to Vercel before this.");
  process.exit(1);
}

let webhook: string;
try {
  webhook = await registerBot(createTelegram({ token: process.env.TELEGRAM_BOT_TOKEN }), {
    publicUrl: process.env.PRODUCTION_URL,
    secret: process.env.TELEGRAM_WEBHOOK_SECRET,
  });
} catch (error) {
  // The message of a TelegramError never has the token, and registerBot's own checks say what is wrong.
  console.error(error instanceof Error ? error.message : "unknown error");
  process.exit(1);
}
console.log(`Webhook set: ${webhook}, commands and menu button set (it opens ${new URL("/", process.env.PRODUCTION_URL).href}).`);
