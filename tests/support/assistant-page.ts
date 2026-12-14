import { expect, type Page } from "@playwright/test";

/** The assistant's chat on /asistent: the region named after its heading. */
export const chatOf = (page: Page) => page.getByRole("region", { name: "AI asistent", exact: true });

/** Writes into the chat and presses "Odeslat". */
export async function say(page: Page, text: string) {
  const chat = chatOf(page);
  await chat.getByLabel("Vaše zpráva").fill(text);
  await chat.getByRole("button", { name: "Odeslat", exact: true }).click();
  return chat;
}

/** Opens the assistant page from the header, as a Customer does on a phone: the burger, then the row "AI asistent". */
export async function openAssistant(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("dialog", { name: "Menu", exact: true }).getByRole("link", { name: "AI asistent", exact: true }).click();
  await expect(page).toHaveURL("/asistent");
  await expect(chatOf(page)).toBeVisible();
}
