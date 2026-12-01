import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, vi } from "vitest";
import { POST } from "../../src/app/api/telegram/webhook/route";
import { eq, sql } from "drizzle-orm";
import { getDb, type Database } from "../../src/db/client";
import { categories, products, rateLimitHits, reservations, standardSchedule, telegramChats, telegramUpdates } from "../../src/db/schema";
import { resetClock, setNow } from "../../src/lib/clock";
import type { FakeModel } from "../../src/lib/model";
import { overrideServices, resetServices } from "../../src/lib/services";
import { createFakeTelegram, type FakeCall, type FakeTelegram } from "../../src/lib/telegram-fake";
import { scripted } from "./assistant";

/**
 * Helpers for the Telegram bot's tests. The seam is the webhook route: `webhook(update)` feeds an update into it, the
 * way Telegram does, and the tests read what the bot did from the calls that the fake Bot API client recorded.
 * `tests/recorded/telegram/` holds updates in the exact shape the Bot API sends them.
 */

/** The secret the tests register: `TELEGRAM_WEBHOOK_SECRET` is stubbed to it. */
export const WEBHOOK_SECRET = "test-webhook-secret_0123456789-ABC";
export const SECRET_HEADER = "x-telegram-bot-api-secret-token";
/** The public address the photos are served from in the tests. */
export const PUBLIC_URL = "https://bakery8.test";

