import { expect, type Locator, type Page } from "@playwright/test";
import { quantity } from "./cart-page";

/** The menu shows 20 cards at first, so a Product further down (a pastry, a cake) is reached by searching for it. */
export const searchBox = (page: Page): Locator => page.getByRole("searchbox", { name: "Hledat podle názvu" });

/** The card of a Product on the menu: the list item with its name as the heading. */
export const card = (page: Page, name: string): Locator =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** Types into the search box, and waits until the page has taken it (the address has it), so a page that is not hydrated yet gets it again. */
export async function search(page: Page, text: string): Promise<void> {
  await expect(async () => {
    await searchBox(page).fill(text);
    await expect(page).toHaveURL(/[?&]q=/, { timeout: 1_000 });
  }).toPass();
}

/** Finds the Product's card by searching for its name, and gives it. */
export async function findCard(page: Page, name: string): Promise<Locator> {
  await search(page, name);
  const found = card(page, name);
  await expect(found).toBeVisible();
  return found;
}

/** Adds pieces of a Product from its card: "Přidat", then "+" up to `pieces`, each step waiting for the stepper's count. */
export async function addToCart(page: Page, name: string, pieces = 1): Promise<void> {
  const found = await findCard(page, name);
  await found.getByRole("button", { name: "Přidat do košíku" }).click();
  for (let count = 1; count < pieces; count++) {
    await expect(quantity(found, name, count)).toBeVisible();
    await found.getByRole("button", { name: "Přidat jeden kus" }).click();
  }
  await expect(quantity(found, name, pieces)).toBeVisible();
}
