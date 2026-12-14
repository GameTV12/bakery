"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { CHAT_KEY } from "@/assistant/stored-chat";
import { MAX_QUANTITY } from "@/lib/cart";
import type { CardActions } from "./assistant-card";
import { AssistantChat } from "./assistant-chat";
import { LineButton, LineThumb, REMOVE_BUTTON, STEPPER_BUTTON } from "./cart-line";
import { closeOnBackdrop } from "./close-on-backdrop";
import { CartIcon, ChatIcon, CloseIcon } from "./icons";

/** One line of the Cart as the Cart panel shows it, with the Product's data and the prices already formatted for the language. `cartIndex` is the index of the line's part, as on the Cart page. */
export type WidgetLine = {
  cartIndex: number;
  productId: number;
  name: string;
  photo: string | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
};

type Panel = "cart" | "chat";
const PANELS: Panel[] = ["cart", "chat"];

/** Tailwind's `md` (768px): below it a panel is a bottom sheet. */
const PHONE = "(max-width: 767px)";

// A phone: a sheet of 90% of the height. From `md`: a panel of 400x560 above the buttons, with a tail. The dialog keeps its
// own `display` (none while closed), so the layout of its content is in the wrapper inside.
const DIALOG =
  "fixed bottom-0 left-0 right-0 top-auto z-40 m-0 h-[90dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-[20px] border-0 bg-card p-0 text-ink backdrop:bg-ink/40 " +
  "md:bottom-[5.5rem] md:left-auto md:right-4 md:h-[560px] md:max-h-[calc(100dvh-7rem)] md:w-[400px] md:overflow-visible md:rounded-[18px] md:border md:border-line md:shadow-float";

/**
 * The two round buttons at the bottom right of every Customer page (the Cart on the left, the chat on the right) and the
 * panels they open: one at a time. A panel is a `<dialog>`: a modal one on a phone (a bottom sheet, which also takes the
 * page's scrolling, see globals.css), a non-modal one above the buttons on a wide screen. Escape, the close button and a
 * second click on the button close it and give the focus back to the button. The Cart button is not on /kosik and the chat
 * button is not on /asistent, and a panel closes when the page changes. The chat is mounted only while its panel is open, so two
 * chats never run at once; its state is in the store of `CHAT_KEY` (`chat-store.ts`), which is also /asistent's, so a reply that
 * comes after the panel has closed, or the page has changed, is still written.
 * The Cart's data comes from the layout, which renders again after every cart action.
 */
