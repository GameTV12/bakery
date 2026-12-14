# 04: AI assistant page /asistent and a shared conversation

**What to build:** The AI chat leaves the top of the menu and gets its own page `/asistent`. Its conversation is kept in `sessionStorage`, so the widget in ticket 05 can share it. The header gets the "AI asistent" nav item.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:**
- a unit test for the stored conversation: save it, load it, and drop an unreadable value;
- an e2e test: write to the assistant on `/asistent`, go to the menu and back, and the conversation is still there.

- [x] `/asistent` shows the chat in a centred column (about 760px), with the cards, "+" buttons and voice input working as today.
- [x] The inline chat above the menu is gone.
- [x] The conversation lives in `sessionStorage` under one key: both what the log shows and what the client sends back to the server as conversation state. A fresh tab starts empty, and a broken value is ignored.
- [x] The header shows "AI asistent", marked as current on `/asistent`. On a phone it is in the burger sheet.
- [x] The chat panel and messages follow `DESIGN.md`: Customer bubbles in accent on the right, assistant bubbles in soft cream on the left, and an input with the voice button.
- [x] Every new string is in all five languages.

## Comments

- The chat is `src/components/assistant-chat.tsx`. The log is `useState<LogEntry[]>`, and the server's conversation state is a ref (`conversation.current`) sent with every message to `/api/assistant`. Both must be restored from the stored value. Staff phone entry uses the same component (`/api/staff/assistant`): don't store anything for Staff. Make storage opt-in with a prop, or use a key per endpoint and enable it only for the Customer endpoint.
- The menu page passes `actions` (`addToCart`, `changeQuantity`, `removeLine`) and `lines` to the chat. The page needs the same.
- Done on 2026-12-14. The stored conversation is `src/assistant/stored-chat.ts` (`loadChat`, `saveChat`, key `bakery8-assistant`, the last 50 entries, everything validated with zod and dropped when it does not fit). `AssistantChat` stores only with `storageKey`, which `/asistent` passes and Staff phone entry does not; it restores in an effect after mount. The chat's own heading is the page's h1 (`headingLevel`). The header's "AI asistent" item comes before "Košík".
