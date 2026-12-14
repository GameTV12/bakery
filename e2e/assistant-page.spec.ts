import { expect, type Page, test } from "@playwright/test";
import { chatOf, openAssistant, say } from "../tests/support/assistant-page";
import { openCart } from "../tests/support/cart-page";

// The assistant page /asistent keeps its conversation in sessionStorage ("bakery8-assistant"): the entries it shows and
// the state that goes back to the server. The answers here are stubbed (no model, no message counted against the 30
// per 10 minutes of the one e2e IP); the real model's answers are in smoke.spec.ts.
test.use({ locale: "cs-CZ" });

const KEY = "bakery8-assistant";

const card = (name: string) => ({
  productId: 1,
  name,
  description: "Popis výrobku.",
  price: "35 Kč",
  photo: null,
  phrase: "koláč",
  quantity: 1,
  action: "add",
});
const conversation = (mark: string) => ({
  requests: [],
  messages: [{ role: "assistant", content: mark }],
  lastCards: [],
  failedAttempts: 0,
});
const answer = (mark: string) => ({
  kind: "answer",
  reply: "Tady jsou koláče.",
  notes: [],
  cards: [card("Makový koláč"), card("Tvarohový koláč")],
  question: null,
  conversation: conversation(mark),
});

/** Answers every message of the page with `answers` in turn, and gives the bodies the page sent. */
async function stub(page: Page, answers: unknown[]): Promise<unknown[]> {
  const bodies: unknown[] = [];
  await page.route("**/api/assistant", async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: answers.shift() });
  });
  return bodies;
}

test("the page is a centred column with the chat under its h1, and the menu has no chat", async ({ page }) => {
  await page.goto("/asistent");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "AI asistent", exact: true })).toBeVisible();
  const chat = chatOf(page);
  await expect(chat.getByText("Zatím nic.")).toBeVisible();
  const box = (await chat.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(760);

  await page.setViewportSize({ width: 1280, height: 900 });
  const wide = (await chat.boundingBox())!;
  expect(wide.width).toBeLessThanOrEqual(760);
  expect(wide.width).toBeGreaterThan(700);
  expect(Math.abs(wide.x + wide.width / 2 - 640)).toBeLessThan(2); // centred

  await page.goto("/");
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Rohlík", exact: true }) })).toBeVisible();
  await expect(page.getByRole("region", { name: "AI asistent", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Vaše zpráva")).toHaveCount(0);
});

test("the header's AI asistent item comes before Košík, is the current page on /asistent, and is in the burger's sheet", async ({ page }) => {
  await page.goto("/");
  const burger = page.getByRole("button", { name: "Menu", exact: true });
  const sheet = page.getByRole("dialog", { name: "Menu", exact: true });
  await burger.click();
  const assistant = sheet.getByRole("link", { name: "AI asistent", exact: true });
  await expect(assistant).toHaveAttribute("href", "/asistent");
  await expect(assistant).not.toHaveAttribute("aria-current", "page");
  const links = await sheet.getByRole("link").allInnerTexts();
  expect(links.findIndex((text) => text.includes("AI asistent"))).toBeLessThan(links.findIndex((text) => text.includes("Košík")));
  await assistant.click();
  await expect(page).toHaveURL("/asistent");

  await burger.click();
  await expect(sheet.getByRole("link", { name: "AI asistent", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).not.toHaveAttribute("aria-current", "page");
});

test("keeps the conversation, with its cards, over a trip to the menu and back through the header", async ({ page }) => {
  await stub(page, [answer("první")]);
  await page.goto("/asistent");
  const chat = await say(page, "koláč");
  await expect(chat.getByRole("heading", { name: "Makový koláč", exact: true })).toBeVisible();

  await openCart(page); // through the header, as a Customer does
  await expect(chatOf(page)).toHaveCount(0);
  await openAssistant(page);

  await expect(chat.getByText("Vy: koláč", { exact: true })).toBeVisible();
  await expect(chat.getByText("Tady jsou koláče.")).toBeVisible();
  await expect(chat.getByRole("listitem")).toHaveCount(2);
  await expect(chat.getByRole("heading", { name: "Tvarohový koláč", exact: true })).toBeVisible();
  await expect(chat.getByText("Zatím nic.")).toHaveCount(0);
});

test("keeps the conversation over a reload, and sends the kept state with the next message", async ({ page }) => {
  const bodies = await stub(page, [answer("první"), answer("druhá")]);
  await page.goto("/asistent");
  await say(page, "koláč");
  await expect(chatOf(page).getByRole("listitem")).toHaveCount(2);

  await page.reload();
  const chat = chatOf(page);
  await expect(chat.getByRole("listitem")).toHaveCount(2);
  await expect(chat.getByText("Tady jsou koláče.")).toBeVisible();

  await say(page, "ještě jeden");
  await expect(chat.getByRole("listitem")).toHaveCount(4);
  expect(bodies).toEqual([
    { message: "koláč", conversation: null },
    { message: "ještě jeden", conversation: conversation("první") },
  ]);

  // The entries of the second message did not take the ids of the first.
  await page.reload();
  await expect(chat.getByRole("listitem")).toHaveCount(4);
  await expect(chat.getByText("Vy: ještě jeden", { exact: true })).toBeVisible();
});

test("starts empty in a new tab", async ({ page }) => {
  await stub(page, [answer("první")]);
  await page.goto("/asistent");
  await say(page, "koláč");
  await expect(chatOf(page).getByRole("listitem")).toHaveCount(2);

  const tab = await page.context().newPage();
  await tab.goto("/asistent");
  await expect(chatOf(tab).getByText("Zatím nic.")).toBeVisible();
  await expect(chatOf(tab).getByRole("listitem")).toHaveCount(0);
  await tab.close();
});

test("ignores a broken stored value: an empty chat and no error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/asistent");

  const stale = JSON.stringify({ version: 1, log: [{ id: 1, role: "assistant", reply: { reply: "x" } }], conversation: null, nextId: 2 });
  for (const value of ["{not json", JSON.stringify({ version: 7, log: [], conversation: null, nextId: 1 }), stale]) {
    await page.evaluate(([key, v]) => sessionStorage.setItem(key, v), [KEY, value]);
    await page.reload();
    await expect(chatOf(page).getByText("Zatím nic.")).toBeVisible();
    await expect(chatOf(page).getByRole("listitem")).toHaveCount(0);
  }
  expect(errors).toEqual([]);

  // And the chat works after it.
  await stub(page, [answer("první")]);
  await say(page, "koláč");
  await expect(chatOf(page).getByRole("listitem")).toHaveCount(2);
});
