import { asc, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { reservationItems, reservations, telegramChats } from "@/db/schema";
import { TelegramError } from "@/lib/telegram";
import { createReservation } from "@/reservations/service";
import { answer, scripted } from "../../tests/support/assistant";
import { decodeQr } from "../../tests/support/qr";
import {
  addToCart,
  callsOf,
  insertProduct,
  jana,
  type Person,
  press,
  pressOf,
  recordedFrom,
  removeProduct,
  replyMarkups,
  say,
  setUpBot,
  shareContact,
  shown,
  toasts,
  tom,
  type Update,
  webhook,
  withoutTable,
} from "../../tests/support/telegram";

const db = getDb();
const bot = setUpBot();

/** Where the Customer is: a cart, a day and a time chosen, and the contact button on the screen. */
type Where = { who?: Person; lines?: [productId: number, quantity: number][]; day?: string; time?: string; open?: string };

async function readyToShare({ who = jana, lines, day = "zítra", time = "9:00", open = "🕒 Rezervovat: vybrat čas" }: Where = {}): Promise<void> {
  for (const [productId, quantity] of lines ?? [[bot.menu.kolac, 2]]) await addToCart(productId, quantity, who);
  await press(bot.telegram, open, who);
  await press(bot.telegram, day, who);
  await press(bot.telegram, time, who);
}

const stored = () => db.select().from(reservations).orderBy(asc(reservations.id));
const itemsOf = (reservationId: number) =>
  db.select({ productId: reservationItems.productId, quantity: reservationItems.quantity, unitPriceMinor: reservationItems.unitPriceMinor }).from(reservationItems).where(eq(reservationItems.reservationId, reservationId));
const chatRow = async () => (await db.select().from(telegramChats))[0];

const lastShown = () => shown(bot.telegram).at(-1)!;
const photos = () => callsOf(bot.telegram, "sendPhoto");
const CODE = /R-\d{4}/;

afterEach(() => vi.restoreAllMocks());

describe("the contact that finishes the Reservation", () => {
  it("creates the Reservation of the Telegram account through the service, and confirms it", async () => {
    await readyToShare();

    const response = await webhook(shareContact());

    expect(response.status).toBe(200);
    const [row] = await stored();
    expect(row).toMatchObject({
      channel: "telegram",
      telegramUserId: jana.id,
      status: "confirmed",
      customerName: "Jana Nováková",
      customerPhone: "+420602123456",
      pickupDate: "2026-12-02",
      pickupTime: "09:00",
      note: null,
    });
    expect(await itemsOf(row.id)).toEqual([{ productId: bot.menu.kolac, quantity: 2, unitPriceMinor: 3500 }]);
    expect(await stored()).toHaveLength(1);
  });

  it("thanks the Customer and takes the contact keyboard away, then sends the QR code as a photo with the code, the pickup, the total and the lines, and a button to cancel", async () => {
    await readyToShare();

    await webhook(shareContact());

    const [row] = await stored();
    const [thanks, photo] = shown(bot.telegram).slice(-2);
    expect(thanks).toEqual({ kind: "message", text: `Děkujeme, rezervace ${row.pickupCode} je potvrzená.`, buttons: [] });
    expect(replyMarkups(bot.telegram).at(-1)).toEqual({ text: `Děkujeme, rezervace ${row.pickupCode} je potvrzená.`, markup: { remove_keyboard: true } });
    expect(photo).toEqual({
      kind: "photo",
      text: `Rezervace ${row.pickupCode}\nVyzvednutí: zítra v 9:00\nCelkem 70 Kč\nUkažte QR kód nebo kód na pultu.\n\n2× Makový koláč – 70 Kč`,
      buttons: [["Zrušit"]],
    });
    expect(photos()[0].params.reply_markup).toEqual({ inline_keyboard: [[{ text: "Zrušit", callback_data: `cancel:${row.accessToken}` }]] });
    expect(`cancel:${row.accessToken}`).toHaveLength(43);
  });

  it("sends a QR code that reads back as the Pickup Code of the caption and of the Reservation", async () => {
    await readyToShare();

    await webhook(shareContact());

    const [row] = await stored();
    const [call] = photos();
    expect(row.pickupCode).toMatch(CODE);
    expect(String(call.params.caption)).toContain(row.pickupCode);
    expect(await decodeQr(Buffer.from(call.params.photo as Uint8Array))).toBe(row.pickupCode);
  });

  it("empties the cart, deletes the cart message, and the next + starts a new cart message", async () => {
    await readyToShare();
    const cartMessage = callsOf(bot.telegram, "sendMessage")[0].messageId;

    await webhook(shareContact());

    expect(callsOf(bot.telegram, "deleteMessage").map((c) => c.params.message_id)).toEqual([cartMessage]);
    expect(await chatRow()).toMatchObject({ cart: null, cartMessageId: null });

    await addToCart(bot.menu.rohlik, 1);

    expect(lastShown()).toMatchObject({ kind: "message", text: "🛒 Košík, celkem 4,50 Kč\n1× Rohlík – 4,50 Kč" });
  });

  it("says that a Reservation over the limit waits for the bakery's call", async () => {
    await readyToShare({ lines: [[bot.menu.kolac, 15]] });

    await webhook(shareContact());

    const [row] = await stored();
    expect(row.status).toBe("pending");
    expect(shown(bot.telegram).slice(-2)[0].text).toBe(`Děkujeme. Rezervace ${row.pickupCode} čeká na potvrzení: pekárna vám zavolá.`);
    expect(photos()).toHaveLength(1);
  });

  it("is asked for every time: nothing about the phone is remembered", async () => {
    await readyToShare();
    await webhook(shareContact());

    await readyToShare();

    expect(replyMarkups(bot.telegram).filter((m) => "keyboard" in (m.markup as object))).toHaveLength(2);
  });

  it("never lets the phone, the name or the contact reach the model", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));
    await readyToShare();
    await webhook(shareContact());

    await say("děkuji");

    const everything = JSON.stringify(model.calls);
    expect(model.calls).toHaveLength(1);
    expect(everything).not.toContain("602123456");
    expect(everything).not.toContain("Nováková");
    expect(everything).not.toContain("Jana");
  });
});

