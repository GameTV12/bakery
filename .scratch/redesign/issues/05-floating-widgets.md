# 05: Floating Cart widget and AI chat widget

**What to build:** Two round buttons bottom-right on the Customer pages, Cart on the left and AI chat on the right, each opening its panel above them. Only one panel is open at a time.

**Blocked by:** 02 Cart page /kosik, 04 AI assistant page /asistent and a shared conversation

**Status:** ready-for-agent

**Tests first:** an e2e test:
- add a Product, open the Cart widget, raise and lower a quantity, remove a line with ×, and go to `/kosik` with "K rezervaci";
- open the chat widget, see the Cart panel close, write a message, then open `/asistent` and see the same conversation.

- [ ] The Cart button shows a piece-count badge when the Cart is not empty, and is hidden on `/kosik`. The chat button is hidden on `/asistent`.
- [ ] The Cart panel lists the lines in part order. Each line has a thumbnail, name, unit price, `− n +`, line total and ×. Below them come the total pieces and price, and "K rezervaci" → `/kosik`, plus "Otevřít celý" in the panel header.
- [ ] The chat panel is the same conversation as `/asistent` (ticket 04), with "Celá stránka ↗" in its header.
- [ ] Opening one panel closes the other. The open panel's button is filled in accent, and the panel's tail points at it. Escape and a second click on the button close it.
- [ ] On a phone the panel is a bottom sheet of about 90% height. The page behind it doesn't scroll while it is open.
- [ ] The old floating "Košík (n)" link is gone.
- [ ] The widgets are on the Customer pages only, never on Staff pages.
- [ ] Every new string is in all five languages.

## Comments

- Look and sizes: `DESIGN.md` (floating buttons, floating panel) and sections 1 and 2 of `.scratch/redesign/mockup.html`.
- The Cart's lines and actions are the same as on `/kosik` (`src/cart/actions.ts`, `src/lib/cart.ts`). The panel needs the Products' names, prices and photos for the lines.
