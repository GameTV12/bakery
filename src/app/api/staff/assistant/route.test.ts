import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as websiteChat } from "@/app/api/assistant/route";
import { CART_COOKIE } from "@/cart/cookie";
import { getDb } from "@/db/client";
import { categories, products, rateLimitHits, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { type CartState, serialize } from "@/lib/cart";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { answer, match, request, scripted } from "../../../../../tests/support/assistant";
import { insertReservation } from "../../../../../tests/support/reservation-rows";
import { customerCookie, staffCookie } from "../../../../../tests/support/staff";
import { POST } from "./route";

// The chat handler itself (the order of the answers, the cards, the notes) is shared with the website's chat and
// tested in src/app/api/assistant/route.test.ts. This file tests what is Staff's: the session, the bucket of the
// rate limit, the Czech texts, and that the draft, not the Customer's cart, is what the cards are checked against.

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";
const IP = "203.0.113.9";
const TOMORROW = "2026-12-02";

/** Fifteen Products: three named Products with five matches each. */
const COUNT = 15;
let ids: number[];
let cookie: string;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const rows = await db
    .insert(products)
    .values(
      Array.from({ length: COUNT }, (_, i) => ({
        categoryId: category.id,
        slug: `produkt-${i + 1}`,
        name: { cs: `Výrobek ${i + 1}`, en: `Product ${i + 1}` },
        description: { cs: `Popis ${i + 1}.`, en: `Description ${i + 1}.` },
        priceMinor: 1000,
      })),
    )
    .returning({ id: products.id });
  ids = rows.map((row) => row.id);
  await db.insert(standardSchedule).values(
    ids.map((productId) => ({
      productId,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      ovenTime: "06:00",
      cutoffHours: 12,
      counterStock: 10,
    })),
  );
  cookie = await staffCookie();
});

beforeEach(async () => {
  setNow(NOW);
  await db.delete(reservationItems);
  await db.delete(reservations);
  await db.delete(rateLimitHits);
});

afterEach(() => {
  resetServices();
  resetClock();
  vi.restoreAllMocks();
});

const use = (model: ReturnType<typeof scripted>) => overrideServices({ model });

function send(body: unknown, headers: Record<string, string> = {}, session: string = cookie) {
  const cookies = [session, headers.cookie].filter(Boolean).join("; ");
  return POST(
    new NextRequest("http://localhost/api/staff/assistant", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "x-forwarded-for": IP, "content-type": "application/json", ...headers, cookie: cookies },
    }),
  );
}

const idsOf = (body: { cards: { productId: number }[] }) => body.cards.map((card) => card.productId);

const cartCookie = (state: CartState) => `${CART_COOKIE}=${encodeURIComponent(serialize(state))}`;

