import { expect, type Locator, type Page, test } from "@playwright/test";
import { chatOf, say } from "../tests/support/assistant-page";
import { quantity, reserve } from "../tests/support/cart-page";
import { addToCart } from "../tests/support/menu";

// The floating Cart and chat widgets of the Customer pages (the redesign's ticket 05). The answers of the assistant are
// stubbed with `page.route(...).fulfill`, so no message counts against the 30 per 10 minutes of the one e2e IP. The
// project is a phone (Pixel 7); the tests of a wide screen say so.
test.use({ locale: "cs-CZ" });

const cartButton = (page: Page, name: string | RegExp = /^Košík/) =>
  page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
const chatButton = (page: Page) => page.getByRole("button", { name: "AI asistent", exact: true });
const cartPanel = (page: Page) => page.getByRole("dialog", { name: "Košík", exact: true });
const chatPanel = (page: Page) => page.getByRole("dialog", { name: "AI asistent", exact: true });

/** The line of a Product in the Cart panel. */
const line = (panel: Locator, name: string) => panel.getByRole("listitem").filter({ hasText: name });

const wide = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false };

const answer = {
  kind: "answer",
  reply: "Tady jsou koláče.",
  notes: [],
  cards: [
    {
      productId: 1,
      name: "Makový koláč",
      description: "Popis výrobku.",
      price: "35 Kč",
      photo: null,
      phrase: "koláč",
      quantity: 1,
      action: "add",
    },
  ],
  question: null,
  conversation: { requests: [], messages: [{ role: "assistant", content: "první" }], lastCards: [], failedAttempts: 0 },
};

async function stubAssistant(page: Page): Promise<void> {
  await page.route("**/api/assistant", (route) => route.fulfill({ json: answer }));
}

/**
 * Holds the assistant's answer back until the test lets it go, and keeps the bodies of the requests. Only the first
 * request is held; the ones after it are answered at once.
 */
function holdAnswer(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const bodies: { message: string; conversation: unknown }[] = [];
  void page.route("**/api/assistant", async (route) => {
    bodies.push(route.request().postDataJSON());
    await gate;
    await route.fulfill({ json: answer });
  });
  return { release, bodies };
}

/** A long name must stay in one piece: it keeps the width of a few letters, whatever the row holds beside it. */
async function longNameLine(page: Page) {
  await page.goto("/");
  await addToCart(page, "Ořechový chléb s rozinkami");
  await cartButton(page, "Košík: 1 ks").click();
  const row = line(cartPanel(page), "Ořechový chléb s rozinkami");
  const name = (await row.getByText("Ořechový chléb s rozinkami", { exact: true }).boundingBox())!;
  const stepper = (await row.getByRole("group").boundingBox())!;
  const remove = (await row.getByRole("button", { name: "Odebrat" }).boundingBox())!;
  return { name, stepper, remove };
}