describe("whose contact it is", () => {
  const ASK_AGAIN = "Přijímám jen vaše vlastní číslo. Použijte prosím tlačítko níže, ne přeposlaný nebo cizí kontakt.";

  it.each<[name: string, edit: (u: Update) => void, accepted: boolean]>([
    ["the sender's own", () => {}, true],
    ["someone else's", (u) => (u.message.contact.user_id = 1000000099), false],
    ["one with no user_id", (u) => delete u.message.contact.user_id, false],
    ["one with a user_id that is not a number", (u) => (u.message.contact.user_id = "1000000001"), false],
    ["one with no phone number", (u) => delete u.message.contact.phone_number, false],
    ["one with a phone number that is not text", (u) => (u.message.contact.phone_number = 602123456), false],
    ["the sender's own, forwarded (forward_origin)", (u) => (u.message.forward_origin = { type: "user", sender_user: { id: 1000000001, is_bot: false, first_name: "Jana" }, date: 1796115000 }), false],
    ["the sender's own, forwarded (the legacy forward_date)", (u) => ((u.message.forward_date = 1796115000), (u.message.forward_from = { id: 1000000001, is_bot: false, first_name: "Jana" })), false],
    ["the sender's own, forwarded (only the legacy forward_sender_name)", (u) => (u.message.forward_sender_name = "Jana"), false],
    ["someone else's, forwarded", (u) => (u.message.contact.user_id = 1000000099), false],
  ])("%s is %s", async (_name, edit, accepted) => {
    await readyToShare();
    const before = await chatRow();
    const update = shareContact(jana, edit);

    await webhook(update);

    expect(await stored()).toHaveLength(accepted ? 1 : 0);
    if (accepted) return;
    expect(lastShown()).toEqual({ kind: "message", text: ASK_AGAIN, buttons: [] });
    expect(replyMarkups(bot.telegram).at(-1)).toEqual({
      text: ASK_AGAIN,
      markup: { keyboard: [[{ text: "📱 Sdílet telefon a rezervovat", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
    });
    expect(await chatRow()).toEqual(before);
    expect(photos()).toEqual([]);
  });

  it("does not accept the recorded contact of someone else, forwarded or not", async () => {
    await readyToShare();

    await webhook(recordedFrom("contact-other", jana));
    await webhook(recordedFrom("contact-forwarded", jana));

    expect(await stored()).toEqual([]);
    expect(shown(bot.telegram).slice(-2).map((s) => s.text)).toEqual([ASK_AGAIN, ASK_AGAIN]);
  });
});

describe("the phone number and the name", () => {
  it.each([
    ["420602123456", "+420602123456"],
    ["84912345678", "+84912345678"],
    ["+420602123456", "+420602123456"],
    ["+84 912 345 678", "+84912345678"],
  ])("%s is stored as %s: from Telegram it is always international", async (given, expected) => {
    await readyToShare();

    await webhook(shareContact(jana, (u) => (u.message.contact.phone_number = given)));

    expect((await stored()).map((r) => r.customerPhone)).toEqual([expected]);
  });

  it.each<[name: string, edit: (u: Update) => void, expected: string]>([
    ["first and last name", () => {}, "Jana Nováková"],
    ["a first name only", (u) => delete u.message.from.last_name, "Jana"],
    ["spaces around", (u) => ((u.message.from.first_name = "  Jana "), (u.message.from.last_name = " Nováková  ")), "Jana Nováková"],
    ["no name", (u) => ((u.message.from.first_name = "  "), delete u.message.from.last_name), "Telegram"],
    ["a name of 150 characters", (u) => (u.message.from.first_name = "Ž".repeat(150)), `${"Ž".repeat(99)}…`],
    ["an emoji at the cut", (u) => ((u.message.from.first_name = `${"x".repeat(98)}😀😀`), delete u.message.from.last_name), `${"x".repeat(98)}…`],
  ])("the name is from %s", async (_name, edit, expected) => {
    await readyToShare();

    await webhook(shareContact(jana, edit));

    expect((await stored()).map((r) => r.customerName)).toEqual([expected]);
  });

  it("a number that cannot be one is told so, nothing is created and the cart stays", async () => {
    await readyToShare();
    const before = await chatRow();

    await webhook(shareContact(jana, (u) => (u.message.contact.phone_number = "x")));

    expect(await stored()).toEqual([]);
    expect(lastShown().text).toBe("Toto telefonní číslo nelze použít.");
    expect(replyMarkups(bot.telegram).at(-1)?.markup).toEqual({ remove_keyboard: true });
    expect(await chatRow()).toEqual(before);
  });
});

describe("when the cart is not ready", () => {
  it("says the cart is empty, and takes the keyboard away, when there is nothing in it", async () => {
    await webhook(shareContact());

    expect(await stored()).toEqual([]);
    expect(lastShown()).toEqual({ kind: "message", text: "🛒 Košík je prázdný.", buttons: [] });
    expect(replyMarkups(bot.telegram)).toEqual([{ text: "🛒 Košík je prázdný.", markup: { remove_keyboard: true } }]);
  });

  it("offers the days when no time was chosen", async () => {
    await addToCart(bot.menu.kolac, 2);

    await webhook(shareContact());

    expect(await stored()).toEqual([]);
    expect(lastShown().text).toBe("Vyberte den vyzvednutí:");
    expect(lastShown().buttons[0]).toEqual(["dnes"]);
  });

  it("asks for another time when the last pieces went to someone else in the meantime, with the days that still fit", async () => {
    await readyToShare({ day: "dnes", time: "10:00" });
    // Four of the five pieces that a run past its Cutoff gives are taken by the website.
    await createReservation(db, {
      channel: "web",
      name: "Karel",
      phone: "+420777111222",
      note: "",
      lines: [{ productId: bot.menu.kolac, quantity: 4 }],
      pickup: { date: "2026-12-01", time: "10:00" },
    });

    await webhook(shareContact());

    expect(await stored()).toHaveLength(1);
    expect(lastShown().text).toBe("Mezitím si někdo rezervoval poslední kusy nebo už čas neplatí. Vyberte prosím jiný čas.");
    expect(lastShown().buttons[0]).toEqual(["zítra"]);
    expect(photos()).toEqual([]);
    expect(JSON.parse((await chatRow()).cart!).c[0].p).toEqual(["2026-12-01", "10:00"]);
  });

  it("sends the Customer to the phone for a Reservation that is too big, and creates nothing", async () => {
    await readyToShare({ lines: [[bot.menu.kolac, 80]] });
    const before = await chatRow();

    await webhook(shareContact());

    expect(await stored()).toEqual([]);
    expect(lastShown().text).toBe("Tak velkou rezervaci vyřizujeme po telefonu. Zavolejte nám na +420 700 000 000.");
    expect(replyMarkups(bot.telegram).at(-1)?.markup).toEqual({ remove_keyboard: true });
    expect(await chatRow()).toEqual(before);
  });

  it("sends the cart again, without the Product that has left the menu, and never gives the Customer fewer Products than they saw", async () => {
    const gone = await insertProduct(db, { slug: "temp-kolacek", name: "Dočasný koláček", priceMinor: 2000 });
    await readyToShare({ lines: [[bot.menu.kolac, 2], [gone, 1]] });
    await removeProduct(db, "temp-kolacek");

    await webhook(shareContact());

    expect(await stored()).toEqual([]);
    expect(shown(bot.telegram).slice(-2)).toEqual([
      { kind: "message", text: "🛒 Košík, celkem 70 Kč\nVyzvednutí: zítra v 9:00\n2× Makový koláč – 70 Kč", buttons: [["− Makový koláč", "+ Makový koláč"], ["🕒 Rezervovat: vybrat čas"]] },
      { kind: "message", text: "Nabídka se mezitím změnila, zkontrolujte prosím košík.", buttons: [] },
    ]);
    expect(replyMarkups(bot.telegram).at(-1)?.markup).toEqual({ remove_keyboard: true });
  });
});

describe("the same contact twice", () => {
  it("makes one Reservation when the same update comes twice", async () => {
    await readyToShare();
    const update = shareContact();

    await webhook(update);
    await webhook(update);

    expect(await stored()).toHaveLength(1);
    expect(photos()).toHaveLength(1);
  });

  it("makes one Reservation when two contacts come at the same moment, and the other finds the cart empty", async () => {
    await readyToShare();

    const responses = await Promise.all([webhook(shareContact()), webhook(shareContact())]);

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(await stored()).toHaveLength(1);
    expect(photos()).toHaveLength(1);
    expect(shown(bot.telegram).filter((s) => s.text === "🛒 Košík je prázdný.")).toHaveLength(1);
  });
});

describe("when Telegram refuses what the Reservation needs to say", () => {
  it("sends the code in a text message with the button when the photo is refused, so the Customer has it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 400, "Bad Request: IMAGE_PROCESS_FAILED"));

    await webhook(shareContact());

    const [row] = await stored();
    expect(row.status).toBe("confirmed");
    expect(lastShown()).toEqual({
      kind: "message",
      text: `Rezervace ${row.pickupCode}\nVyzvednutí: zítra v 9:00\nCelkem 70 Kč\nUkažte QR kód nebo kód na pultu.\n\n2× Makový koláč – 70 Kč`,
      buttons: [["Zrušit"]],
    });
    expect(callsOf(bot.telegram, "deleteMessage")).toHaveLength(1);
  });

  it("writes nothing more to a Customer who has blocked the bot (403), and the Reservation stays", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 403, "Forbidden: bot was blocked by the user"));

    const response = await webhook(shareContact());

    expect(response.status).toBe(200);
    expect(await stored()).toHaveLength(1);
    expect(shown(bot.telegram).filter((s) => s.kind === "message" && s.text.startsWith("Rezervace"))).toEqual([]);
  });

  it("when the photo and the text after it are both refused, still sends the code as a last plain text with the button, and never says that something went wrong", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 400, "Bad Request: IMAGE_PROCESS_FAILED"));
    // The thanks goes through; the text that replaces the photo is refused.
    bot.telegram.failNext("sendMessage", new TelegramError("sendMessage", 500, "Internal Server Error"), 1);

    const response = await webhook(shareContact());

    const [row] = await stored();
    expect(response.status).toBe(200);
    expect(lastShown()).toEqual({ kind: "message", text: `Rezervace ${row.pickupCode}\nUkažte QR kód nebo kód na pultu.`, buttons: [["Zrušit"]] });
    expect(shown(bot.telegram).map((s) => s.text)).not.toContain("Něco se nepovedlo. Zkuste to prosím znovu.");
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("sendMessage: 500"));

    await press(bot.telegram, "Zrušit");

    expect((await stored())[0].status).toBe("cancelled");
  });

  it("when the Reservation cannot be read back, still sends the code as a plain text with the button", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    const thanks = bot.telegram.holdNext("sendMessage");
    const before = callsOf(bot.telegram, "sendMessage").length;

    const handling = webhook(shareContact());
    await vi.waitFor(() => expect(callsOf(bot.telegram, "sendMessage")).toHaveLength(before + 1));
    // The Reservation is made; its table goes away while the thanks is still on its way.
    const response = await withoutTable(db, "reservations", async () => {
      thanks.release();
      return handling;
    });

    const [row] = await stored();
    expect(response.status).toBe(200);
    expect(photos()).toEqual([]);
    expect(lastShown()).toEqual({ kind: "message", text: `Rezervace ${row.pickupCode}\nUkažte QR kód nebo kód na pultu.`, buttons: [["Zrušit"]] });
    expect(shown(bot.telegram).map((s) => s.text)).not.toContain("Něco se nepovedlo. Zkuste to prosím znovu.");
  });

  it("writes nothing at all to a Customer who has blocked the bot after the refusal: no last-chance text either", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 403, "Forbidden: bot was blocked by the user"));

    await webhook(shareContact());

    const calls = bot.telegram.calls;
    const refused = calls.findIndex((c) => c.method === "sendPhoto");
    expect(calls.slice(refused + 1).filter((c) => c.method === "sendMessage" || c.method === "sendPhoto")).toEqual([]);
  });

  it("goes on with the code when the thanks cannot be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendMessage", new TelegramError("sendMessage", 500, "Internal Server Error"));

    await webhook(shareContact());

    expect(await stored()).toHaveLength(1);
    expect(photos()).toHaveLength(1);
  });
});