describe("POST /api/staff/assistant", () => {
  it("shows 10 cards for three named Products with five matches each, the best of each first, in Czech", async () => {
    // Request 1 matches Products 1-5, request 2 Products 6-10, request 3 Products 11-15; the first of each is the best.
    const matches = [0, 1, 2].flatMap((group) =>
      [0, 1, 2, 3, 4].map((place) => match(group + 1, ids[group * 5 + place], 95 - place * 10)),
    );
    use(
      scripted(
        answer({
          requests: [request(1, "new", "první", { quantity: 3 }), request(2, "new", "druhý", { quantity: 2 }), request(3, "new", "třetí")],
          matches,
        }),
      ),
    );

    // Neither the cookie of the website's language switcher nor the browser's language changes Staff's Czech.
    const response = await send(
      { message: "tři první, dva druhé a třetí", conversation: null },
      { cookie: "bakery8-locale=en", "accept-language": "en-US,en;q=0.9" },
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.cards).toHaveLength(10);
    expect(idsOf(body).slice(0, 3)).toEqual([ids[0], ids[5], ids[10]]);
    expect(body.cards.slice(0, 3)).toMatchObject([
      { name: "Výrobek 1", description: "Popis 1.", phrase: "první", quantity: 3, action: "add" },
      { name: "Výrobek 6", phrase: "druhý", quantity: 2, action: "add" },
      { name: "Výrobek 11", phrase: "třetí", action: "add" },
    ]);
    expect(body.cards[0].price).toMatch(/^10\s*Kč$/);
    expect(new Set(idsOf(body)).size).toBe(10);
  });

  it("limits the cards to the pickup chosen in the draft, and the note says the next time", async () => {
    await insertReservation(db, { rohlik: ids[0], kolac: ids[1] }, { items: [[ids[2], 5, 1000]] }); // half of the 10, after the Cutoff
    use(scripted(answer({ requests: [request(1, "new", "výrobek 3")], matches: [match(1, ids[2], 95), match(1, ids[1], 40)] })));
    const draft = { lines: [], pickup: { date: "2026-12-01", time: "12:00" } };

    const body = await (await send({ message: "výrobek 3", conversation: null, draft })).json();

    expect(idsOf(body)).toEqual([ids[1]]);
    expect(body.notes).toEqual(["Výrobek 3: 1 ks nejdříve zítra v 9:00."]);
  });

  it("gives a Product that is in the draft a card to change its quantity", async () => {
    use(scripted(answer({ requests: [request(1, "quantity", "výrobek 1", { quantity: 5 })], matches: [match(1, ids[0], 100)] })));
    const draft = { lines: [{ productId: ids[0], quantity: 2 }], pickup: null };

    const body = await (await send({ message: "ne dva, pět", conversation: null, draft })).json();

    expect(body.cards).toMatchObject([{ productId: ids[0], quantity: 5, action: "set" }]);
  });

  it("tells the model the lines of the draft, and nothing of the Customer's cart cookie", async () => {
    const model = scripted(answer(), answer());
    use(model);
    const customerCart: CartState = { carts: [{ lines: [{ productId: ids[3], quantity: 7 }], pickup: { date: TOMORROW, time: "09:00" } }] };
    const draft = { lines: [{ productId: ids[0], quantity: 2 }], pickup: null };

    await send({ message: "ahoj", conversation: null, draft }, { cookie: cartCookie(customerCart) });
    await send({ message: "ahoj", conversation: null }, { cookie: cartCookie(customerCart) });

    const state = (call: number) => JSON.parse(model.calls[call].messages[1].content).state;
    expect(state(0).cart).toEqual([{ product_id: ids[0], name: "Výrobek 1", quantity: 2 }]);
    expect(state(1).cart).toEqual([]);
  });

  it("checks the cards at the draft's pickup, not at the pickup in the Customer's cart cookie", async () => {
    await insertReservation(db, { rohlik: ids[0], kolac: ids[1] }, { items: [[ids[2], 5, 1000]] }); // half of the 10, after the Cutoff
    use(scripted(answer({ requests: [request(1, "new", "výrobek 3")], matches: [match(1, ids[2], 95)] })));
    const customerCart: CartState = { carts: [{ lines: [{ productId: ids[0], quantity: 1 }], pickup: { date: "2026-12-01", time: "12:00" } }] };

    const body = await (await send({ message: "výrobek 3", conversation: null }, { cookie: cartCookie(customerCart) })).json();

    expect(idsOf(body)).toEqual([ids[2]]);
    expect(body.notes).toEqual([]);
  });

  it("does not let a phone number typed into the chat reach the model", async () => {
    const model = scripted(answer());
    use(model);

    await send({ message: "pro paní Novákovou, telefon 602 111 222, 5 rohlíků", conversation: null });

    const sent = JSON.stringify(model.calls);
    for (const secret of ["602 111 222", "602111222", "Novákovou"]) expect(sent).not.toContain(secret);
  });

  it.each([
    ["not an object", "evil"],
    ["a list", []],
    ["lines that are not lines", { lines: [{ productId: -1, quantity: 1 }], pickup: null }],
    ["a quantity of 500", { lines: [{ productId: 1, quantity: 500 }], pickup: null }],
    ["a pickup that is not a date", { lines: [{ productId: 1, quantity: 1 }], pickup: { date: "zítra", time: "9:00" } }],
  ])("takes a draft that is %s for an empty draft", async (_label, draft) => {
    const model = scripted(answer());
    use(model);

    const response = await send({ message: "ahoj", conversation: null, draft });

    expect(response.status).toBe(200);
    expect(JSON.parse(model.calls[0].messages[1].content).state.cart).toEqual([]);
  });

  it("answers 429 for the 31st message from one IP, and the website's messages from that IP do not count", async () => {
    use(scripted(...Array.from({ length: 60 }, () => answer())));
    const fromWebsite = () =>
      websiteChat(
        new NextRequest("http://localhost/api/assistant", {
          method: "POST",
          body: JSON.stringify({ message: "ahoj", conversation: null }),
          headers: { "x-forwarded-for": IP, "content-type": "application/json" },
        }),
      );
    for (let i = 0; i < 30; i++) expect((await fromWebsite()).status).toBe(200);
    expect((await fromWebsite()).status).toBe(429);

    for (let i = 0; i < 30; i++) expect((await send({ message: "ahoj", conversation: null })).status).toBe(200);

    const refused = await send({ message: "ahoj", conversation: null });
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "rate_limited" });
  });

  it("answers 400 for a body without a message, and does not call the model", async () => {
    const model = scripted(answer());
    use(model);

    const response = await send({});

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "bad_request" });
    expect(model.calls).toHaveLength(0);
  });

  it("answers 401 without a Staff session and for a Customer, before it asks the model or counts the message", async () => {
    const model = scripted(answer());
    use(model);

    for (const session of ["", await customerCookie()]) {
      const response = await send({ message: "ahoj", conversation: null }, {}, session);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }
    expect(model.calls).toHaveLength(0);
    expect(await db.select().from(rateLimitHits)).toEqual([]);
  });
});
