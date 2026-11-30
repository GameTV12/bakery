import { describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { telegramChats } from "@/db/schema";
import { parse } from "@/lib/cart";
import { setNow } from "@/lib/clock";
import {
  addToCart,
  callsOf,
  press,
  pressOf,
  pressWithData,
  replyMarkups,
  setUpBot,
  shown,
  toasts,
  tom,
  webhook,
} from "../../tests/support/telegram";

const db = getDb();
const bot = setUpBot();

const PICKUP = "🕒 Rezervovat: vybrat čas";
/** Tuesday 2026-12-01 10:00 is now: the 14 days are today ("dnes"), tomorrow ("zítra") and then these. */
const LATER_DAYS = ["čt 3. 12.", "pá 4. 12.", "so 5. 12.", "ne 6. 12.", "po 7. 12.", "út 8. 12.", "st 9. 12.", "čt 10. 12.", "pá 11. 12.", "so 12. 12.", "ne 13. 12.", "po 14. 12."];
/** The cake needs four days: its Cutoff for the 5th passed this morning. */
const CAKE_DAYS = ["ne 6. 12.", "po 7. 12.", "út 8. 12.", "st 9. 12.", "čt 10. 12.", "pá 11. 12.", "so 12. 12.", "ne 13. 12.", "po 14. 12."];

const lastShown = () => shown(bot.telegram).at(-1)!;
const storedCart = async () => parse((await db.select().from(telegramChats))[0]?.cart);

describe("the cart message", () => {
  it("has a last row with the button that chooses the time, after the lines' buttons", async () => {
    await addToCart(bot.menu.kolac, 2);

    expect(shown(bot.telegram)).toEqual([
      { kind: "message", text: "🛒 Košík, celkem 70 Kč\n2× Makový koláč – 70 Kč", buttons: [["− Makový koláč", "+ Makový koláč"], [PICKUP]] },
    ]);
  });

  it("shows the chosen pickup in its second line, so that a cut cart keeps it, and keeps it for the next change", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "zítra");
    await press(bot.telegram, "9:00");

    await addToCart(bot.menu.rohlik, 3);

    const cart = shown(bot.telegram).filter((s) => s.text.startsWith("🛒"));
    expect(cart.map((s) => [s.kind, s.text])).toEqual([
      ["message", "🛒 Košík, celkem 70 Kč\n2× Makový koláč – 70 Kč"],
      ["edit", "🛒 Košík, celkem 70 Kč\nVyzvednutí: zítra v 9:00\n2× Makový koláč – 70 Kč"],
      ["edit", "🛒 Košík, celkem 83,50 Kč\nVyzvednutí: zítra v 9:00\n2× Makový koláč – 70 Kč\n3× Rohlík – 13,50 Kč"],
    ]);
  });
});

describe("the days", () => {
  it("are sent in a new message, one per row, the days on which the whole cart can be picked up", async () => {
    await addToCart(bot.menu.kolac, 2);

    await press(bot.telegram, PICKUP);

    expect(toasts(bot.telegram).at(-1)).toBeUndefined();
    expect(lastShown()).toEqual({ kind: "message", text: "Vyberte den vyzvednutí:", buttons: [["dnes"], ["zítra"], ...LATER_DAYS.map((day) => [day])] });
  });

  it("are only those where it fits: a cake needs four days, so the first day is the 6th", async () => {
    await addToCart(bot.menu.kolac, 2);
    await addToCart(bot.menu.dort, 1);

    await press(bot.telegram, PICKUP);

    expect(lastShown().buttons).toEqual(CAKE_DAYS.map((day) => [day]));
  });

  it("leave out a day where a run that is past its Cutoff is full: 6 pieces do not fit into today's 5, but fit tomorrow", async () => {
    await addToCart(bot.menu.rohlik, 6);

    await press(bot.telegram, PICKUP);

    expect(lastShown().buttons[0]).toEqual(["zítra"]);
    expect(lastShown().buttons.flat()).not.toContain("dnes");
  });

  it("are a sentence with no buttons when nothing can be picked up at once", async () => {
    await addToCart(bot.menu.chleb, 1);

    await press(bot.telegram, PICKUP);

    expect(lastShown()).toEqual({
      kind: "message",
      text: "V nejbližších 14 dnech nelze celý košík vyzvednout najednou. Zkuste prosím menší množství nebo výrobky rezervovat zvlášť.",
      buttons: [],
    });
  });

  it("are answered with the cart-is-empty toast and nothing else for an empty cart", async () => {
    await webhook(pressWithData("pickup"));

    expect(bot.telegram.calls.map((c) => c.method)).toEqual(["answerCallbackQuery"]);
    expect(toasts(bot.telegram)).toEqual(["🛒 Košík je prázdný."]);
  });

  it("are in the language of the Customer", async () => {
    await addToCart(bot.menu.kolac, 2, tom);

    await press(bot.telegram, "🕒 Reserve: choose a time", tom);

    expect(lastShown().text).toBe("Choose the pickup day:");
    expect(lastShown().buttons.slice(0, 2)).toEqual([["today"], ["tomorrow"]]);
  });
});

