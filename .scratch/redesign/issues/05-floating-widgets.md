# 05: Floating Cart widget and AI chat widget

**What to build:** Two round buttons bottom-right on the Customer pages, Cart on the left and AI chat on the right, each opening its panel above them. Only one panel is open at a time.

**Blocked by:** 02 Cart page /kosik, 04 AI assistant page /asistent and a shared conversation

**Status:** ready-for-agent

**Tests first:** an e2e test:
- add a Product, open the Cart widget, raise and lower a quantity, remove a line with ×, and go to `/kosik` with "K rezervaci";
- open the chat widget, see the Cart panel close, write a message, then open `/asistent` and see the same conversation.

- [x] The Cart button shows a piece-count badge when the Cart is not empty, and is hidden on `/kosik`. The chat button is hidden on `/asistent`.
- [x] The Cart panel lists the lines in part order. Each line has a thumbnail, name, unit price, `− n +`, line total and ×. Below them come the total pieces and price, and "K rezervaci" → `/kosik`, plus "Otevřít celý" in the panel header.
- [x] The chat panel is the same conversation as `/asistent` (ticket 04), with "Celá stránka ↗" in its header.
- [x] Opening one panel closes the other. The open panel's button is filled in accent, and the panel's tail points at it. Escape and a second click on the button close it.
- [x] On a phone the panel is a bottom sheet of about 90% height. The page behind it doesn't scroll while it is open.
- [x] The old floating "Košík (n)" link is gone.
- [x] The widgets are on the Customer pages only, never on Staff pages.
- [x] Every new string is in all five languages.

## Comments

- Look and sizes: `DESIGN.md` (floating buttons, floating panel) and sections 1 and 2 of `.scratch/redesign/mockup.html`.
- The Cart's lines and actions are the same as on `/kosik` (`src/cart/actions.ts`, `src/lib/cart.ts`). The panel needs the Products' names, prices and photos for the lines.
- Done on 2026-12-14. The widgets are `src/components/floating-widgets.tsx`, mounted by `src/app/(customer)/layout.tsx`, which reads the menu only when the Cart has lines and hands over the lines, the piece count and the total. Each panel is a `<dialog>`: `showModal()` below `md` (a bottom sheet of 90dvh; `html:has(dialog[open]:modal)` in `globals.css` stops the page scrolling), `show()` from `md` (400x560 above the buttons, with the tail). Escape, ×, a second click and a change of page close it, and focus goes back to its button. The phone sheet covers the buttons, so there one panel is closed before the other is opened. The chat is mounted only while its panel is open and uses the key of `/asistent`, so a reply still on its way when the panel closes is lost. `Assistant.title` now reads like the header's "AI asistent" in every language.
- Changed after the review on 2026-12-14. The note above says that a reply on its way is lost when the panel closes; that is fixed. The chat's state lives in a store per storage key (`src/assistant/chat-store.ts`, read with `useSyncExternalStore`), so a message finishes whether or not a chat is mounted, and the panel and `/asistent` show the same log and waiting state. On `/asistent` the Cart panel's tail points at the Cart button, which takes the chat button's place there. The − / + / × of a Cart line are 40px, drawn by `src/components/cart-line.tsx` for the panel and the Cart page alike, and on a phone a line takes two rows so that a long name stays whole.
