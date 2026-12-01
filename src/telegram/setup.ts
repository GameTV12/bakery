/**
 * Connects the bot to the site: tells Telegram where the webhook is and which secret it must send, and sets the list of
 * commands (the menu next to the input field) in every language the bot speaks, and makes the menu button open the site as
 * the Mini App. Run it once after the first deploy, and
 * again when the address changes, with `npm run telegram:setup`.
 */

import { DEFAULT_LOCALE, toLocale } from "@/i18n/locale";
import { now, pragueDate } from "@/lib/clock";
import { publicUrl as siteUrl } from "@/lib/public-url";
import type { Telegram } from "@/lib/telegram";
import { botTexts } from "./texts";

/** The characters Telegram accepts in a secret token, 1 to 256 of them. */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

/**
 * The languages that get a list of commands of their own. Slovak is not one of the bot's languages, but a Slovak
 * Telegram gets the Czech texts, as everywhere else.
 */
const COMMAND_LANGUAGES = ["cs", "sk", "en", "vi", "uk", "ru"];

/** The menu button has one text for every language: the brand. */
const MENU_BUTTON_TEXT = "Bakery8";

function commandsIn(language: string): { command: string; description: string }[] {
  const texts = botTexts(toLocale(language) ?? DEFAULT_LOCALE, pragueDate(now()));
  return [
    { command: "start", description: texts.commandStart },
    { command: "menu", description: texts.commandMenu },
    { command: "cart", description: texts.commandCart },
  ];
}

/** Refuses a missing or unusable secret and an address that is not https before anything is sent. Gives the webhook's address. */
export async function registerBot(
  telegram: Telegram,
  { publicUrl, secret }: { publicUrl: string | undefined; secret: string | undefined },
): Promise<string> {
  if (!secret || !SECRET_PATTERN.test(secret)) {
    throw new Error("TELEGRAM_WEBHOOK_SECRET is missing or not 1 to 256 characters of A-Z, a-z, 0-9, _ and -.");
  }
  if (!publicUrl) throw new Error("PRODUCTION_URL is missing.");
  if (!/^https:\/\/[^\s/]+/.test(publicUrl)) throw new Error(`PRODUCTION_URL must be an https:// address, not "${publicUrl}".`);

  const webhook = siteUrl(publicUrl, "/api/telegram/webhook")!;
  await telegram.setWebhook({
    url: webhook,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  // Everybody who has no list of their own gets the Czech one, the bot's default.
  await telegram.setMyCommands({ commands: commandsIn("") });
  for (const language of COMMAND_LANGUAGES) await telegram.setMyCommands({ language_code: language, commands: commandsIn(language) });
  // Last, for every chat (no chat_id): the button opens the site as the Mini App. It has one text for all languages, so the brand.
  await telegram.setChatMenuButton({ menu_button: { type: "web_app", text: MENU_BUTTON_TEXT, web_app: { url: siteUrl(publicUrl, "/")! } } });
  return webhook;
}
