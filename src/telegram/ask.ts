/** One message of a Customer to the assistant, and what the bot sends back. */

import { loadAssistantCatalog } from "@/assistant/catalog";
import { answerMessage } from "@/assistant/engine";
import { presentTurn } from "@/assistant/present";
import { loadAvailabilityInput } from "@/db/availability";
import { getMenu } from "@/db/menu";
import { keepUnmetRequests } from "@/insights/unmet";
import { keepProducts } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import { ASSISTANT_LIMIT, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { shorten } from "@/lib/shorten";
import { categoriesKeyboard } from "./browse";
import { answerCard, sendCard } from "./cards";
import type { Chat } from "./chat";
import { buttonText, TEXT_MAX } from "./limits";
import { pressData } from "./press";
import { send } from "./send";
import { loadChat, saveConversation } from "./store";

/** The categories as buttons under a sentence: what the Customer gets when the assistant cannot answer. */
async function sendWithCategories(chat: Chat, text: string): Promise<void> {
  const menu = await getMenu(chat.db, chat.locale);
  await send(chat, text, menu.length > 0 ? categoriesKeyboard(menu) : undefined);
}

/**
 * One message of the Customer to the assistant, typed or the text of a pressed option. The answer is sent in this order: one
 * message with the reply and the notices, the cards one after another, and last the question with its options as buttons.
 * The conversation is stored after all of it was sent, so that it never remembers what the Customer did not get. An
 * answer without a question takes away only the question that the chat had when this message began.
 */
export async function ask(chat: Chat, text: string): Promise<void> {
  const { db, telegram, chatId, locale, texts } = chat;
  // The limit is per chat: the IP behind a webhook is Telegram's.
  if (!(await rateLimit(db, "telegram-assistant", String(chatId), ASSISTANT_LIMIT)).allowed) {
    await sendWithCategories(chat, texts.rateLimited);
    return;
  }
  await telegram.sendChatAction({ chat_id: chatId, action: "typing" }).catch(() => {});

  const at = now();
  const [catalog, availability, state] = await Promise.all([loadAssistantCatalog(db), loadAvailabilityInput(db, at), loadChat(db, chatId)]);
  const turn = await answerMessage(getServices().model, {
    text,
    locale,
    conversation: state.conversation,
    carts: keepProducts(state.cart, new Set(catalog.map((p) => p.id))).carts,
    catalog,
    availability,
  });
  await keepUnmetRequests(db, turn.unmet);
  if (turn.kind === "overloaded") {
    // The engine's sentence is Czech; the bot says it in the Customer's language. The conversation stays as it was.
    await sendWithCategories(chat, texts.overloaded);
    return;
  }

  const presented = presentTurn(turn, locale, pragueDate(at));
  const words = [presented.reply, ...presented.notes].filter((part) => part !== "").join("\n\n");
  if (words !== "") await send(chat, shorten(words, TEXT_MAX));
  for (const card of presented.cards) await sendCard(chat, answerCard(texts, card));
  let questionMessageId: number | null = null;
  if (presented.question) {
    const options = presented.question.options.map((option, index) => [{ text: buttonText(option), callback_data: pressData.option(index) }]);
    questionMessageId = await send(chat, presented.question.text, { inline_keyboard: options });
  }
  await saveConversation(db, chatId, turn.conversation, questionMessageId, state.questionMessageId);
}
