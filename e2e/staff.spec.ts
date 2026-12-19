import { type BrowserContext, expect, type Page, type Route, test } from "@playwright/test";
import { serialize } from "../src/lib/cart";

// The Staff flow against the demo seed at the fixed instant (Tuesday 2026-12-01, 10:00 Prague time).
// It runs last (alphabetical order) and leaves Karolína Němcová's Reservation picked up: the other
// specs do not look at it.
// The demo owner's credentials are public (README.md).
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };

test.use({ locale: "cs-CZ" });

/** The number of pages of a PDF: its page objects, "/Type /Page" but not the "/Type /Pages" tree. */
function pdfPages(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
}

/** Signs in as the demo owner and ends up on a Staff page. */
async function signInTo(page: Page, path: string) {
  await page.goto(`/staff/prihlaseni?next=${encodeURIComponent(path)}`);
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill(OWNER.password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replaceAll("/", "\/")}$`));
}

/** Nothing of the page is wider than the screen: no sideways scrolling on a phone. */
async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, page.url()).toBeLessThanOrEqual(0);
}

test("Staff are sent to sign-in, reach the desk, confirm a Reservation, pack and hand it over, and sign out", async ({ page }) => {
  // Without a session the desk is not reachable, and sign-in brings the user back to it.
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/prihlaseni\?next=%2Fstaff$/);
  await expect(page.getByRole("heading", { name: "Přihlášení pro obsluhu" })).toBeVisible();

  // A wrong password says so and stays on the page.
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill("not-the-password");
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page.getByText("Přihlášení se nezdařilo")).toBeVisible();

  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill(OWNER.password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByTestId("day")).toContainText("1. prosince 2026");

  // The Reservation waiting for confirmation comes first, with its phone, items and total.
  const cards = page.getByTestId("reservation");
  const karolina = cards.first();
  await expect(karolina).toContainText("Karolína Němcová");
  await expect(karolina).toContainText("18:30");
  await expect(karolina.getByTestId("status")).toHaveText("Čeká na potvrzení");
  await expect(karolina).toContainText("Houska, 24 ks");
  await expect(karolina.getByRole("link", { name: /Zavolat Karolína Němcová/ })).toHaveAttribute("href", "tel:+420700000118");
  await expect(page.getByRole("heading", { name: /Čeká na potvrzení/ })).toBeVisible();

  // The rest of the day follows by pickup time, picked-up and cancelled ones too.
  await expect(cards.nth(1)).toContainText("Lucie Králová");
  await expect(cards.nth(1).getByTestId("status")).toHaveText("Vyzvednuto");
  await expect(cards.filter({ hasText: "Jakub Veselý" }).getByTestId("status")).toHaveText("Zrušeno");

  // Confirm: the page comes back to the same day, now with the status changed.
  await karolina.getByRole("button", { name: "Potvrdit" }).click();
  await expect(page).toHaveURL(/\/staff\?den=2026-12-01$/);
  const confirmed = cards.filter({ hasText: "Karolína Němcová" });
  await expect(confirmed.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(confirmed.getByRole("button", { name: "Potvrdit" })).toHaveCount(0);

  // The packing list shows what is still to prepare, by pickup hour.
  await page.getByRole("link", { name: "Balení" }).click();
  await expect(page).toHaveURL(/\/staff\/baleni$/);
  const hour = page.getByTestId("hour").filter({ hasText: "18:00–18:59" });
  await expect(hour).toContainText("Karolína Němcová");
  await expect(hour).toContainText("Houska, 24 ks");
  await expect(hour).toContainText("Potvrzeno");

  // The Bake Plan: today's runs with their totals and locks (the clock is 10:00).
  await page.getByRole("link", { name: "Plán pečení" }).click();
  await expect(page).toHaveURL(/\/staff\/peceni$/);
  await expect(page.getByRole("heading", { name: "Plán pečení" })).toBeVisible();
  const runs = page.getByTestId("bake-run");
  const afternoon = runs.filter({ hasText: "Rohlík 14:30 — 68 (60 + 8 rezervací)" });
  await expect(afternoon).toHaveCount(1);
  await expect(afternoon).toContainText("Uzávěrka 12:30");
  await expect(afternoon).not.toContainText("Konečné");
  const morning = runs.filter({ hasText: /^Rohlík 6:00/ });
  await expect(morning).toContainText("Konečné");
  // The first visit shows no changes. The visit is recorded after the page has loaded, so the second
  // visit says nothing changed.
  await expect(page.getByTestId("changes")).toHaveCount(0);
  await expect(page.getByTestId("plan-seen")).toBeAttached();
  await expect(page.getByTestId("changes")).toHaveCount(0); // recording does not redraw the page
  await page.reload();
  await expect(page.getByTestId("changes")).toContainText("se nic nezměnilo");

  // The print view of today (40 runs on a Tuesday) is one A4 page.
  await page.getByRole("link", { name: "Tisk plánu" }).click();
  await expect(page).toHaveURL(/\/staff\/peceni\/tisk\?den=2026-12-01$/);
  await expect(page.getByRole("heading", { name: /^Plán pečení – / })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vytisknout" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Zpět na plán" })).toBeVisible();
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  expect(pdfPages(pdf)).toBe(1);

  // So is the demo's fullest day: Saturday has 42 Counter Stock runs plus Soňa Veselá's cake.
  await page.goto("/staff/peceni/tisk?den=2026-12-05");
  await expect(page.getByRole("heading", { name: /^Plán pečení – sobota/ })).toBeVisible();
  const saturday = await page.pdf({ format: "A4", preferCSSPageSize: true });
  expect(pdfPages(saturday)).toBe(1);

  // The 14-day overview: the cake that is made to order is marked, and the filter keeps what is new.
  await page.goto("/staff/peceni");
  await page.getByRole("link", { name: "Přehled" }).click();
  await expect(page).toHaveURL(/\/staff\/prehled$/);
  await expect(page.getByRole("heading", { name: "Přehled na 14 dní" })).toBeVisible();
  const linh = page.getByTestId("overview-reservation").filter({ hasText: "Linh Pham" });
  await expect(linh).toContainText("Medovník");
  await expect(linh).toContainText("Na zakázku");
  await expect(linh).toContainText("Čeká na potvrzení");
  await page.getByRole("link", { name: "Nové od včerejška" }).click();
  await expect(page).toHaveURL(/\/staff\/prehled\?nove=1$/);
  await expect(page.getByRole("link", { name: "Nové od včerejška" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByTestId("overview-reservation").filter({ hasText: "Linh Pham" })).toBeVisible();
  // Reservations that came in earlier than yesterday are not there any more.
  await expect(page.getByTestId("overview-reservation").filter({ hasText: "Pavel Beneš" })).toHaveCount(0);

  // At the counter, a search without diacritics finds the one Reservation; "Otevřít" opens its pickup view.
  await page.getByRole("link", { name: "Výdej" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej$/);
  await expect(page.getByRole("button", { name: "Skenovat QR kód" })).toBeVisible(); // the camera itself is checked by hand
  await page.getByLabel("Kód, jméno nebo telefon").fill("nemcova");
  await page.getByRole("button", { name: "Hledat" }).click();
  // A name always shows the list, even with one result: only a code or a phone opens a Reservation at once.
  await expect(page).toHaveURL(/\/staff\/vydej\?q=nemcova$/);
  await expect(page.getByTestId("result")).toHaveCount(1);
  await expect(page.getByTestId("result")).toContainText("Karolína Němcová");
  await page.getByRole("link", { name: "Otevřít" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\/\d+$/);
  await expect(page.getByTestId("name")).toHaveText("Karolína Němcová");
  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(page.getByText("Houska, 24 ks")).toBeVisible();
  await expect(page.getByTestId("total")).toHaveText(/^228\sKč$/);
  await expect(page.getByTestId("payment")).toContainText("Nezaplaceno");
  await expect(page.getByRole("link", { name: /Zavolat Karolína Němcová/ })).toHaveAttribute("href", "tel:+420700000118");

  // "Vydáno": the Reservation is picked up and there is nothing left to press.
  await page.getByRole("button", { name: "Vydáno" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\/\d+$/);
  await expect(page.getByTestId("status")).toHaveText("Vyzvednuto");
  await expect(page.getByRole("button", { name: "Vydáno" })).toHaveCount(0);

  // For the next Customer: a picked-up Reservation is not found any more.
  await page.getByRole("link", { name: "Další zákazník" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej$/);
  await page.getByLabel("Kód, jméno nebo telefon").fill("nemcova");
  await page.getByRole("button", { name: "Hledat" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\?q=nemcova$/);
  await expect(page.getByTestId("nothing-found")).toBeVisible();

  // Signing out closes the desk again.
  await page.getByRole("button", { name: "Odhlásit" }).click();
  await expect(page).toHaveURL(/\/staff\/prihlaseni$/);
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/prihlaseni\?next=%2Fstaff$/);
});

// The date picker of the Staff day screens (ticket 05). Read-only: it only looks at days.
test("Staff pick a day on the desk with the date picker, and the day links still work", async ({ page }) => {
  await signInTo(page, "/staff");
  const picker = page.getByLabel("Den", { exact: true });
  await expect(picker).toHaveValue("2026-12-01");
  // The desk has no bounds of its own.
  await expect(picker).not.toHaveAttribute("min", /.+/);
  await expect(picker).not.toHaveAttribute("max", /.+/);

  await picker.fill("2026-12-03");
  await page.getByRole("button", { name: "Zobrazit", exact: true }).click();
  await expect(page).toHaveURL(/\/staff\?den=2026-12-03$/);
  await expect(page.getByTestId("day")).toContainText("3. prosince 2026");
  await expect(page.getByLabel("Den", { exact: true })).toHaveValue("2026-12-03");

  await page.getByRole("link", { name: /Další den/ }).click();
  await expect(page).toHaveURL(/\/staff\?den=2026-12-04$/);
  await expect(page.getByLabel("Den", { exact: true })).toHaveValue("2026-12-04");
  await fitsTheScreen(page);
  // The field, the button and the links fit into two rows on a phone.
  const tops = await page.evaluate(() => {
    const nav = document.querySelector("[data-testid=day-nav]");
    return nav ? [...nav.querySelectorAll("a, input, button")].map((el) => Math.round(el.getBoundingClientRect().top)) : [];
  });
  expect(tops.length).toBeGreaterThanOrEqual(4);
  // Tops less than 20 px apart are one row.
  const rows = [...tops].sort((a, b) => a - b).filter((top, i, all) => i === 0 || top - all[i - 1] >= 20);
  expect(rows.length).toBeLessThanOrEqual(2);
});

test("the date picker of Návrhy runs from tomorrow to the last day, and that of Pult na jeden den from today", async ({ page }) => {
  await signInTo(page, "/staff/nastaveni/navrhy");
  // The links' navigation is labelled "Den" too, so the field is found by its name.
  const picker = page.locator('input[name="den"]');
  await expect(picker).toHaveAttribute("min", "2026-12-02");
  await expect(picker).toHaveAttribute("max", "2026-12-08");
  await expect(picker).toHaveValue("2026-12-02");
  await expect(page.getByRole("button", { name: "Zobrazit", exact: true })).toHaveCount(1);

  await page.goto("/staff/nastaveni/den");
  const dayPicker = page.locator('input[name="den"]');
  await expect(dayPicker).toHaveAttribute("min", "2026-12-01");
  await expect(dayPicker).not.toHaveAttribute("max", /.+/);
  await expect(page.getByRole("button", { name: "Zobrazit", exact: true })).toHaveCount(1);
});

// Hana Procházková's Reservation (the next day, confirmed, unpaid) is the one that no other test or assertion looks at.
test("Staff simulate the incoming payment of a bank transfer, and the desk shows that it was paid by transfer", async ({ page }) => {
  await signInTo(page, "/staff");
  await page.goto("/staff?den=2026-12-02");
  const hana = page.getByTestId("reservation").filter({ hasText: "Hana Procházková" });
  await expect(hana.getByTestId("payment")).toHaveCount(0);

  await hana.getByRole("button", { name: "Simulovat příchozí platbu" }).click();

  await expect(page).toHaveURL(/\/staff\?den=2026-12-02$/);
  await expect(hana.getByTestId("payment")).toHaveText("Zaplaceno předem převodem");
  await expect(hana.getByRole("button", { name: "Simulovat příchozí platbu" })).toHaveCount(0);
  // It is open, so there is nothing to give back yet.
  await expect(hana.getByRole("button", { name: "Peníze vráceny převodem" })).toHaveCount(0);
});

test("a Staff API route answers 401 without a session", async ({ request }) => {
  for (const action of ["confirm", "decline", "pickup", "simulate-payment"]) {
    const response = await request.post(`/api/staff/reservations/1/${action}`, { maxRedirects: 0 });
    expect(response.status(), action).toBe(401);
  }
  // Phone entry: the assistant, the availability of the draft and the creation of the Reservation.
  for (const route of ["/api/staff/assistant", "/api/staff/phone-entry/plan", "/api/staff/reservations"]) {
    const response = await request.post(route, { data: {}, maxRedirects: 0 });
    expect(response.status(), route).toBe(401);
  }
});

test.describe("in an English browser", () => {
  test.use({ locale: "en-US" });

  test("the Staff screens are still Czech", async ({ page }) => {
    await signInTo(page, "/staff/peceni");

    await expect(page.locator("html")).toHaveAttribute("lang", "cs");
    // Czech plural rules: 2 reserved pieces are "2 rezervace", not "2 rezervací" (English would pick "other").
    const bread = page.getByTestId("bake-run").filter({ hasText: "Pšenično-žitný chléb 5:00 — 22 (20 + 2 rezervace)" });
    await expect(bread).toHaveCount(1);
  });
});

// Phone entry against the demo seed (the clock is 10:00 on Tuesday 2026-12-01). The one real Reservation these tests
// create is for Thursday 2026-12-10, a day no other test looks at, because Staff cannot cancel a confirmed Reservation in
// the UI. Every other test stubs the answer of the server that it needs (or aborts it) and creates nothing. The assistant
// is the fakes mode's model (src/assistant/fake.ts) in the first test only; Staff's messages have a rate limit of their
// own (30 per 10 minutes), and this describe sends 2 of them.
test.describe("phone entry", () => {
  const PLAN = "**/api/staff/phone-entry/plan";
  const CREATE = "**/api/staff/reservations";
  const CHAT = "**/api/staff/assistant";
  const DRAFT_KEY = "bakery8-phone-draft";

  // One sign-in for the tests below: they are short, and what they test starts behind it.
  let staffCookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    await signInTo(await context.newPage(), "/staff/telefon");
    staffCookies = await context.cookies();
    await context.close();
  });

  /** Opens the screen as Staff and gives its parts. */
  async function openPhoneEntry(page: Page) {
    await page.context().addCookies(staffCookies);
    await page.goto("/staff/telefon");
    const reservation = page.getByRole("region", { name: "Rezervace", exact: true });
    await expect(reservation).toBeVisible();
    return {
      chat: page.getByRole("region", { name: "AI asistent", exact: true }),
      menu: page.getByRole("region", { name: "Přidat z menu", exact: true }),
      reservation,
      lines: reservation.getByTestId("draft-line"),
      total: reservation.getByTestId("draft-total"),
      day: reservation.getByLabel("Den"),
      time: reservation.getByLabel("Čas"),
      name: reservation.getByLabel("Jméno"),
      phone: reservation.getByLabel("Telefon", { exact: true }),
      // Found by its type, because its name is "Vytvářím…" while the Reservation is being created.
      create: reservation.locator('button[type="submit"]'),
      startOver: reservation.getByRole("button", { name: "Začít znovu" }),
      alert: reservation.getByRole("alert"),
    };
  }
  type Screen = Awaited<ReturnType<typeof openPhoneEntry>>;

  /** Adds a Product from the menu picker (finds it by its name, presses "+" once per piece), and gives its id. */
  async function addFromMenu(screen: Screen, product: string, quantity = 1): Promise<number> {
    await screen.menu.getByLabel("Hledat v menu").fill(product);
    const plus = screen.menu.getByRole("button", { name: `Přidat 1 ks: ${product}`, exact: true });
    const id = await plus.locator("xpath=ancestor::li").getAttribute("data-product-id");
    for (let i = 0; i < quantity; i++) await plus.click();
    return Number(id);
  }

  /** A promise that a test opens by hand: it holds a stubbed answer back until then. */
  function gate() {
    let open!: () => void;
    const opened = new Promise<void>((resolve) => (open = resolve));
    return { opened, open };
  }

  const fill = async (screen: Screen) => {
    await screen.name.fill("Jana Nováková");
    await screen.phone.fill("777 123 456");
  };

  const answer = (cards: unknown[]) => ({
    kind: "answer",
    reply: "Tady to je.",
    notes: [],
    cards,
    question: null,
    conversation: { requests: [], messages: [{ role: "assistant", content: "první" }], lastCards: [], failedAttempts: 0 },
  });
  const roll = (productId: number, action: "add" | "set" | "remove", quantity: number) => ({
    productId,
    name: "Rohlík",
    description: "Půlměsíc.",
    price: "4,50 Kč",
    photo: null,
    phrase: "rohlíky",
    quantity,
    action,
  });
  const say = async (screen: Screen, text: string) => {
    await screen.chat.getByLabel("Co si volající přeje").fill(text);
    await screen.chat.getByRole("button", { name: "Odeslat", exact: true }).click();
  };

  test("Staff type in a call: the assistant, the menu, the draft, the availability and a Reservation of 5,000 Kč", async ({ page }) => {
    await signInTo(page, "/staff/telefon");
    await expect(page.getByRole("heading", { name: "Rezervace po telefonu", level: 1 })).toBeVisible();
    await fitsTheScreen(page);

    const chat = page.getByRole("region", { name: "AI asistent", exact: true });
    const menu = page.getByRole("region", { name: "Přidat z menu", exact: true });
    const reservation = page.getByRole("region", { name: "Rezervace", exact: true });
    const lines = reservation.getByTestId("draft-line");
    const total = reservation.getByTestId("draft-total");
    const posted: { name: string; phone: string; note: string; lines: { quantity: number }[]; pickup: unknown }[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/staff/reservations")) posted.push(request.postDataJSON());
    });
    const sayIt = async (text: string) => {
      await chat.getByLabel("Co si volající přeje").fill(text);
      await chat.getByRole("button", { name: "Odeslat", exact: true }).click();
    };

    await expect(lines).toHaveCount(0);

    // Five named Products: all 10 cards of the message are on the screen, and nothing is in the Reservation until a click.
    await sayIt("rohlík, houska, koláč, chléb a bageta");
    await expect(chat.getByRole("listitem")).toHaveCount(10);
    await expect(lines).toHaveCount(0);

    // The caller's list, with the quantities on the cards: 100 + 100 + 20 pieces.
    await sayIt("100 koláčů s mákem, 100 sýrových rohlíků a 20 žemlí");
    const answerFor = (phrase: string, name: string) =>
      chat
        .getByRole("listitem")
        .filter({ hasText: `→ ${phrase}` })
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
    const poppy = answerFor("koláčů s mákem", "Makový koláč");
    await expect(poppy.getByLabel("Množství")).toHaveValue("100");
    await poppy.getByRole("button", { name: "Přidat do rezervace: Makový koláč" }).click();
    const cheese = answerFor("sýrových rohlíků", "Sýrový rohlík");
    await expect(cheese.getByLabel("Množství")).toHaveValue("100");
    await cheese.getByRole("button", { name: "Přidat do rezervace: Sýrový rohlík" }).click();
    // Kaiserka's search phrases mention a "žemle" too and she comes first in the menu; the caller means the Žemle.
    const bun = answerFor("žemlí", "Žemle");
    await expect(bun.getByLabel("Množství")).toHaveValue("20");
    await bun.getByRole("button", { name: "Přidat do rezervace: Žemle" }).click();

    await expect(lines).toHaveCount(3);
    await expect(lines.nth(0)).toContainText("Makový koláč");
    await expect(reservation.getByLabel("Množství: Makový koláč")).toHaveValue("100");
    await expect(total).toHaveText(/^5\s000\sKč$/); // 100 x 35 + 100 x 14 + 20 x 5
    await expect(poppy).toContainText("V rezervaci: 100 ks");

    // The default pickup is when everything is ready: the koláče are past their Cutoff today and only half of 24 are left.
    await expect(reservation).toContainText("Vše nejdříve zítra v 9:00");
    await expect(reservation.getByLabel("Den")).toHaveValue("2026-12-02");
    await expect(reservation.getByLabel("Čas")).toHaveValue("09:00");
    await expect(lines.nth(0)).toContainText("V tento čas lze libovolné množství");
    await fitsTheScreen(page);

    // Today the notes say how many are left and when everything is possible, and the times that do not fit are marked.
    await reservation.getByLabel("Den").selectOption({ label: "dnes" });
    await expect(lines.nth(0)).toContainText("V tento čas jen 12 ks, celé množství nejdříve zítra v 9:00");
    await expect(lines.nth(1)).toContainText("V tento čas jen 20 ks");
    await expect(lines.nth(2)).toContainText("V tento čas zbývá 40 ks");
    await expect(reservation.getByLabel("Čas").locator("option").first()).toHaveText("10:00 – nelze");
    await fitsTheScreen(page);

    // The picker of the menu: a Product with a quantity; its line can be changed while typing, and removed.
    await expect(menu.getByRole("heading", { level: 3 })).toHaveCount(5);
    await menu.getByLabel("Hledat v menu").fill("rohlik");
    const addRohlik = menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true });
    for (let i = 0; i < 3; i++) await addRohlik.click();
    await expect(lines).toHaveCount(4);
    await expect(reservation.getByLabel("Množství: Rohlík")).toHaveValue("3");
    await reservation.getByLabel("Množství: Rohlík").fill("7");
    await expect(total).toHaveText(/^5\s031,50\sKč$/); // + 7 x 4,50 Kč
    await reservation.getByRole("button", { name: "Odebrat: Rohlík" }).click();
    await expect(lines).toHaveCount(3);
    await expect(total).toHaveText(/^5\s000\sKč$/);

    // A look at another Staff page and back: the draft is still there.
    await page.getByRole("link", { name: "Rezervace", exact: true }).click();
    await expect(page).toHaveURL(/\/staff$/);
    await page.getByRole("link", { name: "Telefon", exact: true }).click();
    await expect(page).toHaveURL(/\/staff\/telefon$/);
    await expect(lines).toHaveCount(3);
    await expect(total).toHaveText(/^5\s000\sKč$/);

    // Thursday 10 December at 14:30: everything fits. The caller's details come last; a number that is no number is
    // refused with a sentence, and what was typed stays.
    await reservation.getByLabel("Den").selectOption({ label: "čt 10. 12." });
    await reservation.getByLabel("Čas").selectOption({ label: "14:30" });
    await expect(lines.nth(0)).toContainText("V tento čas lze libovolné množství");
    await reservation.getByLabel("Jméno").fill("Jana Nováková");
    await reservation.getByLabel("Telefon", { exact: true }).fill("123");
    await reservation.getByRole("button", { name: "Vytvořit rezervaci" }).click();
    await expect(reservation.getByRole("alert")).toContainText("Zadejte platné telefonní číslo");
    await expect(reservation.getByLabel("Jméno")).toHaveValue("Jana Nováková");
    await expect(lines).toHaveCount(3);

    await reservation.getByLabel("Telefon", { exact: true }).fill("777 123 456");
    await reservation.getByLabel("Poznámka (nepovinná)").fill("Vyzvedne dcera");
    await fitsTheScreen(page);
    await reservation.getByRole("button", { name: "Vytvořit rezervaci" }).click();

    // The banner: the Pickup Code to read out, the status and the total. Everything for the next call is empty.
    const created = page.getByTestId("created");
    await expect(page).toHaveURL(/\/staff\/telefon\?hotovo=\d+$/);
    const createdUrl = page.url();
    await expect(created).toContainText(/Rezervace R-\d{4} je vytvořená/);
    await expect(created).toContainText("Potvrzeno");
    await expect(created).toContainText("Jana Nováková");
    await expect(created).toContainText("Makový koláč, 100 ks");
    await expect(created).toContainText("čt 10. 12. v 14:30");
    await expect(created.getByTestId("total")).toHaveText(/^5\s000\sKč$/);
    await expect(created).toBeInViewport();
    await expect(chat.getByRole("listitem")).toHaveCount(0);
    await expect(lines).toHaveCount(0);
    await expect(reservation.getByLabel("Jméno")).toHaveValue("");
    await expect(reservation.getByLabel("Telefon", { exact: true })).toHaveValue("");
    await fitsTheScreen(page);

    // What was sent: the two requests of this test, the refused number and the good one. The lines are the ones on the
    // screen in the order they were added, and the pickup is the day and the time that were chosen.
    expect(posted).toHaveLength(2);
    expect(posted[1]).toMatchObject({
      name: "Jana Nováková",
      phone: "777 123 456",
      note: "Vyzvedne dcera",
      pickup: { date: "2026-12-10", time: "14:30" },
    });
    expect(posted[1].lines.map((line) => line.quantity)).toEqual([100, 100, 20]);

    // The desk of that day has it: confirmed, by phone, and its number verified by Staff.
    await created.getByRole("link", { name: "Zobrazit v rezervacích" }).click();
    await expect(page).toHaveURL(/\/staff\?den=2026-12-10$/);
    const card = page.getByTestId("reservation").filter({ hasText: "Jana Nováková" });
    await expect(card.getByTestId("status")).toHaveText("Potvrzeno");
    await expect(card).toContainText("Telefon");
    await expect(card).toContainText("14:30");
    await expect(card).toContainText("ověřeno obsluhou");
    await expect(card).toContainText("Poznámka: Vyzvedne dcera");
    await expect(card.getByRole("link", { name: /Zavolat Jana Nováková/ })).toHaveAttribute("href", "tel:+420777123456");

    // ... and so does the Bake Plan: 24 Counter Stock + 100 reserved.
    await page.goto("/staff/peceni?den=2026-12-10");
    await expect(page.getByTestId("bake-run").filter({ hasText: "Makový koláč 7:00 — 124 (24 + 100 rezervací)" })).toHaveCount(1);

    // The code of the last caller stays on top while the next call is typed in, until "Další hovor" leaves it.
    await page.goto(createdUrl);
    await expect(page.getByTestId("created")).toBeVisible();
    await page.getByTestId("created").getByRole("link", { name: "Další hovor" }).click();
    await expect(page).toHaveURL(/\/staff\/telefon$/);
    await expect(page.getByTestId("created")).toHaveCount(0);

    // Only a Reservation that Staff entered is shown as created: the address of a Customer's one shows no banner.
    await page.goto("/staff/vydej/1");
    await expect(page.getByTestId("name")).toHaveText("Jana Nováková"); // a website Reservation of the seed
    await page.goto("/staff/telefon?hotovo=1");
    await expect(page.getByRole("heading", { name: "Rezervace po telefonu", level: 1 })).toBeVisible();
    await expect(page.getByTestId("created")).toHaveCount(0);
  });

  test("a failed chat message says why, and gives the typed text back only to an empty input", async ({ page }) => {
    const s = await openPhoneEntry(page);
    const hold = gate();
    await page.route(CHAT, async (route) => {
      await hold.opened;
      await route.fulfill({ status: 401, json: { error: "unauthorized" } });
    });

    // The session has run out: it says so and does not blame the assistant. The typed text comes back.
    await say(s, "koláč");
    await expect(s.chat.getByLabel("Co si volající přeje")).toHaveValue("");
    hold.open();
    await expect(s.chat).toContainText("Přihlášení vypršelo. Přihlaste se prosím znovu.");
    await expect(s.chat).not.toContainText("přetížený");
    await expect(s.chat.getByLabel("Co si volající přeje")).toHaveValue("koláč");

    // What was typed while the message was on its way is not overwritten by the failure.
    await page.unroute(CHAT);
    const second = gate();
    await page.route(CHAT, async (route) => {
      await second.opened;
      await route.abort();
    });
    await say(s, "rohlík");
    await s.chat.getByLabel("Co si volající přeje").fill("houska");
    second.open();
    await expect(s.chat).toContainText("AI asistent je teď přetížený, vyberte prosím z menu");
    await expect(s.chat.getByLabel("Co si volající přeje")).toHaveValue("houska");
  });

  test("the menu picker: search without diacritics, \"+\" adds a piece each time, and it does not touch the assistant", async ({ page }) => {
    const s = await openPhoneEntry(page);

    // Empty search: every Product by Category, in a list of a fixed height that scrolls.
    const search = s.menu.getByLabel("Hledat v menu");
    await expect(search).toHaveValue("");
    await expect(s.menu.getByRole("heading", { level: 3 })).toHaveCount(5);
    const list = s.menu.getByTestId("phone-menu-list");
    const height = async () => (await list.boundingBox())!.height;
    const full = await height();
    expect(full).toBeCloseTo(384, 0); // 24rem

    await search.fill("rohlik");
    await expect(s.menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true })).toBeVisible();
    await expect(s.menu.getByRole("button", { name: "Přidat 1 ks: Sýrový rohlík", exact: true })).toBeVisible();
    expect(await height()).toBe(full); // typing does not move what is below
    await search.fill("ROHLÍK");
    await expect(s.menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true })).toBeVisible();

    await s.menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true }).click();
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toHaveValue("1");
    await s.menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true }).click();
    await expect(s.lines).toHaveCount(1);
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toHaveValue("2");
    await expect(search).toHaveValue("ROHLÍK");

    await search.fill("zzzz");
    await expect(s.menu.getByText("Nic nenalezeno.")).toBeVisible();
    await expect(s.menu.getByRole("button")).toHaveCount(0);

    // Space between the assistant and the picker: at least 16 px.
    const chat = (await s.chat.boundingBox())!;
    const menu = (await s.menu.boundingBox())!;
    expect(menu.y - (chat.y + chat.height)).toBeGreaterThanOrEqual(16);
    await fitsTheScreen(page);
  });

  test("while a Reservation is created nothing that changes it can be touched, and a lost answer is not a refusal", async ({ page }) => {
    const s = await openPhoneEntry(page);
    await addFromMenu(s, "Rohlík", 3);
    await fill(s);

    const hold = gate();
    let respond = async (route: Route) => route.fulfill({ status: 500, json: { error: "server" } });
    const bodies: unknown[] = [];
    await page.route(CREATE, async (route) => {
      bodies.push(route.request().postDataJSON());
      await hold.opened;
      await respond(route);
    });

    await s.create.click();
    // Pending: the chat, the menu, the lines and the selects are locked; the fields only keep what they hold, and keep the focus.
    await expect(s.create).toHaveText("Vytvářím…");
    await expect(s.create).toBeDisabled();
    await expect(s.startOver).toBeDisabled();
    await expect(s.chat.getByLabel("Co si volající přeje")).toBeDisabled();
    await expect(s.menu.getByLabel("Hledat v menu")).toBeDisabled();
    await expect(s.menu.getByRole("button", { name: "Přidat 1 ks: Rohlík", exact: true })).toBeDisabled();
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toBeDisabled();
    await expect(s.reservation.getByRole("button", { name: "Odebrat: Rohlík" })).toBeDisabled();
    await expect(s.day).toBeDisabled();
    await expect(s.time).toBeDisabled();
    await expect(s.name).toBeEnabled();
    await expect(s.name).toHaveAttribute("readonly", "");
    await expect(s.phone).toHaveAttribute("readonly", "");
    await s.name.focus();
    await expect(s.name).toBeFocused();
    hold.open();

    // A 5xx: we do not know whether it was saved, so the sentence says to look at the desk. Nothing typed is lost.
    const unsure = "Nevíme, jestli se rezervace uložila. Než to zkusíte znovu, podívejte se do Rezervací na den vyzvednutí.";
    await expect(s.alert).toHaveText(unsure);
    await expect(s.create).toBeEnabled();
    await expect(s.chat.getByLabel("Co si volající přeje")).toBeEnabled();
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toBeEnabled();
    await expect(s.name).not.toHaveAttribute("readonly", "");
    await expect(s.name).toHaveValue("Jana Nováková");
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toHaveValue("3");
    expect(bodies).toHaveLength(1);

    // A network error is the same.
    respond = async (route) => route.abort();
    await s.create.click();
    await expect(s.alert).toHaveText(unsure);
    await expect(s.create).toBeEnabled();

    // Another 4xx is a plain failure, and an expired session says so.
    respond = async (route) => route.fulfill({ status: 400, json: { error: "bad_request" } });
    await s.create.click();
    await expect(s.alert).toHaveText("Něco se nepovedlo. Zkuste to prosím znovu.");
    respond = async (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } });
    await s.create.click();
    await expect(s.alert).toHaveText("Přihlášení vypršelo. Přihlaste se prosím znovu.");

    // A message is shown only until the next change of a contact field.
    await s.phone.fill("777 123 457");
    await expect(s.alert).toHaveCount(0);
    expect(bodies).toHaveLength(4);
  });

  test("a Reservation whose answer never comes gives up after 20 seconds", async ({ page }) => {
    test.setTimeout(60_000);
    const s = await openPhoneEntry(page);
    await addFromMenu(s, "Rohlík");
    await fill(s);
    await page.route(CREATE, () => {}); // the request is never answered

    await s.create.click();
    await expect(s.create).toHaveText("Vytvářím…");
    await expect(s.alert).toContainText("Nevíme, jestli se rezervace uložila.", { timeout: 30_000 });
    await expect(s.create).toBeEnabled();
    await expect(s.name).toHaveValue("Jana Nováková");
  });

  test("a refused pickup stays on the screen with the notes that say what does not fit and when it would", async ({ page }) => {
    const s = await openPhoneEntry(page);
    await addFromMenu(s, "Rohlík");
    await expect(s.day).toHaveValue("2026-12-01"); // nothing is chosen: the default is when everything is ready
    await expect(s.time).toHaveValue("10:00");
    await fill(s);

    // The cake is added, but the answer about it is slow: Staff press the button while the screen still shows today.
    const hold = gate();
    await page.route(PLAN, async (route) => {
      await hold.opened;
      await route.continue().catch(() => {}); // the request may have been dropped by the page meanwhile
    });
    await addFromMenu(s, "Medovník");
    await expect(s.lines).toHaveCount(2);
    await s.create.click();

    // The server refuses (a cake needs three days). The day stays where it was, the note of the cake says when it works.
    await expect(s.alert).toHaveText(
      "V tento čas rezervaci vytvořit nejde. Podívejte se na dostupnost u výrobků a domluvte s volajícím jiný čas nebo množství.",
    );
    hold.open();
    await expect(s.lines.nth(1)).toContainText("V tento čas nelze, nejdříve so 5. 12. v 9:00");
    await expect(s.day).toHaveValue("2026-12-01");
    await expect(s.time).toHaveValue("10:00");
    await expect(s.alert).toHaveCount(1); // the notes arriving do not take the sentence away

    // A change of the pickup is a change of the draft: the sentence goes.
    await s.day.selectOption({ label: "so 5. 12." });
    await expect(s.alert).toHaveCount(0);
  });

  test("the availability follows the draft: a failed check goes away, a late answer is ignored, nothing moves", async ({ page }) => {
    const s = await openPhoneEntry(page);
    const failedSentence = s.reservation.getByText("Dostupnost se nepodařilo ověřit. Ověří se při vytvoření rezervace.");
    const checking = s.reservation.getByText("Ověřuji dostupnost…");

    // The first check fails: one sentence says so. A later check of another draft, and of the same one again, works.
    let stub: (route: Route) => Promise<void> = (route) => route.abort();
    await page.route(PLAN, (route) => stub(route));
    await addFromMenu(s, "Rohlík");
    await expect(failedSentence).toBeVisible();
    await expect(checking).toHaveCount(0);
    stub = (route) => route.continue();
    await addFromMenu(s, "Houska");
    await expect(s.lines.nth(1)).toContainText("V tento čas");
    await expect(failedSentence).toHaveCount(0);
    await s.reservation.getByRole("button", { name: "Odebrat: Houska" }).click();
    await expect(s.lines).toHaveCount(1);
    await expect(checking).toHaveCount(0);
    await expect(failedSentence).toHaveCount(0);

    // An answer that arrives late never replaces the answer to a newer draft.
    const slow = gate();
    let first = true;
    stub = async (route) => {
      if (!first) return route.continue();
      first = false;
      await slow.opened;
      try {
        const response = await route.fetch();
        const plan = await response.json();
        plan.lines = plan.lines.map((line: object) => ({ ...line, note: "STARÁ ODPOVĚĎ" }));
        await route.fulfill({ response, json: plan });
      } catch {
        // The page dropped the request when the draft changed again.
      }
    };
    await s.reservation.getByLabel("Množství: Rohlík").fill("2"); // the slow check
    await s.reservation.getByLabel("Množství: Rohlík").fill("3"); // the newer one
    await expect(checking).toHaveCount(0);
    await expect(s.lines.nth(0)).toContainText("V tento čas");
    slow.open();
    await page.waitForTimeout(500);
    await expect(s.lines.nth(0)).not.toContainText("STARÁ ODPOVĚĎ");

    // The marks of the times that do not fit belong to their plan: while the answer for the new quantity is awaited
    // there are none, the line stays where it is, and the notice is in the heading row, so nothing below it moves.
    await s.reservation.getByLabel("Množství: Rohlík").fill("100");
    await s.day.selectOption({ label: "dnes" });
    await expect(s.time.locator("option").first()).toHaveText("10:00 – nelze");
    // The button is measured against the heading, so a scroll of the page does not count as a move.
    const heading = s.reservation.getByRole("heading", { name: "Rezervace", level: 2 });
    const submitAt = async () => (await s.create.boundingBox())!.y - (await heading.boundingBox())!.y;
    const before = await submitAt();
    const hold = gate();
    stub = async (route) => {
      await hold.opened;
      await route.continue().catch(() => {});
    };
    await s.reservation.getByLabel("Množství: Rohlík").fill("99");
    await expect(heading.locator("..").getByText("Ověřuji dostupnost…")).toBeVisible();
    await expect(s.time.locator("option", { hasText: "nelze" })).toHaveCount(0);
    expect(await submitAt()).toBe(before);
    hold.open();
    await expect(checking).toHaveCount(0);
    await expect(s.time.locator("option").first()).toHaveText("10:00 – nelze");
    expect(await submitAt()).toBe(before);
  });

  test("lines that can never be had together say so, and no Product is said to set the time", async ({ page }) => {
    const s = await openPhoneEntry(page);
    await page.route(PLAN, async (route) => {
      const response = await route.fetch();
      const plan = await response.json();
      // The server's plan of a draft whose lines have no common time in 14 days.
      await route.fulfill({ response, json: plan.lines.length > 1 ? { ...plan, earliest: null, setBy: plan.lines[0].productId } : plan });
    });
    await addFromMenu(s, "Rohlík");
    await expect(s.reservation).toContainText("Vše nejdříve dnes v 10:00");
    await addFromMenu(s, "Houska");

    await expect(s.reservation).toContainText("Všechno najednou nelze v nejbližších 14 dnech vyzvednout.");
    await expect(s.reservation).not.toContainText("Čas určuje");
    await expect(s.reservation).not.toContainText("Vše nejdříve");
  });

  test("the selects remember the time the caller asked for, and say when a chosen time is no longer possible", async ({ page }) => {
    const s = await openPhoneEntry(page);
    const rohlik = await addFromMenu(s, "Rohlík");
    await expect(s.reservation).not.toContainText("Zvolený čas už není možný");

    // 9:30 tomorrow: today it has passed, so today shows its first time, and tomorrow has 9:30 again.
    await s.day.selectOption({ label: "zítra" });
    await s.time.selectOption("09:30");
    await s.day.selectOption({ label: "dnes" });
    await expect(s.time).toHaveValue("10:00");
    await s.day.selectOption({ label: "zítra" });
    await expect(s.time).toHaveValue("09:30");

    // A chosen time that cannot be booked any more (the page was left open): the plan's time is shown and it is said.
    await page.evaluate(
      ([key, id]) => sessionStorage.setItem(key as string, JSON.stringify({ l: [[id, 1]], p: ["2026-11-30", "09:00"] })),
      [DRAFT_KEY, rohlik],
    );
    await page.reload();
    await expect(s.reservation).toContainText("Zvolený čas už není možný. Nastavený je nejbližší.");
    await expect(s.day).toHaveValue("2026-12-01");
    await expect(s.time).toHaveValue("10:00");
    await s.day.selectOption({ label: "zítra" });
    await expect(s.reservation).not.toContainText("Zvolený čas už není možný");
  });

  test("a page that stays open asks for the availability and the menu again, after a minute and on coming back", async ({ page }) => {
    await page.clock.install();
    const s = await openPhoneEntry(page);
    const plans: string[] = [];
    let refreshes = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/staff/phone-entry/plan")) plans.push(request.url());
      else if (request.url().includes("/staff/telefon") && request.url().includes("_rsc=")) refreshes++;
    });
    const press = () => s.reservation.getByRole("heading", { name: "Rezervace", level: 2 }).click();

    // A fresh page asks for nothing on a click.
    await press();
    await page.waitForTimeout(300);
    expect(plans).toHaveLength(0);

    // Two minutes later the first press asks again (and reads the menu with its prices again), a second one right after does not.
    await page.clock.fastForward(120_000);
    await press();
    await expect.poll(() => plans.length).toBe(1);
    await expect.poll(() => refreshes).toBeGreaterThan(0);
    const reads = refreshes;
    await press();
    await page.keyboard.press("Shift");
    await page.waitForTimeout(500);
    expect(plans).toHaveLength(1);
    expect(refreshes).toBe(reads);

    // Coming back to the tab asks at once, whatever the age.
    await page.evaluate(() => {
      for (const state of ["hidden", "visible"]) {
        Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
    await expect.poll(() => plans.length).toBe(2);

    // A key press counts as well.
    await page.clock.fastForward(120_000);
    await page.keyboard.press("Shift");
    await expect.poll(() => plans.length).toBe(3);
  });

  test("the quantity of a line applies while typing, is brought into 1 to 100 with a hint, and comes back when left empty", async ({ page }) => {
    const s = await openPhoneEntry(page);
    await addFromMenu(s, "Rohlík", 5);
    const quantity = s.reservation.getByLabel("Množství: Rohlík");
    const hint = s.reservation.getByText("Zadejte 1 až 100 ks.");
    await expect(s.total).toHaveText(/^22,50\sKč$/); // 5 x 4,50 Kč

    // 20, then digit by digit back to 2: the line holds 2, not what a half-typed number was.
    await quantity.fill("20");
    await expect(s.total).toHaveText(/^90\sKč$/);
    await quantity.press("Backspace");
    await expect(quantity).toHaveValue("2");
    await expect(s.total).toHaveText(/^9\sKč$/);
    await expect(hint).toHaveCount(0);

    // Empty while typing changes nothing; leaving it empty gives back what the line had when the editing began (5).
    await quantity.press("Backspace");
    await expect(quantity).toHaveValue("");
    await expect(s.total).toHaveText(/^9\sKč$/);
    await quantity.press("Tab");
    await expect(quantity).toHaveValue("5");
    await expect(s.total).toHaveText(/^22,50\sKč$/);

    // 150 is brought to 100 and says so while the field is edited; Enter ends the editing.
    await quantity.fill("150");
    await expect(s.total).toHaveText(/^450\sKč$/);
    await expect(hint).toBeVisible();
    await quantity.press("Enter");
    await expect(quantity).not.toBeFocused();
    await expect(quantity).toHaveValue("100");
    await expect(hint).toHaveCount(0);

    // 0 is brought to 1.
    await quantity.fill("0");
    await expect(hint).toBeVisible();
    await expect(s.total).toHaveText(/^4,50\sKč$/);
    await quantity.press("Enter");
    await expect(quantity).toHaveValue("1");
  });

  test("the cards that change or remove a line, and starting the next call over", async ({ page }) => {
    const s = await openPhoneEntry(page);
    const rohlik = await addFromMenu(s, "Rohlík", 2);
    const bodies: unknown[] = [];
    const answers = [answer([roll(rohlik, "set", 5), roll(rohlik, "remove", 5)]), answer([roll(rohlik, "add", 1)])];
    await page.route(CHAT, async (route) => {
      bodies.push(route.request().postDataJSON());
      await route.fulfill({ json: answers.shift() });
    });

    await say(s, "rohlíky na 5");
    const cards = s.chat.getByRole("listitem");
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("V rezervaci: 2 ks");
    await cards.nth(0).getByRole("button", { name: "Změnit v rezervaci", exact: true }).click();
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toHaveValue("5");
    await expect(cards.nth(0)).toContainText("V rezervaci: 5 ks");
    await cards.nth(1).getByRole("button", { name: "Odebrat z rezervace", exact: true }).click();
    await expect(s.lines).toHaveCount(0);
    expect(bodies).toEqual([{ message: "rohlíky na 5", conversation: null, draft: { lines: [{ productId: rohlik, quantity: 2 }], pickup: null } }]);

    // The next call: a draft with a chosen pickup, a message, the caller's details and a refusal on the screen ...
    await say(s, "ještě rohlík");
    await expect(cards).toHaveCount(3); // the log keeps the first answer
    await cards.nth(2).getByRole("button", { name: "Přidat do rezervace: Rohlík", exact: true }).click();
    await expect(s.lines).toHaveCount(1);
    await s.day.selectOption({ label: "čt 10. 12." });
    await s.time.selectOption("14:30");
    await fill(s);
    await page.route(CREATE, (route) => route.fulfill({ status: 400, json: { error: "bad_request" } }));
    await s.create.click();
    await expect(s.alert).toBeVisible();
    await s.chat.getByLabel("Co si volající přeje").fill("a ještě");

    // ... and "Začít znovu" leaves nothing of it.
    await s.startOver.click();
    await expect(cards).toHaveCount(0);
    await expect(s.chat.getByLabel("Co si volající přeje")).toHaveValue("");
    await expect(s.lines).toHaveCount(0);
    await expect(s.day).toHaveValue("2026-12-01");
    await expect(s.time).toHaveValue("10:00");
    await expect(s.name).toHaveValue("");
    await expect(s.phone).toHaveValue("");
    await expect(s.alert).toHaveCount(0);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY)).toBeNull();
  });

  test("Enter in a contact field before the page runs puts nothing of the caller into the address, here and on the website", async ({
    page,
    browser,
    baseURL,
  }) => {
    const s = await openPhoneEntry(page);
    const rohlik = await addFromMenu(s, "Rohlík");
    const plain = await browser.newContext({ baseURL, javaScriptEnabled: false, storageState: await page.context().storageState(), locale: "cs-CZ" });
    const bare = await plain.newPage();
    const leaves = (url: string) => expect(decodeURIComponent(url)).not.toMatch(/Jana|777|name=|phone=/);

    await bare.goto("/staff/telefon");
    await bare.getByLabel("Jméno").fill("Jana Nováková");
    await bare.getByLabel("Telefon", { exact: true }).fill("777 123 456");
    await Promise.all([bare.waitForEvent("load"), bare.getByLabel("Telefon", { exact: true }).press("Enter")]);
    await leaves(bare.url());
    expect(new URL(bare.url()).pathname).toBe("/staff/telefon");

    // The website's checkout form had the same flaw: a cart with one line, the form without the script.
    await plain.addCookies([
      { name: "bakery8-cart", value: encodeURIComponent(serialize({ carts: [{ lines: [{ productId: rohlik, quantity: 1 }], pickup: null }] })), url: baseURL! },
    ]);
    await bare.goto("/kosik");
    const contact = bare.getByRole("region", { name: "Kontaktní údaje", exact: true });
    await contact.getByLabel("Jméno").fill("Jana Nováková");
    await contact.getByLabel("Telefon").fill("777 123 456");
    await Promise.all([bare.waitForEvent("load"), contact.getByLabel("Telefon").press("Enter")]);
    await leaves(bare.url());
    expect(new URL(bare.url()).pathname).toBe("/kosik");
    await plain.close();
  });

  test("when the assistant is down, the chat says so and a Product can still be added from the menu", async ({ page }) => {
    await page.route(CHAT, (route) => route.abort());
    const s = await openPhoneEntry(page);

    await say(s, "koláč");
    await expect(s.chat).toContainText("AI asistent je teď přetížený, vyberte prosím z menu");
    await expect(s.chat.getByLabel("Co si volající přeje")).toHaveValue("koláč");

    await addFromMenu(s, "Rohlík");
    await expect(s.lines).toHaveCount(1);
    await expect(s.reservation.getByLabel("Množství: Rohlík")).toHaveValue("1");
    await fitsTheScreen(page);
  });
});

// The evening feedback and the suggestions (ticket 23). Now is 10:00, so the morning runs are out of the oven. The second test
// sets tomorrow's Rohlík 06:00 for that day only and resets it, so the availability is as the seed made it.
test.describe("end of day", () => {
  test("Staff record the leftovers of a morning run on the evening form, and see them after a reload", async ({ page }) => {
    await signInTo(page, "/staff/peceni");
    await page.getByRole("navigation", { name: "Obsluha" }).getByRole("link", { name: "Večer" }).click();
    await expect(page).toHaveURL(/\/staff\/vecer$/);
    await expect(page.getByRole("heading", { name: "Večer: výsledky várek", level: 1 })).toBeVisible();
    await expect(page.getByTestId("day")).toContainText("1. prosince 2026");
    await expect(page.getByText("Nepočítejte kusy rezervací, které si nikdo nevyzvedl.")).toBeVisible();
    // No link to the future, and the 14:30 run is still to be baked.
    await expect(page.getByRole("link", { name: /Další den/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Rohlík 14:30" })).toHaveCount(0);

    const rohlik = page.getByTestId("evening-run").filter({ has: page.getByRole("heading", { name: "Rohlík 6:00", exact: true }) });
    await expect(rohlik.getByTestId("recorded")).toHaveCount(0);
    await rohlik.getByLabel("Zbylo kusů").fill("abc");
    await rohlik.getByRole("button", { name: "Zapsat" }).click();
    await expect(rohlik.getByRole("alert")).toContainText("Zbylo musí být celé číslo od 0 do");
    await expect(rohlik.getByLabel("Zbylo kusů")).toHaveValue("abc");

    await rohlik.getByLabel("Zbylo kusů").fill("12");
    await fitsTheScreen(page);
    await rohlik.getByRole("button", { name: "Zapsat" }).click();
    await expect(rohlik.getByRole("status")).toHaveText("Zapsáno.");
    await expect(rohlik.getByTestId("recorded")).toHaveText(/^Zapsáno: zbylo 12 z \d+$/);

    await page.reload();
    await expect(rohlik.getByTestId("recorded")).toHaveText(/^Zapsáno: zbylo 12 z \d+$/);

    // A time after now (10:00) is refused. The other answer replaces the first.
    await rohlik.getByLabel("Vyprodáno v").fill("11:00");
    await rohlik.getByRole("button", { name: "Zapsat" }).click();
    await expect(rohlik.getByRole("alert")).toContainText("nesmí být v budoucnosti");
    await rohlik.getByLabel("Vyprodáno v").fill("09:30");
    await rohlik.getByRole("button", { name: "Zapsat" }).click();
    await expect(rohlik.getByTestId("recorded")).toHaveText("Zapsáno: vyprodáno v 9:30");
  });

  test("the owner accepts the suggestion for the 06:00 Rohlíky for tomorrow only, sees it on the day page and sets it back", async ({ page }) => {
    await signInTo(page, "/staff/nastaveni/navrhy");
    await expect(page.getByRole("heading", { name: "Návrhy na pult", level: 1 })).toBeVisible();
    await expect(page.getByTestId("day")).toContainText("2. prosince 2026");
    await expect(page.getByRole("link", { name: /Předchozí den/ })).toHaveCount(0);

    const card = page.getByTestId("suggestion").filter({ has: page.getByRole("heading", { name: "Rohlík 6:00", exact: true }) });
    await expect(card).toContainText("Teď 120 ks");
    await expect(card.getByText(/vyprodáno v \d+:\d{2}/)).toHaveCount(4);
    await expect(card.getByLabel("Každou středu")).toBeChecked();
    const suggested = Number(await card.getByLabel("Návrh (ks)").inputValue());
    expect(suggested).toBeGreaterThan(120);
    await fitsTheScreen(page);

    await card.getByLabel("Jen 2. 12.").check();
    await card.getByRole("button", { name: "Přijmout" }).click();
    await expect(card.getByRole("status")).toHaveText("Přijato.");
    await expect(card).toContainText("Jen tento den");

    await page.goto("/staff/nastaveni/den?den=2026-12-02");
    const dayRun = page.getByTestId("day-run").filter({ has: page.getByRole("heading", { name: "Rohlík 6:00", exact: true }) });
    await expect(dayRun.getByLabel("Na pult (ks)")).toHaveValue(String(suggested));
    await expect(dayRun).toContainText("Standardně 120 ks");
    await expect(dayRun).toContainText("Jen tento den");

    // As the seed made it.
    await dayRun.getByRole("button", { name: "Zpět na standard" }).click();
    await expect(dayRun.getByLabel("Na pult (ks)")).toHaveValue("120");
    await expect(dayRun).not.toContainText("Jen tento den");
  });
});

// The recipes and the Shopping List (ticket 24). The test adds an ingredient to the Rohlík and takes it away again, so the demo is as the seed made it.
test.describe("recipes", () => {
  test("the owner adds an ingredient to a recipe and sees it on the Shopping List, which follows the number of days", async ({ page }) => {
    await signInTo(page, "/staff/prehled");
    await page.getByRole("link", { name: "Nákupní seznam" }).click();
    await expect(page).toHaveURL(/\/staff\/prehled\/nakup$/);
    await expect(page.getByRole("heading", { name: "Nákupní seznam", level: 1 })).toBeVisible();

    // Tomorrow on, 7 days by default; the demo has a recipe for every Product, and the flour of every Product is one line.
    await expect(page.getByTestId("range")).toHaveText("od 2. 12. do 8. 12.");
    await expect(page.getByLabel("Počet dní")).toHaveValue("7");
    const lines = page.getByTestId("shopping-lines");
    await expect(lines.getByRole("row", { name: /^Mouka hladká/ })).toHaveCount(1);
    await expect(lines.getByRole("row", { name: /^Zázvor/ })).toHaveCount(0);
    await expect(page.getByTestId("without-recipe")).toHaveCount(0);
    await fitsTheScreen(page);

    await page.getByLabel("Počet dní").fill("3");
    await page.getByRole("button", { name: "Zobrazit" }).click();
    await expect(page).toHaveURL(/\/staff\/prehled\/nakup\?dni=3$/);
    await expect(page.getByTestId("range")).toHaveText("od 2. 12. do 4. 12.");
    // A number of days that is no number from 1 to 13 shows the default.
    await page.goto("/staff/prehled/nakup?dni=99");
    await expect(page.getByTestId("range")).toHaveText("od 2. 12. do 8. 12.");

    // The recipe of the Rohlík: a wrong amount is refused, a right one is saved.
    await page.goto("/staff/nastaveni");
    await page.getByRole("link", { name: /^Rohlík\s/ }).click();
    await expect(page.getByRole("heading", { name: /^Recept/, level: 2 })).toBeVisible();
    const rows = page.getByTestId("recipe-row");
    await expect(rows.first().locator('input[name="name"]')).toHaveValue("Mouka hladká");
    const seeded = await rows.count();

    // "+" on a row adds an empty row right below it, with the focus in its first field; "−" on it takes it away again,
    // and the focus goes to the row above. The buttons are a touch target on the phone.
    await rows.first().getByRole("button", { name: "Přidat řádek pod" }).click();
    await expect(rows).toHaveCount(seeded + 1);
    const inserted = rows.nth(1);
    await expect(inserted.locator('input[name="name"]')).toHaveValue("");
    await expect(inserted.locator('input[name="name"]')).toBeFocused();
    await expect(rows.nth(2).locator('input[name="name"]')).not.toHaveValue("");
    for (const name of ["Přidat řádek pod", "Odebrat řádek"]) {
      const box = await inserted.getByRole("button", { name }).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await inserted.locator('input[name="name"]').fill("Sůl");
    await inserted.locator('input[name="amount"]').fill("1");
    await fitsTheScreen(page);
    await inserted.getByRole("button", { name: "Odebrat řádek" }).click();
    await expect(rows).toHaveCount(seeded);
    await expect(rows.first().locator('input[name="name"]')).toBeFocused();

    // The new row for the Zázvor goes below the last one.
    await rows.last().getByRole("button", { name: "Přidat řádek pod" }).click();
    await expect(rows).toHaveCount(seeded + 1);
    const row = rows.last();
    await expect(row.locator('input[name="name"]')).toBeFocused();
    await row.locator('input[name="name"]').fill("Zázvor");
    await row.locator('input[name="amount"]').fill("abc");
    await fitsTheScreen(page);
    await page.getByRole("button", { name: "Uložit recept" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Množství" })).toContainText("Množství musí být číslo větší než 0");
    await expect(row.locator('input[name="amount"]')).toHaveValue("abc");

    await row.locator('input[name="amount"]').fill("0,5");
    await page.getByRole("button", { name: "Uložit recept" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Recept" })).toHaveText("Recept je uložený.");
    await page.reload();
    await expect(page.locator('input[name="name"][value="Zázvor"]')).toHaveCount(1);

    await page.goto("/staff/prehled/nakup");
    await expect(lines.getByRole("row", { name: /^Zázvor\s+\d+(,\d+)? (g|kg)$/ })).toHaveCount(1);

    // Taken away again with "−", so saving the Rohlík without it leaves the recipe as the seed had it.
    await page.goto("/staff/nastaveni");
    await page.getByRole("link", { name: /^Rohlík\s/ }).click();
    const zazvor = page.getByTestId("recipe-row").filter({ has: page.locator('input[name="name"][value="Zázvor"]') });
    await zazvor.getByRole("button", { name: "Odebrat řádek" }).click();
    await expect(zazvor).toHaveCount(0);
    await page.getByRole("button", { name: "Uložit recept" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Recept" })).toHaveText("Recept je uložený.");
    await page.reload();
    await expect(page.getByTestId("recipe-row")).toHaveCount(seeded);
    await page.goto("/staff/prehled/nakup");
    await expect(lines.getByRole("row", { name: /^Zázvor/ })).toHaveCount(0);
  });
});

// LAST on purpose: it changes the demo (a new Product with a run, one day's own Counter Stock, the
// after-Cutoff share), and the tests above and the other specs rely on the demo as it was seeded.
test("the owner edits the catalog, the Standard Schedule, one day's Counter Stock and the limits", async ({ page, browser, baseURL }) => {
  await signInTo(page, "/staff/nastaveni");

  // The Products by category, with their prices.
  await expect(page.getByRole("heading", { name: "Výrobky", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Rohlík\s/ })).toContainText("4,50 Kč");
  // The demo Products come translated: no "Chybí překlady" badge, and the English text is in the editor.
  await expect(page.getByText("Chybí překlady")).toHaveCount(0);
  await fitsTheScreen(page);
  await page.getByRole("link", { name: /^Rohlík\s/ }).click();
  await expect(page.getByLabel("Název (English)")).toHaveValue("Rohlík (crescent roll)");
  await page.goBack();

  // A new Product: it is saved, translated by the fake model, and its own page opens.
  await page.getByRole("link", { name: "Přidat výrobek" }).click();
  await expect(page).toHaveURL(/\/staff\/nastaveni\/vyrobky\/novy$/);
  await page.getByLabel("Název česky").fill("Perníková chaloupka");
  await page.getByLabel("Krátký popis česky").fill("Chaloupka z medového perníku.");
  await page.getByLabel("Kategorie").selectOption({ label: "Sladké pečivo" });
  await page.getByLabel("Cena v Kč včetně DPH").fill("149");
  await fitsTheScreen(page);
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/nastaveni\/vyrobky\/\d+$/);
  const productUrl = page.url();
  await expect(page.getByRole("heading", { name: "Perníková chaloupka", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Název (English)")).toHaveValue("Perníková chaloupka (en)");
  await expect(page.getByLabel("Název (Українська)")).toHaveValue("Perníková chaloupka (uk)");
  await fitsTheScreen(page);

  // The owner edits a translation; it is still there after a reload.
  await page.getByLabel("Název (English)").fill("Gingerbread house");
  await page.getByRole("button", { name: "Uložit překlady" }).click();
  await expect(page.getByRole("status")).toHaveText("Uloženo.");
  await page.reload();
  await expect(page.getByLabel("Název (English)")).toHaveValue("Gingerbread house");

  // The Product has no Bake Run yet, so it cannot be reserved. Add one: 7:00 every day, 12 h, 10 pieces.
  await expect(page.getByText("Výrobek zatím nemá žádnou várku")).toBeVisible();

  // Phone entry greys it out, says why and offers no "+".
  await page.goto("/staff/telefon");
  const picker = page.getByRole("region", { name: "Přidat z menu", exact: true });
  await picker.getByLabel("Hledat v menu").fill("chaloupka");
  await expect(picker.getByText(/^Perníková chaloupka – 149\sKč \(nelze v nejbližších 14 dnech\)$/)).toBeVisible();
  await expect(picker.getByRole("button")).toHaveCount(0);
  await page.goto(productUrl);
  await page.getByRole("link", { name: "Upravit várky" }).click();
  await expect(page).toHaveURL(/\/staff\/nastaveni\/rozvrh\/\d+$/);
  const add = page.getByRole("region", { name: "Přidat várku" });
  await add.getByLabel("Čas z pece").fill("07:00");
  await add.getByLabel("Uzávěrka (hodin předem)").fill("12");
  await add.getByLabel("Na pult (ks)").fill("10");
  await fitsTheScreen(page);
  await add.getByRole("button", { name: "Přidat várku" }).click();
  const run = page.getByRole("region", { name: "Várka 7:00" });
  await expect(run).toBeVisible();
  await expect(run.getByLabel("Na pult (ks)")).toHaveValue("10");
  await fitsTheScreen(page);

  // A server error keeps what was typed: a Product with Counter Stock cannot be made to order.
  await page.goto(productUrl);
  await page.getByLabel("Název česky").fill("Perníková chaloupka na zakázku");
  await page.getByLabel("Na zakázku (nic na pult)").check();
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Výrobek na zakázku nemá nic na pult" })).toBeVisible();
  await expect(page.getByLabel("Název česky")).toHaveValue("Perníková chaloupka na zakázku");
  await expect(page.getByLabel("Na zakázku (nic na pult)")).toBeChecked();
  await page.reload();
  await expect(page.getByLabel("Název česky")).toHaveValue("Perníková chaloupka");

  // A number typed for one day and not saved does not travel to the next day.
  const rohlik = page.getByLabel("Na pult (ks): Rohlík 14:30");
  await page.goto("/staff/nastaveni/den");
  await rohlik.fill("77");
  await page.getByRole("link", { name: "Další den" }).click();
  await expect(page).toHaveURL(/\/staff\/nastaveni\/den\?den=2026-12-02$/);
  await expect(page.getByTestId("day")).toContainText("2. prosince 2026");
  await expect(rohlik).toHaveValue("60");

  // Tomorrow's Counter Stock of this run only: 25 instead of 10.
  const dayRun = page.getByTestId("day-run").filter({ hasText: "Perníková chaloupka 7:00" });
  await expect(dayRun).toContainText("Standardně 10 ks");
  await dayRun.getByLabel("Na pult (ks)").fill("25");
  await fitsTheScreen(page);
  await dayRun.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dayRun.getByRole("status")).toHaveText("Uloženo.");
  await expect(dayRun).toContainText("Jen tento den");
  await expect(dayRun.getByLabel("Na pult (ks)")).toHaveValue("25");
  await fitsTheScreen(page);

  // The Standard Schedule lists the run, and fits the screen too.
  await page.goto("/staff/nastaveni/rozvrh");
  await expect(page.getByRole("heading", { name: "Standardní rozvrh", level: 1 })).toBeVisible();
  await expect(page.getByText("7:00 · denně · uzávěrka 12 h předem · na pult 10 ks")).toBeVisible();
  await fitsTheScreen(page);

  // The Bake Plan of tomorrow has the run with that number.
  await page.goto("/staff/peceni?den=2026-12-02");
  await expect(page.getByTestId("bake-run").filter({ hasText: "Perníková chaloupka 7:00 — 25 (25 + 0 rezervací)" })).toHaveCount(1);

  // The limits: the after-Cutoff share 50 % -> 25 %.
  await page.goto("/staff/nastaveni/limity");
  await expect(page.getByLabel("Kolik procent pultu smí vzít rezervace")).toHaveValue("50");
  await page.getByLabel("Kolik procent pultu smí vzít rezervace").fill("25");
  await fitsTheScreen(page);
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Uloženo.");
  await page.reload();
  await expect(page.getByLabel("Kolik procent pultu smí vzít rezervace")).toHaveValue("25");

  // An English Customer sees the translation the owner edited.
  const english = await browser.newContext({ baseURL, locale: "en-US" });
  const menu = await english.newPage();
  await menu.goto("/");
  await expect(menu.getByText("Rohlík (crescent roll)").first()).toBeVisible(); // a demo translation
  // The new Product is last in its Category, further down than the first 20 cards: a link with the search finds it.
  await menu.goto("/?q=gingerbread");
  await expect(menu.getByText("Gingerbread house").first()).toBeVisible();
  await english.close();
});
