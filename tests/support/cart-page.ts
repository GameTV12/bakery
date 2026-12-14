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

/** Fills in the name and the phone of the checkout form on the Cart page. */
export async function fillIn(page: Page): Promise<void> {
  await page.getByLabel("Jméno").fill("Jana Nováková");
  await page.getByLabel("Telefon").fill("777 123 456");
}

/** Fills in the contact and the note and presses "Rezervovat"; waits for the Reservation page. */
export async function reserve(page: Page): Promise<void> {
  await fillIn(page);
  await page.getByLabel("Poznámka").fill("Bez sezamu, prosím");
  await page.getByRole("button", { name: "Rezervovat", exact: true }).click();
  await expect(page).toHaveURL(/\/rezervace\/[0-9a-f-]{36}$/);
}