describe("the times of a day", () => {
  it("edit the message that was pressed: four in a row, the last row goes back to the days", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    const days = callsOf(bot.telegram, "sendMessage").at(-1)!.messageId;

    await press(bot.telegram, "zítra");

    const shownTimes = lastShown();
    expect(callsOf(bot.telegram, "editMessageText").at(-1)!.params.message_id).toBe(days);
    expect(shownTimes.text).toBe("zítra: vyberte čas vyzvednutí");
    expect(shownTimes.buttons).toHaveLength(13);
    expect(shownTimes.buttons[0]).toEqual(["9:00", "9:15", "9:30", "9:45"]);
    expect(shownTimes.buttons[11]).toEqual(["20:00", "20:15", "20:30", "20:45"]);
    expect(shownTimes.buttons[12]).toEqual(["← Jiný den"]);
  });

  it("start with the time that is not past yet, for today", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);

    await press(bot.telegram, "dnes");

    expect(lastShown().buttons[0]).toEqual(["10:00", "10:15", "10:30", "10:45"]);
  });

  it("go back to the days in the same message", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "zítra");

    await press(bot.telegram, "← Jiný den");

    expect(lastShown()).toMatchObject({ kind: "edit", text: "Vyberte den vyzvednutí:" });
    expect(lastShown().buttons[0]).toEqual(["dnes"]);
  });

  it("show the days again when the day has no time left", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    const pressToday = pressOf(bot.telegram, "dnes");
    setNow("2026-12-01T21:00:00+01:00");

    await webhook(pressToday);

    expect(lastShown()).toMatchObject({ kind: "edit", text: "Vyberte den vyzvednutí:" });
    expect(lastShown().buttons[0]).toEqual(["zítra"]);
  });
});

