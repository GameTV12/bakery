import { expect, type Locator, type Page, test } from "@playwright/test";

// The photo credits page: every Product's stock photo with its author, source and license. The seed has 42 Products.
test.use({ locale: "cs-CZ" });

const entries = (page: Page): Locator => page.getByTestId("photo-credits").getByRole("listitem");
const entry = (page: Page, name: string): Locator => entries(page).filter({ has: page.getByRole("heading", { name, exact: true }) });

test("the footer of the menu leads to the credits of all 42 photos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Zdroje fotografií" }).click();

  await expect(page).toHaveURL(/\/zdroje-fotografii$/);
  await expect(page.getByRole("heading", { level: 1, name: "Zdroje fotografií" })).toBeVisible();
  await expect(page.getByText("ilustrační", { exact: false }).first()).toBeVisible();
  await expect(entries(page)).toHaveCount(42);
});

test("a cropped CC BY-SA photo has its author, license link, the crop and the same-license line", async ({ page }) => {
  await page.goto("/zdroje-fotografii");

  const poppy = entry(page, "Makový koláč");
  await expect(poppy).toContainText("Jan Sapák");
  await expect(poppy.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await expect(poppy.getByRole("link", { name: "Wikimedia Commons" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Moravian_kolatches.jpg");
  await expect(poppy).toContainText("oříznuto");
  await expect(poppy).toContainText("Oříznutá verze je sdílena pod stejnou licencí.");
});

test("a Pexels photo has its author and license link, and no same-license line", async ({ page }) => {
  await page.goto("/zdroje-fotografii");

  const roll = entry(page, "Rohlík");
  await expect(roll).toContainText("Cats Coming");
  await expect(roll.getByRole("link", { name: "Pexels License" })).toHaveAttribute("href", "https://www.pexels.com/license/");
  await expect(roll.getByRole("link", { name: "Pexels", exact: true })).toHaveAttribute("href", /^https:\/\/www\.pexels\.com\/photo\//);
  await expect(roll).not.toContainText("stejnou licencí");
});

test.describe("English browser", () => {
  test.use({ locale: "en-US" });

  test("the entries carry the Product names of the menu in the visitor's language", async ({ page }) => {
    await page.goto("/zdroje-fotografii");

    await expect(page.getByRole("heading", { level: 1, name: "Photo credits" })).toBeVisible();
    await expect(entry(page, "Rye bread")).toBeVisible();
    await expect(entry(page, "Žitný chléb")).toHaveCount(0);
  });
});
