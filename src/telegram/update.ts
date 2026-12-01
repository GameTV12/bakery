/**
 * What an update from Telegram is to the bot. The body is untrusted: anything that is not a message or a button press
 * in a private chat from a person (groups, channels, edited messages, bots, garbage shapes) becomes null and is
 * ignored. The rest is a small union that holds only what the bot reads.
 */

import { z } from "zod";

/** A Telegram chat or user id: a whole number that JavaScript holds exactly. */
const id = z.number().int().safe();
const text = z.string().optional().catch(undefined);

const from = z.object({ id, is_bot: z.boolean(), language_code: text, first_name: text, last_name: text });
const button = z.object({ text: z.string(), callback_data: z.string().optional().catch(undefined) });
const keyboard = z.object({ inline_keyboard: z.array(z.array(button)) });

const message = z.object({
  message_id: id,
  from: from.optional().catch(undefined),
  chat: z.object({ id, type: z.string() }),
  text,
  // Only a message the bot sent has a keyboard, and an InaccessibleMessage has no text.
  reply_markup: keyboard.optional().catch(undefined),
});

const voice = z.object({ file_id: z.string().min(1), duration: z.number().int().nonnegative().safe(), file_size: z.number().int().nonnegative().safe().optional().catch(undefined) });

const update = z.object({
  update_id: z.number().int().nonnegative().safe(),
  message: z.unknown().optional(),
  callback_query: z.unknown().optional(),
});

const press = z.object({
  id: z.string().min(1),
  from,
  message: message.optional().catch(undefined),
  data: z.string().optional().catch(undefined),
});

/** The pressed message as far as the bot reads it. */
type PressedMessage = { messageId: number; text: string | undefined; buttons: { text: string; data: string }[] };

export type Incoming =
  /** A text message. */
  | { kind: "text"; updateId: number; chatId: number; language: string | undefined; text: string }
  /** A voice message: the file to download, and what the message claims of its length (the clip's own length is what counts). */
  | { kind: "voice"; updateId: number; chatId: number; language: string | undefined; fileId: string; duration: number; fileSize: number | null }
  /** A message without text (a photo, a sticker ...). */
  | { kind: "other"; updateId: number; chatId: number; language: string | undefined }
  /**
   * A shared contact: who sent it, and what the contact says. `phone` and `contactUserId` are null when the contact has
   * none (or not in the right type), `forwarded` is true when the message has any `forward_` key (today's
   * `forward_origin` and the legacy fields alike).
   */
  | {
      kind: "contact";
      updateId: number;
      chatId: number;
      language: string | undefined;
      senderId: number;
      firstName: string | undefined;
      lastName: string | undefined;
      phone: string | null;
      contactUserId: number | null;
      forwarded: boolean;
    }
  /** A press of an inline button. `chatId` and `message` are null when Telegram sent no message with it. */
  | {
      kind: "press";
      updateId: number;
      callbackId: string;
      chatId: number | null;
      language: string | undefined;
      data: string | null;
      message: PressedMessage | null;
    };

/** Keys of a message that carry content from the Customer. A message with none of them and no text is a service message. */
const CONTENT_KEYS = [
  "photo",
  "voice",
  "video",
  "video_note",
  "audio",
  "document",
  "sticker",
  "animation",
  "location",
  "venue",
  "poll",
  "dice",
  "game",
  "story",
  "checklist",
  "paid_media",
];

/** Reads an update; null for everything the bot does not answer. */
export function parseUpdate(body: unknown): Incoming | null {
  const parsed = update.safeParse(body);
  if (!parsed.success) return null;
  const { update_id: updateId } = parsed.data;

  if (parsed.data.message !== undefined) {
    const found = message.safeParse(parsed.data.message);
    if (!found.success || found.data.chat.type !== "private" || !found.data.from || found.data.from.is_bot) return null;
    const base = { updateId, chatId: found.data.chat.id, language: found.data.from.language_code };
    if (typeof found.data.text === "string") return { kind: "text", ...base, text: found.data.text };
    const raw = parsed.data.message as Record<string, unknown>;
    if ("contact" in raw) {
      const contact = z.object({ phone_number: z.string().optional().catch(undefined), user_id: id.optional().catch(undefined) }).safeParse(raw.contact);
      return {
        kind: "contact",
        ...base,
        senderId: found.data.from.id,
        firstName: found.data.from.first_name,
        lastName: found.data.from.last_name,
        phone: (contact.success ? contact.data.phone_number : undefined) ?? null,
        contactUserId: (contact.success ? contact.data.user_id : undefined) ?? null,
        forwarded: Object.keys(raw).some((key) => key.startsWith("forward_")),
      };
    }
    const clip = "voice" in raw ? voice.safeParse(raw.voice) : null;
    if (clip?.success) return { kind: "voice", ...base, fileId: clip.data.file_id, duration: clip.data.duration, fileSize: clip.data.file_size ?? null };
    return CONTENT_KEYS.some((key) => key in raw) ? { kind: "other", ...base } : null;
  }

  if (parsed.data.callback_query !== undefined) {
    const found = press.safeParse(parsed.data.callback_query);
    if (!found.success || found.data.from.is_bot) return null;
    const pressed = found.data.message;
    if (pressed && pressed.chat.type !== "private") return null;
    return {
      kind: "press",
      updateId,
      callbackId: found.data.id,
      chatId: pressed?.chat.id ?? null,
      language: found.data.from.language_code,
      data: found.data.data ?? null,
      message: pressed
        ? {
            messageId: pressed.message_id,
            text: pressed.text,
            buttons: (pressed.reply_markup?.inline_keyboard ?? [])
              .flat()
              .flatMap((b) => (b.callback_data === undefined ? [] : [{ text: b.text, data: b.callback_data }])),
          }
        : null,
    };
  }
  return null;
}
