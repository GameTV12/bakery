"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { ChatAnswer } from "@/assistant/chat";
import type { ChatCard } from "@/assistant/present";
import type { Conversation } from "@/assistant/conversation";
import { MESSAGE_MAX } from "@/assistant/fields";
import type { Cart } from "@/lib/cart";
import { CLIP_MAX_SECONDS } from "@/voice/limits";
import { AssistantCard, type CardActions, type CartLineInfo } from "./assistant-card";
import { VoiceButton, type VoiceNotice } from "./voice-button";

type Reply = Extract<ChatAnswer, { kind: string }>;

/** What the log shows: what the Customer wrote, an answer of the assistant, or a failure. */
type LogEntry =
  | { id: number; role: "customer"; text: string }
  | { id: number; role: "assistant"; reply: Reply }
  | { id: number; role: "error"; text: string };

/**
 * The assistant chat of the menu page and of the Staff phone entry screen. The conversation state lives here, in the
 * browser's memory, and travels with every message to `endpoint` (a reload starts a new chat; the cart stays).
 * The chat never changes the cart itself: only the forms on the cards do, through `actions`. The website's chat
 * sends `{ message, conversation }`; phone entry also sends its `draft` (the lines and pickup being typed in),
 * which is the cart the answer is checked against there. Its texts come from the `Assistant` messages of the
 * provider above it, so the Staff screen can say "reservation" where the website says "cart".
 * A network error, an answer that cannot be read and the server's "overloaded" answer show the overloaded text;
 * too many messages (429) and a session that has run out (401, Staff only) have a text of their own. In every case the
 * typed text goes back into the input, unless something else has been typed there meanwhile, and the menu and the
 * cart keep working. With `voice` the form has a microphone button (`VoiceButton`): what it hears is added to the input
 * for the Customer to read and fix, and never sent by itself.
 */