test.describe("on a wide screen", () => {
  test.use(wide);

  test("the Cart widget changes the lines of the Cart and leads to the Cart page", async ({ page }) => {
    await page.goto("/");
    await expect(cartButton(page, "Košík")).toBeVisible(); // empty: no count in its name
    await addToCart(page, "Rohlík");
    await addToCart(page, "Houska");

    await cartButton(page, "Košík: 2 ks").click();
    const panel = cartPanel(page);
    await expect(panel).toBeVisible();
    await expect(cartButton(page, "Košík: 2 ks")).toHaveAttribute("aria-expanded", "true");

    // The lines, in the order of the Cart, with the unit price, the line total and no parts or pickup.
    await expect(panel.getByRole("listitem")).toHaveCount(2);
    await expect(panel.getByRole("listitem").first()).toContainText("Rohlík");
    await expect(line(panel, "Rohlík")).toContainText(/4,50\s*Kč/);
    await expect(panel).not.toContainText("Vyzvednutí");
    await expect(panel).not.toContainText("Rezervace");
    await expect(line(panel, "Rohlík").getByRole("button", { name: "Ubrat jeden kus" })).toBeDisabled();

    await line(panel, "Rohlík").getByRole("button", { name: "Přidat jeden kus" }).click();
    await expect(quantity(panel, "Rohlík", 2)).toBeVisible();
    await expect(line(panel, "Rohlík")).toContainText(/9\s*Kč/);
    await expect(cartButton(page, "Košík: 3 ks")).toBeVisible();
    await expect(panel).toContainText("Celkem · 3 ks"); // the panel stays open

    await line(panel, "Rohlík").getByRole("button", { name: "Ubrat jeden kus" }).click();
    await expect(quantity(panel, "Rohlík", 1)).toBeVisible();

    await line(panel, "Houska").getByRole("button", { name: "Odebrat" }).click();
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    await expect(panel).toContainText("Celkem · 1 ks");
    await expect(cartButton(page, "Košík: 1 ks")).toBeVisible();

    await panel.getByRole("link", { name: "K rezervaci" }).click();
    await expect(page).toHaveURL("/kosik");
    await expect(page.getByRole("heading", { level: 1, name: "Košík", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: /^Rezervace/ })).toContainText("Rohlík");
    await expect(cartPanel(page)).toBeHidden();

    // And on to the Reservation.
    await reserve(page);
    await expect(page.getByRole("region", { name: "Co si odnesete" })).toContainText("Rohlík, 1 ks");
    await page.getByRole("button", { name: "Zrušit rezervaci" }).click(); // the seed's availability stays as it was
    await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  });

  test("an empty Cart says so, and the header of the panel leads to the Cart page", async ({ page }) => {
    await page.goto("/");
    await cartButton(page, "Košík").click();
    const panel = cartPanel(page);
    await expect(panel.getByText("Košík je prázdný.")).toBeVisible();
    await expect(panel.getByRole("link", { name: "K rezervaci" })).toHaveCount(0);

    await panel.getByRole("link", { name: "Otevřít celý" }).click();
    await expect(page).toHaveURL("/kosik");
    await expect(cartPanel(page)).toBeHidden();
  });

  test("opening the chat closes the Cart panel; the conversation is the one of /asistent", async ({ page }) => {
    await stubAssistant(page);
    await page.goto("/");
    await addToCart(page, "Rohlík");

    await cartButton(page, "Košík: 1 ks").click();
    await expect(cartPanel(page)).toBeVisible();
    await chatButton(page).click();
    await expect(chatPanel(page)).toBeVisible();
    await expect(cartPanel(page)).toBeHidden();
    await expect(cartButton(page, "Košík: 1 ks")).toHaveAttribute("aria-expanded", "false");
    await expect(chatButton(page)).toHaveAttribute("aria-expanded", "true");

    // The chat's own heading is not shown a second time under the panel's header.
    await expect(chatPanel(page).getByRole("heading", { name: "AI asistent" })).toHaveCount(1);
    const chat = await say(page, "koláč");
    await expect(chat.getByText("Tady jsou koláče.")).toBeVisible();
    await expect(chat.getByRole("heading", { name: "Makový koláč", exact: true })).toBeVisible();

    // Closed and opened again: the same conversation, read from the storage.
    await chatButton(page).click();
    await expect(chatPanel(page)).toBeHidden();
    await chatButton(page).click();
    await expect(chatOf(page).getByText("Vy: koláč", { exact: true })).toBeVisible();

    await chatPanel(page).getByRole("link", { name: "Celá stránka" }).click();
    await expect(page).toHaveURL("/asistent");
    await expect(chatPanel(page)).toBeHidden();
    const full = chatOf(page);
    await expect(full.getByText("Vy: koláč", { exact: true })).toBeVisible();
    await expect(full.getByText("Tady jsou koláče.")).toBeVisible();
    await expect(full.getByRole("heading", { name: "Makový koláč", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "AI asistent", exact: true })).toBeVisible();
  });

  test("an answer on its way is written when the chat panel is closed meanwhile", async ({ page }) => {
    const held = holdAnswer(page);
    await page.goto("/");
    await chatButton(page).click();
    await say(page, "koláč");
    await expect(chatOf(page).getByText("Vy: koláč", { exact: true })).toBeVisible();
    await chatButton(page).click();
    await expect(chatPanel(page)).toBeHidden();

    const arrived = page.waitForResponse("**/api/assistant");
    held.release();
    await arrived;
    await chatButton(page).click();
    const chat = chatOf(page);
    await expect(chat.getByText("Vy: koláč", { exact: true })).toBeVisible();
    await expect(chat.getByText("Tady jsou koláče.")).toBeVisible();
    await expect(chat.getByRole("button", { name: "Odeslat", exact: true })).toBeEnabled();
  });

  test("an answer on its way when the Customer follows \"Celá stránka\" arrives on /asistent, and the next message has it", async ({
    page,
  }) => {
    const held = holdAnswer(page);
    await page.goto("/");
    await chatButton(page).click();
    await say(page, "koláč");
    await chatPanel(page).getByRole("link", { name: "Celá stránka" }).click();
    await expect(page).toHaveURL("/asistent");

    const chat = chatOf(page);
    await expect(chat.getByText("Vy: koláč", { exact: true })).toBeVisible();
    await expect(chat.getByRole("button", { name: "Hledám…", exact: true })).toBeDisabled(); // still on its way
    held.release();
    await expect(chat.getByText("Tady jsou koláče.")).toBeVisible();
    await expect(chat.getByRole("heading", { name: "Makový koláč", exact: true })).toBeVisible();

    await say(page, "a rohlík");
    await expect(chat.getByText("Vy: a rohlík", { exact: true })).toBeVisible();
    await expect.poll(() => held.bodies.length).toBe(2);
    expect(held.bodies[0]).toMatchObject({ message: "koláč", conversation: null });
    expect(held.bodies[1]).toMatchObject({ message: "a rohlík", conversation: answer.conversation });
  });

  /** The panel is above the buttons, 400 wide, and its tail is centred over the open button, wherever that button is. */
  async function expectFloating(page: Page, open: Locator, panel: Locator) {
    await open.click();
    await expect(panel).toBeVisible();
    const button = (await open.boundingBox())!;
    const box = (await panel.boundingBox())!;
    expect(button.width).toBe(56);
    expect(button.height).toBe(56);
    expect(box.width).toBe(400);
    expect(box.height).toBeGreaterThan(300);
    expect(box.height).toBeLessThanOrEqual(560);
    expect(box.y + box.height).toBeLessThanOrEqual(button.y); // above the buttons
    expect(box.x + box.width).toBeLessThanOrEqual(1280);

    const tail = (await panel.getByTestId("widget-tail").boundingBox())!;
    expect(Math.abs(tail.x + tail.width / 2 - (button.x + button.width / 2))).toBeLessThanOrEqual(2);
    expect(Math.abs(tail.y + tail.height / 2 - (box.y + box.height))).toBeLessThanOrEqual(2);
  }

  test("the panel floats above its button, and the tail under it points at the open button", async ({ page }) => {
    await page.goto("/");
    await expectFloating(page, cartButton(page, "Košík"), cartPanel(page));
    await expectFloating(page, chatButton(page), chatPanel(page));
    // The Cart is left of the chat.
    expect((await cartButton(page, "Košík").boundingBox())!.x).toBeLessThan((await chatButton(page).boundingBox())!.x);
  });

  test("on /asistent, where the chat button is not, the Cart button is the right one and its tail points at it", async ({ page }) => {
    await page.goto("/asistent");
    await expect(chatButton(page)).toHaveCount(0);
    await expectFloating(page, cartButton(page, "Košík"), cartPanel(page));
  });

  for (const [name, button, panel] of [
    ["Cart", (page: Page) => cartButton(page, "Košík"), cartPanel],
    ["chat", chatButton, chatPanel],
  ] as const) {
    test(`the ${name} panel closes with Escape, with its close button and with a second click on its button, and the focus goes back to the button`, async ({
      page,
    }) => {
      await page.goto("/");
      await button(page).click();
      await expect(panel(page)).toBeVisible();
      // The focus moved into the panel.
      await expect(panel(page).locator(":focus")).toHaveCount(1);

      await page.keyboard.press("Escape");
      await expect(panel(page)).toBeHidden();
      await expect(button(page)).toHaveAttribute("aria-expanded", "false");
      await expect(button(page)).toBeFocused();

      await button(page).click();
      await panel(page).getByRole("button", { name: "Zavřít", exact: true }).click();
      await expect(panel(page)).toBeHidden();
      await expect(button(page)).toBeFocused();

      await button(page).click();
      await expect(panel(page)).toBeVisible();
      await button(page).click();
      await expect(panel(page)).toBeHidden();
    });
  }

  test("a long name stays on one row with the stepper and the total in the 400px panel", async ({ page }) => {
    const { name, stepper, remove } = await longNameLine(page);
    expect(name.width).toBeGreaterThanOrEqual(80);
    expect(stepper.y).toBeLessThan(name.y + name.height);
    expect(remove.y).toBeLessThan(name.y + name.height);
  });
});