describe("the chosen time", () => {
  it("is kept in the cart, shown in the cart message and in the pressed message (with a button to change it), and the phone is asked for with a contact button", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "zítra");

    await press(bot.telegram, "9:00");

    expect((await storedCart()).carts[0].pickup).toEqual({ date: "2026-12-02", time: "09:00" });
    const edits = shown(bot.telegram).slice(-3);
    expect(edits[0]).toEqual({ kind: "edit", text: "🛒 Košík, celkem 70 Kč\nVyzvednutí: zítra v 9:00\n2× Makový koláč – 70 Kč", buttons: [["− Makový koláč", "+ Makový koláč"], [PICKUP]] });
    expect(edits[1]).toEqual({ kind: "edit", text: "Vyzvednutí: zítra v 9:00", buttons: [["Změnit čas"]] });
    expect(edits[2]).toEqual({
      kind: "message",
      text: "Rezervaci dokončíte sdílením telefonního čísla tlačítkem níže. Voláme jen tehdy, když se něco změní. Je to demo: číslo se uloží spolu s rezervací.",
      buttons: [],
    });
    expect(replyMarkups(bot.telegram)).toEqual([
      {
        text: edits[2].text,
        markup: { keyboard: [[{ text: "📱 Sdílet telefon a rezervovat", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
      },
    ]);
    expect(toasts(bot.telegram).slice(-3)).toEqual([undefined, undefined, undefined]);
  });

  it('"Změnit čas" shows the days again in that message, and a new time asks for the phone again', async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "zítra");
    await press(bot.telegram, "9:00");

    await press(bot.telegram, "Změnit čas");
    await press(bot.telegram, "dnes");
    await press(bot.telegram, "10:15");

    expect((await storedCart()).carts[0].pickup).toEqual({ date: "2026-12-01", time: "10:15" });
    expect(replyMarkups(bot.telegram)).toHaveLength(2);
    expect(shown(bot.telegram).filter((s) => s.text === "Vyzvednutí: dnes v 10:15")).toHaveLength(1);
  });

  it("is refused when it no longer fits: the toast says so, the days are shown again, nothing is stored and no phone is asked for", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "dnes");
    const stale = pressOf(bot.telegram, "10:15");
    setNow("2026-12-01T10:30:00+01:00");

    await webhook(stale);

    expect(toasts(bot.telegram).at(-1)).toBe("V tento čas už to nelze, vyberte prosím jiný.");
    expect(lastShown()).toMatchObject({ kind: "edit", text: "Vyberte den vyzvednutí:" });
    expect(lastShown().buttons[0]).toEqual(["dnes"]);
    expect((await storedCart()).carts[0].pickup).toBeNull();
    expect(replyMarkups(bot.telegram)).toEqual([]);
  });

  it("is refused for a cart that is empty, with the toast only", async () => {
    await webhook(pressWithData("time:2026-12-02:0900"));

    expect(bot.telegram.calls.map((c) => c.method)).toEqual(["answerCallbackQuery"]);
    expect(toasts(bot.telegram)).toEqual(["🛒 Košík je prázdný."]);
  });

  it("is refused when the cart has changed to something that does not fit at that time (checked under the lock)", async () => {
    await addToCart(bot.menu.kolac, 2);
    await press(bot.telegram, PICKUP);
    await press(bot.telegram, "dnes");
    const chosen = pressOf(bot.telegram, "10:15");
    await addToCart(bot.menu.rohlik, 6);

    await webhook(chosen);

    expect(toasts(bot.telegram).at(-1)).toBe("V tento čas už to nelze, vyberte prosím jiný.");
    expect((await storedCart()).carts[0].pickup).toBeNull();
    expect(lastShown().buttons[0]).toEqual(["zítra"]);
  });
});

describe("the data of the buttons that a modified client could send", () => {
  it.each([
    "pickup:1",
    "days:x",
    "day",
    "day:",
    "day:2026-12-1",
    "day:2026-12-01:0900",
    "day:2026-12-01 ",
    "day:20261201",
    "time",
    "time:2026-12-01",
    "time:2026-12-01:900",
    "time:2026-12-01:09:00",
    "time:2026-12-01:2400",
    "time:2026-12-01:0960",
    "time:2026-12-01:0900:1",
    "time:2026-12-01:+900",
    "cancel",
    "cancel:",
    "cancel:12345678-1234-1234-1234-123456789012:1",
    "cancel:12345678-1234-1234-1234-12345678901",
    "cancel:12345678-1234-1234-1234-12345678901G",
    "cancel:12345678-1234-1234-1234-12345678901A",
    "cancel:__proto__",
  ])("%s is expired: the toast, no change", async (data) => {
    await addToCart(bot.menu.kolac, 2);
    const before = bot.telegram.calls.length;

    await webhook(pressWithData(data));

    expect(bot.telegram.calls.slice(before).map((c) => c.method)).toEqual(["answerCallbackQuery"]);
    expect(toasts(bot.telegram).at(-1)).toBe("Toto tlačítko už neplatí.");
    expect((await storedCart()).carts[0].pickup).toBeNull();
  });

  it.each(["day:2026-99-99", "day:0000-00-00"])("%s ends in the days, never in an error", async (data) => {
    await addToCart(bot.menu.kolac, 2);

    const response = await webhook(pressWithData(data));

    expect(response.status).toBe(200);
    expect(lastShown().text).toBe("Vyberte den vyzvednutí:");
    expect(lastShown().buttons[0]).toEqual(["dnes"]);
  });

  it("time:2026-99-99:0900 is the toast and the days again, and nothing is stored", async () => {
    await addToCart(bot.menu.kolac, 2);

    const response = await webhook(pressWithData("time:2026-99-99:0900"));

    expect(response.status).toBe(200);
    expect(toasts(bot.telegram).at(-1)).toBe("V tento čas už to nelze, vyberte prosím jiný.");
    expect(lastShown().text).toBe("Vyberte den vyzvednutí:");
    expect((await storedCart()).carts[0].pickup).toBeNull();
  });
});
