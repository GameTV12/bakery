"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { ChatAnswer } from "@/assistant/chat";
import type { ChatCard } from "@/assistant/present";
import type { Conversation } from "@/assistant/conversation";
import { MESSAGE_MAX } from "@/assistant/fields";
import { type LogEntry, loadChat, saveChat } from "@/assistant/stored-chat";
import type { Cart } from "@/lib/cart";
import { CLIP_MAX_SECONDS } from "@/voice/limits";
import { AssistantCard, type CardActions, type CartLineInfo } from "./assistant-card";
import { VoiceButton, type VoiceNotice } from "./voice-button";

type Reply = Extract<ChatAnswer, { kind: string }>;

/**
 * The assistant chat of the page /asistent and of the Staff phone entry screen. The conversation state lives here, in the
 * browser's memory, and travels with every message to `endpoint`. With `storageKey` (the website's chat) the log, the
 * conversation state and the next id are also kept in `sessionStorage` under that key and restored after the page has
 * mounted (the server has no `sessionStorage`, and the first render must match the server's HTML), so a trip to the menu
 * or a reload does not lose the chat and a new tab starts empty. Without it (Staff) nothing is stored: a reload starts a new chat.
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
  storageKey,
  headingLevel = 2,
}: {
  /** Where a message goes: POST /api/assistant or POST /api/staff/assistant. */
  endpoint: string;
  actions: CardActions;
  lines: CartLineInfo[];
  /** Sent with every message when there is one (phone entry only). */
  draft?: Cart;
  /** Offers the microphone: the website's chat has it when speech to text is set up, the Staff screen does not. */
  voice?: boolean;
  /** Keeps the conversation in `sessionStorage` under this key. Omitted: nothing is stored. */
  storageKey?: string;
  /** The level of the chat's own heading: 1 where the chat is what the page is about. "none" is the chat widget: its panel's header says the title, the chat fills the panel and has no frame. */
  headingLevel?: 1 | 2 | "none";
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
  // Whether what was stored has been read. Until it has, nothing is written, so the empty first render cannot overwrite it.
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    if (storageKey === undefined) return;
    // A browser-only value has to be read after mount (the server's HTML has an empty log), so this setState is the point.
    /* eslint-disable react-hooks/set-state-in-effect */
    const saved = loadChat(window.sessionStorage, storageKey);
    if (saved) {
      conversation.current = saved.conversation;
      nextId.current = saved.nextId;
      setLog(saved.log);
    }
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [storageKey]);

  // Every change of the log is kept (the conversation and the next id change in the same step).
  useEffect(() => {
    if (storageKey === undefined || !restored) return;
    saveChat(window.sessionStorage, storageKey, { log, conversation: conversation.current, nextId: nextId.current });
  }, [log, restored, storageKey]);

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

  const framed = headingLevel !== "none";
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <section
      // Without its own heading the region is named by the title directly.
      {...(framed ? { "aria-labelledby": "assistant-title" } : { "aria-label": t("title") })}
      className={framed ? "rounded-[14px] border border-line bg-card p-4 md:p-5" : "flex h-full min-h-0 flex-col p-4"}
    >
      {framed && (
        <Heading
          id="assistant-title"
          className={`font-serif font-semibold ${headingLevel === 1 ? "text-[30px] leading-tight md:text-[40px]" : "text-xl"}`}
        >
          {t("title")}
        </Heading>
      )}
      <p className={framed ? "mt-1 text-[15px]" : "text-[15px]"}>{t("hint")}</p>
      <p className="text-sm text-muted">{t("privacy")}</p>

      <div
        ref={logElement}
        role="log"
        aria-label={t("log")}
        className={`relative mt-4 space-y-3 overflow-y-auto ${framed ? "max-h-[60vh]" : "min-h-0 flex-1"}`}
      >
        {log.length === 0 && <p className="text-sm text-muted">{t("empty")}</p>}
        {log.map((entry) => (
          <div key={entry.id} data-anchor={entry.id === anchorId ? "" : undefined}>
            {entry.role === "customer" && (
              <p className="ml-auto w-fit max-w-[85%] break-words rounded-[14px] rounded-br-[4px] bg-accent px-3.5 py-2.5 text-[15px] text-white">
                <span className="sr-only">{t("you")}: </span>
                {entry.text}
              </p>
            )}
            {entry.role === "error" && (
              <p className="w-fit max-w-[95%] break-words rounded-[14px] bg-red-50 px-3.5 py-2.5 text-red-900">{entry.text}</p>
            )}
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
        className="mt-4 flex shrink-0 flex-wrap items-end gap-2"
      >
        <label htmlFor={inputId} className="flex min-w-0 flex-1 basis-48 flex-col text-sm text-muted">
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
            className="mt-1 h-[46px] rounded-xl border border-line bg-card px-3.5 text-base text-ink placeholder:text-muted"
          />
        </label>
        {voice && <VoiceButton disabled={pending} onText={addDictation} onNotice={setVoiceNotice} />}
        <button
          type="submit"
          disabled={pending}
          className="h-[46px] rounded-xl bg-accent px-5 font-medium text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
        >
          {pending ? t("sending") : t("send")}
        </button>
      </form>
      {voice && <p className="mt-1 text-xs text-muted">{t("voiceNote")}</p>}
      {voiceNotice && (
        <p role="alert" className="mt-2 break-words rounded-[14px] bg-red-50 px-3.5 py-2.5 text-red-900">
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
        <p className="w-fit max-w-[95%] whitespace-pre-line break-words rounded-[14px] rounded-bl-[4px] border border-line bg-cream px-3.5 py-2.5 text-[15px]">
          <span className="sr-only">{t("assistant")}: </span>
          {reply.reply}
        </p>
      )}
      {/* Two notes can be the same sentence, so the key is the place. */}
      {reply.notes.map((note, index) => (
        <p key={index} className="break-words text-sm text-muted">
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
                className="rounded-full border border-accent px-3.5 py-1.5 text-sm font-medium text-accent transition-colors duration-150 hover:bg-soft disabled:opacity-60"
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
