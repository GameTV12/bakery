/**
 * The Telegram bot: one update in, the Bot API calls out. The webhook route only checks the secret and hands the body
 * here. Each update is taken once (a repeat does nothing) and handled at most once: when handling fails after it was
 * taken, the failure is logged and the update is still answered, because repeating half of the messages is worse than
 * a Customer writing again.
 */

import { MESSAGE_MAX } from "@/assistant/fields";
import { getMenu } from "@/db/menu";
import { getServices } from "@/lib/services";
import { ask } from "./ask";
import { showCategories } from "./browse";
import { renewCartMessage } from "./cart";
import { type Chat, openChat } from "./chat";
import { reason } from "./log";
import { handlePress } from "./presses";
import { handleContact } from "./reservation";
import { handleVoice } from "./voice";
import { send, tellFailure } from "./send";
import { claimUpdate } from "./store";
import { type Incoming, parseUpdate } from "./update";

/** Takes the update and handles it. Rejects only when the update could not be taken, so that Telegram sends it again. */
export async function handleUpdate(body: unknown): Promise<void> {
  const incoming = parseUpdate(body);
  if (!incoming) return;
  const { db } = getServices();

  let taken: boolean;
  try {
    taken = await claimUpdate(db, incoming.updateId);
  } catch (error) {
    console.error(`telegram: the update could not be recorded: ${reason(error)}`);
    throw error;
  }
  if (!taken) return;

  try {
    await dispatch(incoming);
  } catch (error) {
    console.error(`telegram: the update failed: ${reason(error)}`);
    // A press has told the Customer itself (a toast or a message), because only it knows whether it was answered.
    if (incoming.kind !== "press") await tellFailure(openChat(incoming.chatId, incoming.language), error);
  }
}

async function dispatch(incoming: Incoming): Promise<void> {
  if (incoming.kind === "press") return handlePress(incoming);
  const chat = openChat(incoming.chatId, incoming.language);
  if (incoming.kind === "other") {
    await send(chat, chat.texts.textOnly);
    return;
  }
  if (incoming.kind === "contact") return handleContact(chat, incoming);
  if (incoming.kind === "voice") return handleVoice(chat, incoming);
  await handleText(chat, incoming.text);
}

/** `/menu`, `/start`, `/cart`, `/menu@Bakery8Bot`: a command is never sent to the model. */
const COMMAND = /^\/([A-Za-z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s|$)/;

async function handleText(chat: Chat, text: string): Promise<void> {
  // Telegram does not send an empty message; one of only spaces has nothing to answer.
  if (text.trim() === "") return;
  const command = COMMAND.exec(text)?.[1].toLowerCase();
  if (command === "cart") {
    await renewCartMessage(chat, "cart");
    return;
  }
  if (command) {
    // /menu is the categories; /start and any other command are the greeting first.
    if (command !== "menu") await send(chat, chat.texts.greeting);
    await showCategories(chat, await getMenu(chat.db, chat.locale), null);
    if (command === "start") await renewCartMessage(chat, "start");
    return;
  }
  if (text.length > MESSAGE_MAX) {
    await send(chat, chat.texts.tooLong(MESSAGE_MAX));
    return;
  }
  await ask(chat, text);
}