test.describe("on a phone", () => {
  test("a panel is a bottom sheet of about 90% of the height, and the page behind it does not scroll", async ({ page }) => {
    await page.goto("/");
    await addToCart(page, "Rohlík");

    // Control: without a sheet the wheel scrolls the page.
    await page.mouse.move(200, 300);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, 0));

    for (const [open, panel] of [
      [cartButton(page, "Košík: 1 ks"), cartPanel(page)],
      [chatButton(page), chatPanel(page)],
    ] as const) {
      await open.click();
      await expect(panel).toBeVisible();
      const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      const box = (await panel.boundingBox())!;
      expect(box.width).toBe(viewport.width);
      expect(box.height / viewport.height).toBeGreaterThan(0.88);
      expect(box.height / viewport.height).toBeLessThan(0.92);
      expect(Math.round(box.y + box.height)).toBe(viewport.height); // at the bottom
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");

      await page.mouse.move(200, 40); // over the dimmed page
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);

      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(open).toBeFocused();
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    }
  });

  test("the buttons of a Cart line and of a chat card are at least 40px, and a line fits the sheet", async ({ page }) => {
    await stubAssistant(page);
    await page.goto("/");
    await addToCart(page, "Rohlík", 2);

    await cartButton(page, "Košík: 2 ks").click();
    const panel = cartPanel(page);
    const row = line(panel, "Rohlík");
    for (const name of ["Ubrat jeden kus", "Přidat jeden kus", "Odebrat"]) {
      const box = (await row.getByRole("button", { name }).boundingBox())!;
      expect(box.width, name).toBeGreaterThanOrEqual(40);
      expect(box.height, name).toBeGreaterThanOrEqual(40);
    }
    // Nothing of the line is outside it, and the line is not wider than the sheet.
    expect(await row.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    const sheet = (await panel.boundingBox())!;
    const rowBox = (await row.boundingBox())!;
    expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(sheet.x + sheet.width);

    await page.keyboard.press("Escape");
    await chatButton(page).click();
    const chat = await say(page, "koláč");
    const add = chat.getByRole("button", { name: "Přidat do košíku: Makový koláč" });
    await expect(add).toBeVisible();
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    expect((await chat.getByRole("spinbutton", { name: "Množství" }).boundingBox())!.height).toBe(46);
  });

  test("the close button and a tap on the dimmed page close the sheet", async ({ page }) => {
    await page.goto("/");
    await cartButton(page, "Košík").click();
    await cartPanel(page).getByRole("button", { name: "Zavřít", exact: true }).click();
    await expect(cartPanel(page)).toBeHidden();

    await chatButton(page).click();
    await expect(chatPanel(page)).toBeVisible();
    await page.mouse.click(200, 40);
    await expect(chatPanel(page)).toBeHidden();
  });

  test.describe("narrower than a Pixel 7", () => {
    test.use({ viewport: { width: 375, height: 700 } });

    test("a long name keeps a readable width, and the stepper and the total go to a second row", async ({ page }) => {
      const { name, stepper, remove } = await longNameLine(page);
      expect(name.width).toBeGreaterThanOrEqual(80);
      expect(stepper.y).toBeGreaterThanOrEqual(name.y + name.height);
      expect(remove.y).toBeGreaterThanOrEqual(name.y + name.height);
    });
  });
});

test.describe("where the widgets are", () => {
  test("the Cart button is not on /kosik and the chat button is not on /asistent", async ({ page }) => {
    await page.goto("/");
    await expect(cartButton(page, "Košík")).toBeVisible();
    await expect(chatButton(page)).toBeVisible();

    await page.goto("/kosik");
    await expect(page.getByRole("heading", { level: 1, name: "Košík", exact: true })).toBeVisible();
    await expect(cartButton(page)).toHaveCount(0);
    await expect(chatButton(page)).toBeVisible();

    await page.goto("/asistent");
    await expect(chatOf(page)).toBeVisible();
    await expect(chatButton(page)).toHaveCount(0);
    await expect(cartButton(page, "Košík")).toBeVisible();
  });

  test("the old floating link is gone, and the Staff pages have no widgets", async ({ page }) => {
    await page.goto("/");
    await addToCart(page, "Rohlík");
    await expect(page.getByRole("link", { name: /^Košík/ })).toHaveCount(0); // on a phone the header's link is in the burger
    await expect(cartButton(page, "Košík: 1 ks")).toBeVisible();

    await page.goto("/staff/prihlaseni");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(cartButton(page)).toHaveCount(0);
    await expect(chatButton(page)).toHaveCount(0);
  });
});