export function AssistantChat({
  endpoint,
  actions,
  lines,
  draft,
  voice = false,
}: {
  /** Where a message goes: POST /api/assistant or POST /api/staff/assistant. */
  endpoint: string;
  actions: CardActions;
  lines: CartLineInfo[];
  /** Sent with every message when there is one (phone entry only). */
  draft?: Cart;
  /** Offers the microphone: the website's chat has it when speech to text is set up, the Staff screen does not. */
  voice?: boolean;
}) {
  const t = useTranslations("Assistant");
  const inputId = useId();
  const [log, setLog] = useState<LogEntry[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Null until the first answer: the server starts from an empty conversation.
  const conversation = useRef<Conversation | null>(null);
  const nextId = useRef(1);
  const logElement = useRef<HTMLDivElement>(null);

  // After a change the log scrolls to its anchor: the Customer's last message, so that the best match, which is
  // the first card of the answer, is on the screen and not the last alternative. After a failure: the failure.
  useEffect(() => {
    const element = logElement.current;
    const anchor = element?.querySelector<HTMLElement>("[data-anchor]");
    if (element && anchor) element.scrollTop = anchor.offsetTop;
  }, [log]);

  /** What was dictated goes after what is in the input, and the Customer can fix it. */
  function addDictation(heard: string) {
    setText((typed) => (typed.trim() === "" ? heard : `${typed.trimEnd()} ${heard}`).slice(0, MESSAGE_MAX));
    input.current?.focus();
  }

  async function send(message: string) {
    const trimmed = message.trim();
    if (trimmed === "" || pending) return;
    setVoiceNotice(null);
    const customerId = nextId.current++;
    setLog((current) => [...current, { id: customerId, role: "customer", text: trimmed }]);
    setText("");
    setPending(true);

    let failure: string | null = null;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: trimmed, conversation: conversation.current, ...(draft ? { draft } : {}) }),
      });
      const answer: ChatAnswer | null = await response.json().catch(() => null);
      if (response.status === 401) failure = t("unauthorized");
      else if (response.status === 429) failure = t("rateLimited");
      else if (!response.ok || !answer || "error" in answer || answer.kind === "overloaded") failure = t("overloaded");
      else {
        conversation.current = answer.conversation;
        const replyId = nextId.current++;
        setLog((current) => [...current, { id: replyId, role: "assistant", reply: answer }]);
      }
    } catch {
      failure = t("overloaded");
    }
    if (failure !== null) {
      const errorText = failure;
      const errorId = nextId.current++;
      // The message did not arrive: take it out of the log and give the Customer's text back, unless the input
      // holds something else by now.
      setLog((current) => [...current.filter((entry) => entry.id !== customerId), { id: errorId, role: "error", text: errorText }]);
      setText((typed) => (typed === "" ? trimmed : typed));
    }
    setPending(false);
  }

  const lastAssistantId = log.findLast((entry) => entry.role === "assistant")?.id;
  const anchorId = log.findLast((entry) => entry.role !== "assistant")?.id;

  return (
    <section aria-labelledby="assistant-title" className="mb-8 rounded-lg bg-white p-4 shadow-sm">
      <h2 id="assistant-title" className="text-xl font-semibold text-amber-900">
        {t("title")}
      </h2>
      <p className="mt-1 text-sm text-stone-700">{t("hint")}</p>
      <p className="text-sm text-stone-600">{t("privacy")}</p>

      <div
        ref={logElement}
        role="log"
        aria-label={t("log")}
        className="relative mt-3 max-h-[60vh] space-y-3 overflow-y-auto rounded-lg bg-amber-50 p-3"
      >
        {log.length === 0 && <p className="text-sm text-stone-600">{t("empty")}</p>}
        {log.map((entry) => (
          <div key={entry.id} data-anchor={entry.id === anchorId ? "" : undefined}>
            {entry.role === "customer" && (
              <p className="ml-auto w-fit max-w-[85%] break-words rounded-lg bg-amber-800 px-3 py-2 text-white">
                <span className="sr-only">{t("you")}: </span>
                {entry.text}
              </p>
            )}
            {entry.role === "error" && <p className="break-words rounded-lg bg-red-50 px-3 py-2 text-red-900">{entry.text}</p>}
            {entry.role === "assistant" && (
              <AssistantMessage
                reply={entry.reply}
                lines={lines}
                actions={actions}
                newest={entry.id === lastAssistantId}
                pending={pending}
                onChoose={send}
              />
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
      >
        <label htmlFor={inputId} className="flex min-w-0 flex-1 flex-col text-sm text-stone-700">
          {t("messageLabel")}
          <input
            ref={input}
            id={inputId}
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MESSAGE_MAX}
            placeholder={t("placeholder")}
            autoComplete="off"
            className="mt-1 rounded border border-stone-300 bg-white px-3 py-2 text-base"
          />
        </label>
        {voice && <VoiceButton disabled={pending} onText={addDictation} onNotice={setVoiceNotice} />}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-amber-800 px-4 py-2 font-semibold text-white hover:bg-amber-900 disabled:opacity-60"
        >
          {pending ? t("sending") : t("send")}
        </button>
      </form>
      {voice && <p className="mt-1 text-xs text-stone-600">{t("voiceNote")}</p>}
      {voiceNotice && (
        <p role="alert" className="mt-2 break-words rounded-lg bg-red-50 px-3 py-2 text-red-900">
          {t(voiceNotice, { seconds: CLIP_MAX_SECONDS })}
        </p>
      )}
    </section>
  );
}

/** An answer: the reply, the notes, the cards and, on the newest answer only, the question with its buttons. */
function AssistantMessage(props: {
  reply: Reply;
  lines: CartLineInfo[];
  actions: CardActions;
  newest: boolean;
  pending: boolean;
  onChoose: (option: string) => void;
}) {
  const t = useTranslations("Assistant");
  const { reply } = props;
  const lineOf = (card: ChatCard) => props.lines.find((line) => line.productId === card.productId);

  return (
    <div className="space-y-2">
      {reply.reply && (
        <p className="w-fit max-w-[95%] whitespace-pre-line break-words rounded-lg bg-white px-3 py-2 shadow-sm">
          <span className="sr-only">{t("assistant")}: </span>
          {reply.reply}
        </p>
      )}
      {/* Two notes can be the same sentence, so the key is the place. */}
      {reply.notes.map((note, index) => (
        <p key={index} className="break-words text-sm text-stone-700">
          {note}
        </p>
      ))}
      {reply.cards.length > 0 && (
        // Two columns only when the chat itself is wide: from 34.5rem, which is what it is on a 640 px screen (the
        // website's chat has always had two columns from there). On the Staff screen it is a half-width column.
        <div className="@container">
          <ul className="grid gap-3 @min-[34.5rem]:grid-cols-2">
            {reply.cards.map((card, index) => (
              <AssistantCard key={`${card.productId}-${index}`} card={card} line={lineOf(card)} actions={props.actions} />
            ))}
          </ul>
        </div>
      )}
      {props.newest && reply.question && (
        <div className="space-y-2">
          <p className="break-words font-medium">{reply.question.text}</p>
          <div className="flex flex-wrap gap-2">
            {reply.question.options.map((option) => (
              <button
                key={option}
                type="button"
                disabled={props.pending}
                onClick={() => props.onChoose(option)}
                className="rounded border border-amber-800 px-3 py-1.5 text-sm text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