export function FloatingWidgets({
  lines,
  pieces,
  total,
  actions,
  voice,
}: {
  /** The lines of the Cart in the order of its parts. */
  lines: WidgetLine[];
  /** All the pieces of the Cart. */
  pieces: number;
  /** The Cart's total, formatted. */
  total: string;
  actions: CardActions;
  voice: boolean;
}) {
  const tCart = useTranslations("Cart");
  const tWidgets = useTranslations("Widgets");
  const tHeader = useTranslations("Header");
  const tAssistant = useTranslations("Assistant");
  const ids = { cart: useId(), chat: useId() };
  const pathname = usePathname();
  const [open, setOpen] = useState<Panel | null>(null);
  // A panel is closed by a change of page (the "K rezervaci" link, "Celá stránka"): the layout, and this state, stay.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(null);
  }

  const dialogs = useRef<Record<Panel, HTMLDialogElement | null>>({ cart: null, chat: null });
  const buttons = useRef<Record<Panel, HTMLButtonElement | null>>({ cart: null, chat: null });
  const was = useRef<Panel | null>(null);

  // The dialogs follow the state: only the open panel is open, a modal one on a phone.
  useEffect(() => {
    const phone = window.matchMedia(PHONE).matches;
    for (const panel of PANELS) {
      const dialog = dialogs.current[panel];
      if (!dialog) continue;
      if (open !== panel && dialog.open) dialog.close();
      if (open === panel && !dialog.open) {
        if (phone) dialog.showModal();
        else dialog.show();
      }
    }
    // Closed: the focus goes back to the button it came from (when it is on this page).
    if (open === null && was.current !== null) buttons.current[was.current]?.focus();
    was.current = open;
  }, [open]);

  // A window that crosses 768px while a panel is open turns the sheet into a panel and back.
  useEffect(() => {
    if (open === null) return;
    const query = window.matchMedia(PHONE);
    const reopen = () => {
      const dialog = dialogs.current[open];
      if (!dialog) return;
      dialog.close();
      if (query.matches) dialog.showModal();
      else dialog.show();
    };
    query.addEventListener("change", reopen);
    return () => query.removeEventListener("change", reopen);
  }, [open]);

  // A modal dialog closes itself with Escape; a non-modal one does not.
  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  /** The dialog has closed (Escape, the backdrop, or the code above): if it was the open panel, nothing is open now. */
  function closed(panel: Panel, dialog: HTMLDialogElement) {
    // Closed and opened again at once (the window changed size): the event comes late.
    if (dialog.open) return;
    setOpen((current) => (current === panel ? null : current));
  }

  const toggle = (panel: Panel) => setOpen((current) => (current === panel ? null : panel));
  const onKosik = pathname === "/kosik";
  const onAssistant = pathname === "/asistent";
  const label = { cart: pieces > 0 ? tCart("link", { count: pieces }) : tCart("title"), chat: tHeader("assistant") };

  return (
    <>
      {/* `fixed bottom-4` is also what globals.css lifts above the Telegram safe area. */}
      <div className="fixed bottom-4 right-4 z-40 flex gap-2.5">
        {!onKosik && (
          <WidgetButton
            ref={(element) => {
              buttons.current.cart = element;
            }}
            label={label.cart}
            active={open === "cart"}
            controls={ids.cart}
            onClick={() => toggle("cart")}
            badge={pieces}
          >
            <CartIcon className="size-6" />
          </WidgetButton>
        )}
        {!onAssistant && (
          <WidgetButton
            ref={(element) => {
              buttons.current.chat = element;
            }}
            label={label.chat}
            active={open === "chat"}
            controls={ids.chat}
            onClick={() => toggle("chat")}
          >
            <ChatIcon className="size-6" />
          </WidgetButton>
        )}
      </div>

      <dialog
        id={ids.cart}
        ref={(element) => {
          dialogs.current.cart = element;
        }}
        aria-labelledby={`${ids.cart}-title`}
        onClose={(event) => closed("cart", event.currentTarget)}
        onClick={closeOnBackdrop}
        className={DIALOG}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-t-[20px] pb-[var(--tg-safe-area-inset-bottom,0px)] md:rounded-[18px] md:pb-0">
          <PanelHeader
            titleId={`${ids.cart}-title`}
            icon={<CartIcon />}
            title={tCart("title")}
            href="/kosik"
            linkLabel={tWidgets("openCart")}
            closeLabel={tHeader("close")}
            onClose={() => setOpen(null)}
          />
          {lines.length === 0 ? (
            <p className="p-4">{tCart("empty")}</p>
          ) : (
            <>
              <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-4">
                {lines.map((line) => (
                  <li key={`${line.cartIndex}-${line.productId}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
                    <LineThumb photo={line.photo} />
                    <div className="min-w-0 flex-1 basis-20">
                      <p className="break-words text-sm font-medium leading-tight">{line.name}</p>
                      <p className="text-xs text-muted">{line.unitPrice}</p>
                    </div>
                    {/* The stepper, the total and × stay together: on a narrow sheet they take a second row. */}
                    <div className="ml-auto flex items-center gap-2">
                      <div
                        role="group"
                        aria-label={`${line.name}, ${tCart("pieces", { count: line.quantity })}`}
                        className="flex shrink-0 items-center rounded-full border border-accent"
                      >
                        <LineButton
                          action={actions.set}
                          cartIndex={line.cartIndex}
                          product={line.productId}
                          quantity={line.quantity - 1}
                          disabled={line.quantity <= 1}
                          label={tCart("decrease")}
                          className={STEPPER_BUTTON}
                        >
                          −
                        </LineButton>
                        <span aria-hidden="true" className="min-w-6 text-center text-[15px] font-semibold">
                          {line.quantity}
                        </span>
                        <LineButton
                          action={actions.set}
                          cartIndex={line.cartIndex}
                          product={line.productId}
                          quantity={line.quantity + 1}
                          disabled={line.quantity >= MAX_QUANTITY}
                          label={tCart("increase")}
                          className={STEPPER_BUTTON}
                        >
                          +
                        </LineButton>
                      </div>
                      <span className="w-14 shrink-0 text-right text-sm font-semibold">{line.lineTotal}</span>
                      <LineButton
                        action={actions.remove}
                        cartIndex={line.cartIndex}
                        product={line.productId}
                        label={tCart("remove")}
                        className={REMOVE_BUTTON}
                      >
                        ×
                      </LineButton>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="shrink-0 border-t border-line p-4">
                <p className="flex justify-between font-semibold">
                  <span>
                    {tCart("total")} · {tCart("pieces", { count: pieces })}
                  </span>
                  <span>{total}</span>
                </p>
                <Link
                  href="/kosik"
                  className="mt-3 flex min-h-[46px] items-center justify-center gap-1 rounded-xl bg-accent px-5 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover"
                >
                  {tWidgets("toReserve")}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </>
          )}
        </div>
        {/* Where the chat button is not (on /asistent) the Cart button takes its place, so its tail goes where the chat panel's is. */}
        <Tail className={onAssistant ? "right-[19px]" : "right-[85px]"} />
      </dialog>

      <dialog
        id={ids.chat}
        ref={(element) => {
          dialogs.current.chat = element;
        }}
        aria-labelledby={`${ids.chat}-title`}
        onClose={(event) => closed("chat", event.currentTarget)}
        onClick={closeOnBackdrop}
        className={DIALOG}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-t-[20px] pb-[var(--tg-safe-area-inset-bottom,0px)] md:rounded-[18px] md:pb-0">
          <PanelHeader
            titleId={`${ids.chat}-title`}
            icon={<ChatIcon />}
            title={tAssistant("title")}
            href="/asistent"
            linkLabel={tWidgets("openChat")}
            closeLabel={tHeader("close")}
            onClose={() => setOpen(null)}
          />
          <div className="min-h-0 flex-1">
            {open === "chat" && (
              <AssistantChat
                endpoint="/api/assistant"
                actions={actions}
                lines={lines.map((line) => ({ cart: line.cartIndex, productId: line.productId, quantity: line.quantity }))}
                voice={voice}
                storageKey={CHAT_KEY}
                headingLevel="none"
              />
            )}
          </div>
        </div>
        <Tail className="right-[19px]" />
      </dialog>
    </>
  );
}

/** A round button: white with the soft shadow, filled in the accent while its panel is open. The Cart's has a count badge. */
function WidgetButton({
  ref,
  label,
  active,
  controls,
  onClick,
  badge,
  children,
}: {
  ref: (element: HTMLButtonElement | null) => void;
  label: string;
  active: boolean;
  controls: string;
  onClick: () => void;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-expanded={active}
      aria-controls={controls}
      onClick={onClick}
      className={`relative grid size-14 place-items-center rounded-full border shadow-float transition-colors duration-150 ${
        active ? "border-accent bg-accent text-white" : "border-line bg-card text-ink hover:bg-soft"
      }`}
    >
      {children}
      {badge ? (
        <span
          aria-hidden="true"
          className={`absolute -right-1 -top-1 rounded-full border-2 border-cream px-1.5 text-[11px] font-semibold leading-4 text-white ${
            active ? "bg-ink" : "bg-accent"
          }`}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}

/** The `soft` header of a panel: the icon, the title, the link to the full page and the close button. */
function PanelHeader(props: {
  titleId: string;
  icon: React.ReactNode;
  title: string;
  href: string;
  linkLabel: string;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-b border-line bg-soft py-2 pl-4 pr-2 text-soft-ink">
      {props.icon}
      <h2 id={props.titleId} className="min-w-0 flex-1 font-serif text-[17px] font-semibold text-ink">
        {props.title}
      </h2>
      <Link href={props.href} className="inline-flex min-h-10 items-center text-[13px] font-medium hover:underline">
        {props.linkLabel}
      </Link>
      <button
        type="button"
        aria-label={props.closeLabel}
        onClick={props.onClose}
        className="grid size-10 place-items-center rounded-full text-ink transition-colors duration-150 hover:bg-card"
      >
        <CloseIcon />
      </button>
    </div>
  );
}

/** The small tail under a floating panel (a rotated square with two borders), over the button the panel belongs to. Not on a phone. */
function Tail({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="widget-tail"
      className={`absolute -bottom-2 hidden size-4 rotate-45 border-b border-r border-line bg-card md:block ${className}`}
    />
  );
}
