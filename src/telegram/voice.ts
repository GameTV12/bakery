/** A voice message (its duration and size are claims: the clip is measured again after the download): downloaded, transcribed, shown back to the Customer as what the bot heard, and then asked like a typed text. */

import { VOICE_LIMIT, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { CLIP_MAX_BYTES, CLIP_MAX_SECONDS } from "@/voice/limits";
import { transcribeClip } from "@/voice/transcribe";
import { ask } from "./ask";
import type { Chat } from "./chat";
import { reason } from "./log";
import { send } from "./send";
import type { Incoming } from "./update";

/**
 * The order is fixed: a message that says it is too long is refused first, before anything is counted, downloaded or
 * sent to Deepgram; then the limit of 5 clips per minute per chat; then the download and the transcription. A transcript
 * is never a command: it goes to the assistant as the Customer's words. Whatever fails after the limit says
 * "I cannot transcribe" and nothing else happens.
 */
export async function handleVoice(chat: Chat, voice: Extract<Incoming, { kind: "voice" }>): Promise<void> {
  const { db, telegram, chatId, texts } = chat;
  const { speech } = getServices();
  const tooLong = texts.voiceTooLong(CLIP_MAX_SECONDS);

  if (voice.duration > CLIP_MAX_SECONDS || (voice.fileSize !== null && voice.fileSize > CLIP_MAX_BYTES)) {
    await send(chat, tooLong);
    return;
  }
  if (!speech.available) {
    await send(chat, texts.voiceFailed);
    return;
  }
  if (!(await rateLimit(db, "telegram-voice", String(chatId), VOICE_LIMIT)).allowed) {
    await send(chat, texts.rateLimited);
    return;
  }
  await telegram.sendChatAction({ chat_id: chatId, action: "typing" }).catch(() => {});

  let bytes: Uint8Array;
  try {
    const { file_path } = await telegram.getFile({ file_id: voice.fileId });
    if (!file_path) throw new Error("no file path");
    bytes = await telegram.downloadFile(file_path, CLIP_MAX_BYTES);
  } catch (error) {
    console.error(`voice: the clip could not be downloaded: ${reason(error)}`);
    await send(chat, texts.voiceFailed);
    return;
  }

  const heard = await transcribeClip(speech, bytes);
  switch (heard.kind) {
    case "text":
      await send(chat, texts.heard(heard.text));
      await ask(chat, heard.text);
      return;
    case "too_long":
      await send(chat, tooLong);
      return;
    case "failed":
      await send(chat, texts.voiceFailed);
      return;
    default:
      // Nothing was heard, or it is no clip.
      await send(chat, texts.voiceUnclear);
  }
}