describe("cancelling from the chat", () => {
  it('"Zrušit" cancels the Reservation, takes the buttons off the message and says so; its pieces are for sale again', async () => {
    await readyToShare();
    await webhook(shareContact());
    const [row] = await stored();

    const response = await press(bot.telegram, "Zrušit");

    expect(response.status).toBe(200);
    expect((await stored())[0]).toMatchObject({ status: "cancelled" });
    const photo = photos()[0];
    expect(callsOf(bot.telegram, "editMessageReplyMarkup").map((c) => [c.params.message_id, c.params.reply_markup])).toEqual([[photo.messageId, { inline_keyboard: [] }]]);
    expect(lastShown()).toEqual({ kind: "message", text: `Rezervace ${row.pickupCode} je zrušená. Výrobky se vracejí do prodeje.`, buttons: [] });
    expect(toasts(bot.telegram).at(-1)).toBeUndefined();
  });

  it("a second press only says that it cannot be cancelled any more", async () => {
    await readyToShare();
    await webhook(shareContact());
    await press(bot.telegram, "Zrušit");
    const messages = shown(bot.telegram).length;

    await press(bot.telegram, "Zrušit");

    expect(toasts(bot.telegram).at(-1)).toBe("Tuto rezervaci už nelze zrušit.");
    expect(shown(bot.telegram)).toHaveLength(messages);
    expect((await stored())[0].status).toBe("cancelled");
  });

  it("also works from the text message that carried the code", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await readyToShare();
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 400, "Bad Request: wrong file"));
    await webhook(shareContact());

    await press(bot.telegram, "Zrušit");

    expect((await stored())[0].status).toBe("cancelled");
  });

  it("a button of a Reservation that does not exist is answered as one that cannot be cancelled", async () => {
    await readyToShare();
    await webhook(shareContact());
    const forged = pressOf(bot.telegram, "Zrušit");
    forged.callback_query.data = "cancel:12345678-1234-4234-8234-123456789012";

    await webhook(forged);

    expect(toasts(bot.telegram).at(-1)).toBe("Tuto rezervaci už nelze zrušit.");
    expect((await stored())[0].status).toBe("confirmed");
  });
});

describe("in English", () => {
  it("speaks English the whole way, from the button to the cancelled Reservation", async () => {
    await readyToShare({ who: tom, open: "🕒 Reserve: choose a time", day: "tomorrow", time: "9:00" });
    await webhook(shareContact(tom));

    const [row] = await stored();
    expect(row).toMatchObject({ telegramUserId: tom.id, channel: "telegram" });
    expect(replyMarkups(bot.telegram)[0].text).toContain("Share your phone number");
    expect(shown(bot.telegram).slice(-2)).toEqual([
      { kind: "message", text: `Thank you, reservation ${row.pickupCode} is confirmed.`, buttons: [] },
      {
        kind: "photo",
        text: `Reservation ${row.pickupCode}\nPickup: tomorrow at 9:00\nTotal CZK 70\nShow the QR code or the code at the counter.\n\n2× Poppy seed tart – CZK 70`,
        buttons: [["Cancel"]],
      },
    ]);

    await press(bot.telegram, "Cancel", tom);

    expect(lastShown().text).toBe(`Reservation ${row.pickupCode} is cancelled. The products go back on sale.`);
  });
});
