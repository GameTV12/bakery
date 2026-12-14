import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Opens the Cart page from the header, as a Customer does. The e2e project is a phone (Pixel 7), where the navigation is
 * in the burger's sheet: "Menu", then the row "Košík" (with the piece count in its name when there are pieces).
 */
export async function openCart(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("dialog", { name: "Menu", exact: true }).getByRole("link", { name: /^Košík/ }).click();
  await expect(page).toHaveURL("/kosik");
  await expect(page.getByRole("heading", { level: 1, name: "Košík", exact: true })).toBeVisible();
}

/** The box of one part of the Cart ("Rezervace 1 · zítra", or "Rezervace · zítra" when there is one part). */
export const parts = (page: Page): Locator => page.getByRole("region", { name: /^Rezervace( \d+)?( · |$)/ });

/** The quantity stepper of a line: its group is named after the Product and the pieces ("Rohlík, 3 ks"). */
export const quantity = (within: Locator, product: string, pieces: number): Locator =>
  within.getByRole("group", { name: `${product}, ${pieces} ks`, exact: true });