/** A person of the recorded updates: they have a name and a username, so the privacy tests mean something. */
export type Person = { id: number; language_code?: string };
/** Czech, the first chat. */
export const jana: Person = { id: 1000000001, language_code: "cs" };
/** A second chat, in English. */
export const tom: Person = { id: 1000000002, language_code: "en" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Update = Record<string, any>;

let lastUpdateId = 800_000_000;

/** A recorded update with a fresh `update_id`; `edit` changes the copy. */
export function recorded(name: string, edit?: (update: Update) => void): Update {
  const file = path.join(process.cwd(), "tests", "recorded", "telegram", `${name}.json`);
  const update = JSON.parse(readFileSync(file, "utf8")) as Update;
  update.update_id = ++lastUpdateId;
  edit?.(update);
  return update;
}

/** Makes the update come from this person, in their private chat (the recorded people are Jana Nováková). */
function from(update: Update, who: Person): void {
  const message = update.message ?? update.callback_query?.message;
  for (const place of [update.message, update.callback_query]) {
    if (place?.from) {
      place.from.id = who.id;
      if (who.language_code === undefined) delete place.from.language_code;
      else place.from.language_code = who.language_code;
    }
  }
  if (message?.chat?.type === "private") message.chat.id = who.id;
}

/** A text message typed by this person. */
export function textFrom(text: string, who: Person = jana): Update {
  return recorded("text", (u) => {
    u.message.text = text;
    from(u, who);
  });
}

/** A recorded update that comes from this person. */
export function recordedFrom(name: string, who: Person, edit?: (update: Update) => void): Update {
  return recorded(name, (u) => {
    from(u, who);
    edit?.(u);
  });
}

/**
 * The person shares a contact: the recorded one is their own, with the number +420602123456 (the sender's id is the
 * contact's `user_id`). `edit` changes the update, say to make the contact someone else's or a forwarded one.
 */
export function shareContact(who: Person = jana, edit?: (update: Update) => void): Update {
  return recordedFrom("contact", who, (u) => {
    u.message.contact.user_id = who.id;
    edit?.(u);
  });
}

/** What `webhook` fed in this test: the chats, the messages that presses came from, and the ids of the presses. */
const fed = { chats: new Set<number>(), messages: new Set<string>(), callbacks: new Set<string>() };

const messageKey = (chatId: unknown, messageId: unknown) => `${String(chatId)}:${String(messageId)}`;

function recordFed(update: unknown): void {
  const { message, callback_query: press } = (update ?? {}) as Update;
  const chatId = (message ?? press?.message)?.chat?.id;
  if (typeof chatId === "number") fed.chats.add(chatId);
  if (typeof press?.id === "string") fed.callbacks.add(press.id);
  if (press?.message?.message_id !== undefined) fed.messages.add(messageKey(chatId, press.message.message_id));
}

/** Feeds one update into the webhook handler with the right secret (or the one given). */
export function webhook(
  update: unknown,
  { secret = WEBHOOK_SECRET as string | null, body }: { secret?: string | null; body?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  try {
    recordFed(body === undefined ? update : JSON.parse(body));
  } catch {
    // A body that is not JSON feeds nothing.
  }
  if (secret !== null) headers[SECRET_HEADER] = secret;
  return POST(
    new NextRequest("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers,
      body: body ?? JSON.stringify(update),
    }),
  );
}

let lastFileId = 0;

/**
 * A voice message from this person. The clip is what the fake Bot API serves for the message's `file_id`; `duration` and
 * `fileSize` are what the message claims (the real length of the clip is another matter: the bot must not trust them).
 */
export function voiceFrom(
  fake: FakeTelegram,
  bytes: Uint8Array,
  who: Person = jana,
  { duration = 3, fileSize = bytes.length }: { duration?: number; fileSize?: number | null } = {},
): Update {
  const fileId = `voice-file-${++lastFileId}`;
  fake.files.set(fileId, bytes);
  return recordedFrom("voice", who, (u) => {
    u.message.voice.file_id = fileId;
    u.message.voice.duration = duration;
    if (fileSize === null) delete u.message.voice.file_size;
    else u.message.voice.file_size = fileSize;
  });
}

/** The person types this text. */
export function say(text: string, who: Person = jana): Promise<Response> {
  return webhook(textFrom(text, who));
}

/** A call that sent or changed something the Customer reads, in the form the tests compare. */
export type Shown = {
  /** "message", "photo" or "edit". */
  kind: "message" | "photo" | "edit";
  /** The text, or a photo's caption, with non-breaking spaces made plain. */
  text: string;
  /** The texts of the buttons, row by row. */
  buttons: string[][];
};

/** Prices are formatted with non-breaking spaces; tests compare plain ones. */
export function plain(text: string): string {
  return text.replace(/[  ]/g, " ");
}

/** An inline keyboard; a message with a reply keyboard or its removal has none. */
type Markup = { inline_keyboard?: { text: string; callback_data: string }[][] } | undefined;

const KINDS = { sendMessage: "message", sendPhoto: "photo", editMessageText: "edit" } as const;

/** What the bot showed, in order: messages, photos and edits (not the toasts). */
export function shown(fake: FakeTelegram): Shown[] {
  return fake.calls
    .filter((call) => call.method in KINDS)
    .map((call) => {
      const p = call.params as { text?: string; caption?: string; reply_markup?: Markup };
      return {
        kind: KINDS[call.method as keyof typeof KINDS],
        text: plain(p.text ?? p.caption ?? ""),
        buttons: (p.reply_markup?.inline_keyboard ?? []).map((row) => row.map((b) => plain(b.text))),
      };
    });
}

/** The toasts of `answerCallbackQuery`, in order (undefined: answered without a text). */
export function toasts(fake: FakeTelegram): (string | undefined)[] {
  return fake.calls.filter((c) => c.method === "answerCallbackQuery").map((c) => (c.params.text === undefined ? undefined : plain(String(c.params.text))));
}

/** The calls of one method. */
export function callsOf(fake: FakeTelegram, method: FakeCall["method"]): FakeCall[] {
  return fake.calls.filter((call) => call.method === method);
}

/** The messages that were sent with a reply keyboard (the contact button) or with its removal. */
export function replyMarkups(fake: FakeTelegram): { text: string; markup: unknown }[] {
  return fake.calls
    .filter((call) => call.method === "sendMessage")
    .map((call) => ({ text: plain(String(call.params.text)), markup: call.params.reply_markup }))
    .filter(({ markup }) => markup !== undefined && !("inline_keyboard" in (markup as object)));
}

/** The ids of the messages `sendMessage` and `sendPhoto` sent. */
export function sentIds(fake: FakeTelegram): number[] {
  return fake.calls.flatMap((c) => (c.messageId === undefined ? [] : [c.messageId]));
}

/**
 * The press of "the button whose text is ...": the update a client sends when the Customer taps the button that the
 * fake recorded, in the message that carried it. The latest such button wins; `which: "first"` takes the earliest.
 */
export function pressOf(
  fake: FakeTelegram,
  buttonText: string,
  who: Person = jana,
  { which = "last" }: { which?: "first" | "last" } = {},
): Update {
  const candidates = fake.calls.flatMap((call) => {
    const markup = (call.params as { reply_markup?: Markup }).reply_markup;
    const button = markup?.inline_keyboard?.flat().find((b) => plain(b.text) === buttonText);
    if (!button) return [];
    const messageId = call.messageId ?? (call.params.message_id as number);
    const p = call.params as { text?: string; caption?: string };
    return [{ messageId, button, markup, text: p.text ?? p.caption ?? "", photo: call.method === "sendPhoto" }];
  });
  const found = which === "first" ? candidates[0] : candidates.at(-1);
  if (!found) throw new Error(`No button "${buttonText}" was shown: ${JSON.stringify(shown(fake).flatMap((s) => s.buttons.flat()))}`);

  return recordedFrom("press", who, (u) => {
    u.callback_query.id = `q${u.update_id}`;
    u.callback_query.data = found.button.callback_data;
    const message = u.callback_query.message;
    message.message_id = found.messageId;
    message.reply_markup = found.markup;
    delete message.text;
    if (found.photo) message.caption = found.text;
    else message.text = found.text;
  });
}

/** The person taps the button whose text is ... */
export function press(fake: FakeTelegram, buttonText: string, who: Person = jana, options?: { which?: "first" | "last" }): Promise<Response> {
  return webhook(pressOf(fake, buttonText, who, options));
}

/** A press with any callback data on a message of the chat (what a modified client could send). */
export function pressWithData(data: string, who: Person = jana): Update {
  return recordedFrom("press", who, (u) => {
    u.callback_query.id = `q${u.update_id}`;
    u.callback_query.data = data;
  });
}

/** The person puts pieces of a Product into the cart (the same press as a "+" button of a card). */
export function addToCart(productId: number, quantity: number, who: Person = jana): Promise<Response> {
  return webhook(pressWithData(`add:${productId}:${quantity}`, who));
}

/** Lets the event loop run until `done()` is true (a held call being recorded, say). */
export async function until(done: () => boolean, what = "the condition"): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** The ids of the Products that `insertMenu` made. */
export type Menu = { rohlik: number; kolac: number; snek: number; chleb: number; dort: number };

/**
 * A small menu, as the tests of the bot need it: three categories (Pečivo, Chleby, Dorty), Rohlík 4,50 Kč (photo),
 * Makový koláč 35 Kč (photo, English texts), Skořicový šnek 42 Kč (no photo), Žitný chléb (no Bake Run: it cannot be
 * reserved) and a cake that is made to order (its Cutoff is four days ahead). The others bake every day at 06:00
 * with a Cutoff 12 hours before and 10 pieces of Counter Stock.
 */
export async function insertMenu(db: Database): Promise<Menu> {
  const [pecivo, chleby, dorty] = await db
    .insert(categories)
    .values([
      { slug: "pecivo", name: { cs: "Pečivo", en: "Pastry" }, sortOrder: 1 },
      { slug: "chleby", name: { cs: "Chleby", en: "Bread" }, sortOrder: 2 },
      { slug: "dorty", name: { cs: "Dorty", en: "Cakes" }, sortOrder: 3 },
    ])
    .returning();
  const [rohlik, kolac, snek, chleb, dort] = await db
    .insert(products)
    .values([
      {
        categoryId: pecivo.id,
        slug: "rohlik",
        name: { cs: "Rohlík", en: "Roll" },
        description: { cs: "Půlměsíc.", en: "A crescent." },
        priceMinor: 450,
        photo: "/products/rohlik.webp",
        sortOrder: 1,
      },
      {
        categoryId: pecivo.id,
        slug: "makovy-kolac",
        name: { cs: "Makový koláč", en: "Poppy seed tart" },
        description: { cs: "Kulatý koláč s mákem.", en: "A round tart with poppy seeds." },
        priceMinor: 3500,
        photo: "/products/makovy-kolac.webp",
        sortOrder: 2,
        searchDescriptors: { cs: ["koláč s mákem"] },
      },
      {
        categoryId: pecivo.id,
        slug: "skoricovy-snek",
        name: { cs: "Skořicový šnek" },
        description: { cs: "Spirála." },
        priceMinor: 4200,
        photo: null,
        sortOrder: 3,
      },
      {
        categoryId: chleby.id,
        slug: "zitny-chleb",
        name: { cs: "Žitný chléb", en: "Rye bread" },
        description: { cs: "Kváskový." },
        priceMinor: 6500,
        photo: "/products/zitny-chleb.webp",
        sortOrder: 1,
      },
      {
        categoryId: dorty.id,
        slug: "dort-cokoladovy",
        name: { cs: "Čokoládový dort", en: "Chocolate cake" },
        description: { cs: "Dort na objednávku." },
        priceMinor: 45000,
        photo: "/products/dort-cokoladovy.webp",
        madeToOrder: true,
        sortOrder: 1,
      },
    ])
    .returning({ id: products.id });
  const everyDay = [1, 2, 3, 4, 5, 6, 7];
  await db.insert(standardSchedule).values([
    ...[rohlik, kolac, snek].map((p) => ({ productId: p.id, weekdays: everyDay, ovenTime: "06:00", cutoffHours: 12, counterStock: 10 })),
    { productId: dort.id, weekdays: everyDay, ovenTime: "07:00", cutoffHours: 96, counterStock: 0 },
  ]);
  return { rohlik: rohlik.id, kolac: kolac.id, snek: snek.id, chleb: chleb.id, dort: dort.id };
}

/** The instant the bot tests run at: Tuesday 2026-12-01, 10:00 Prague time. */
export const BOT_NOW = "2026-12-01T10:00:00+01:00";

/**
 * The bot may talk only to the chats that wrote to it in this test, change only messages of that chat (that it sent, or
 * that a press came from), and answer only presses that were fed. Gives what broke the rule, if anything.
 */
function strayCall(telegram: FakeTelegram): string | undefined {
  const known = new Set(fed.messages);
  for (const call of telegram.calls) {
    const params = call.params as { chat_id?: number; message_id?: number; callback_query_id?: string };
    if (call.method === "answerCallbackQuery") {
      if (!fed.callbacks.has(String(params.callback_query_id))) return `it answered a press that was never fed: ${JSON.stringify(call)}`;
      continue;
    }
    if (params.chat_id === undefined || call.method === "setWebhook" || call.method === "setMyCommands") continue;
    if (!fed.chats.has(params.chat_id)) return `it called a chat that wrote nothing: ${JSON.stringify(call)}`;
    if (call.messageId !== undefined) known.add(messageKey(params.chat_id, call.messageId));
    const changes = call.method === "editMessageText" || call.method === "editMessageReplyMarkup" || call.method === "deleteMessage";
    if (changes && !known.has(messageKey(params.chat_id, params.message_id))) return `it changed a message that is not of that chat: ${JSON.stringify(call)}`;
  }
  return undefined;
}

/**
 * Sets up a test file of the bot: the menu once, then for each test the clock, the environment (the secret and the
 * public address), a fresh fake Bot API client, and a model that is down until the test brings one with `useModel`.
 * `menu: false` leaves the shop with no Products. Put it in the describe or at the top of the file; the returned object is read inside the tests.
 */
export function setUpBot({ menu = true }: { menu?: boolean } = {}): { telegram: FakeTelegram; menu: Menu; useModel(model: FakeModel): FakeModel } {
  const bot = { telegram: createFakeTelegram(), menu: {} as Menu, useModel: (model: FakeModel) => (overrideServices({ model }), model) };
  beforeAll(async () => {
    if (menu) Object.assign(bot.menu, await insertMenu(getDb()));
  });
  beforeEach(async () => {
    fed.chats.clear();
    fed.messages.clear();
    fed.callbacks.clear();
    // Every test starts with chats that have never written, and with no update taken.
    await getDb().delete(telegramChats);
    await getDb().delete(telegramUpdates);
    await getDb().delete(rateLimitHits);
    // Every test starts with no Reservations (their items go with them).
    await getDb().delete(reservations);
    setNow(BOT_NOW);
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", WEBHOOK_SECRET);
    vi.stubEnv("PRODUCTION_URL", PUBLIC_URL);
    bot.telegram = createFakeTelegram();
    overrideServices({ telegram: bot.telegram, model: scripted() });
  });
  afterEach(() => {
    const telegram = bot.telegram;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetServices();
    resetClock();
    // A call that the fake refused for a broken limit of the Bot API is a bug of the bot, whatever else the test checks.
    const broken = telegram.calls.filter((call) => call.refusal === "limit");
    if (broken.length > 0) throw new Error(`The fake Bot API refused a call for a broken limit: ${JSON.stringify(broken[0])}`);
    const stray = strayCall(telegram);
    if (stray) throw new Error(`The bot answered the wrong chat or press: ${stray}`);
  });
  return bot;
}

/**
 * Adds a Product to a category of `insertMenu` ("pecivo" unless told) and, unless `schedule` is false, a Bake Run
 * every day at 06:00 (Cutoff 12 hours before, 10 pieces). Gives its id. `removeProduct(slug)` takes it away again.
 */
export async function insertProduct(
  db: Database,
  values: {
    slug: string;
    name: string;
    description?: string;
    priceMinor?: number;
    photo?: string | null;
    category?: string;
    sortOrder?: number;
    schedule?: boolean;
  },
): Promise<number> {
  const [category] = await db.select().from(categories).where(eq(categories.slug, values.category ?? "pecivo"));
  const [created] = await db
    .insert(products)
    .values({
      categoryId: category.id,
      slug: values.slug,
      name: { cs: values.name },
      description: { cs: values.description ?? "" },
      priceMinor: values.priceMinor ?? 1000,
      photo: values.photo ?? null,
      sortOrder: values.sortOrder ?? 50,
    })
    .returning({ id: products.id });
  if (values.schedule !== false) {
    await db.insert(standardSchedule).values({ productId: created.id, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 10 });
  }
  return created.id;
}

export async function removeProduct(db: Database, slug: string): Promise<void> {
  await db.delete(products).where(eq(products.slug, slug));
}

/** Runs `fn` while a table of the bot is not there (renamed, then put back), so that the database fails for real. */
export async function withoutTable<T>(db: Database, table: "telegram_chats" | "reservations", fn: () => Promise<T>): Promise<T> {
  await db.execute(sql.raw(`ALTER TABLE ${table} RENAME TO ${table}_away`));
  try {
    return await fn();
  } finally {
    await db.execute(sql.raw(`ALTER TABLE ${table}_away RENAME TO ${table}`));
  }
}
