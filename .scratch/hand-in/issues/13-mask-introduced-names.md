# 13: Mask a name after "Jsem", "I'm" and the like

**What to build:** `maskPersonalData` also hides a capitalised name after the short introductions people write in a chat, so "Jsem Jana Nováková" becomes "Jsem [name]". Then the model never sees the name and can't repeat it. The Golden Set found the leak: in G46 the reply greeted "paní Nováková".

**Blocked by:** none

**Status:** ready-for-agent

**Tests first,** in `src/assistant/privacy.test.ts`:
- "Jsem Jana Nováková, telefon 777 123 456. Chci 3 rohlíky." gives "Jsem [name], telefon [phone]. Chci 3 rohlíky.".
- These give the introduction and "[name]": "Já jsem Petr Novák.", "Som Jana Nováková", "Tady Nováková", "I'm John Smith", "I am John", "This is Anna", "Я Анна Петрова", "Это Анна", "Це Ганна Шевченко", "Tôi là Lan".
- A lower-case word after them stays as it is: "jsem rád", "Jsem z Prahy", "I'm hungry", "я хочу хлеб", "Tady je chleba".
- The introductions of today ("jmenuji se", "my name is", "меня зовут" …) mask as before.

- [x] The new introductions take only capitalised words, one to three, the way a title does ("paní Nováková"). A lower-case word is not a name after them.
- [x] The new introductions are "jsem", "já jsem", "som", "ja som", "tady", "I'm", "I am", "this is", "я", "это", "це", "tôi là", "em là" and "mình là", in any case.
- [x] A capitalised word that isn't a name is masked too ("Jsem Ukrajinka"). That is the safe side.
- [x] G46 passes on the next Golden Set run.

## Comments

- `src/assistant/privacy.ts`: `INTRODUCTIONS` and `NAME` take the first word in any case, and `TITLED_NAME` takes capitalised words only. The new introductions belong with the second kind.
- The masks are applied to the message and again to the kept conversation (`src/assistant/prompt.ts`).
- Done on 2026-12-19. In the second Golden Set run, G46 passed on both models.
