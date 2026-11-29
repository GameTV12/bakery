import { expect, test } from "@playwright/test";

test.describe("menu", () => {
  test.use({ locale: "cs-CZ" });

  test("shows the seeded categories and Products with prices", async ({ page }) => {
    await page.goto("/");

    for (const category of ["Chleby", "Pečivo", "Sladké pečivo", "Slané pečivo", "Dorty"]) {
      await expect(page.getByRole("heading", { level: 2, name: category, exact: true })).toBeVisible();
    }
    const product = (name: string) =>
      page
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(product("Rohlík")).toContainText(/4,50\s*Kč/);
    await expect(product("Žitný chléb")).toContainText(/79\s*Kč/);
  });

  test("has the demo footer", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo")).toHaveText(
      "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje.",
    );
  });
});

test.describe("language from the browser", () => {
  test.describe("German browser", () => {
    test.use({ locale: "de-DE" });
    test("falls back to Czech", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", "cs");
    });
  });

  test.describe("English browser", () => {
    test.use({ locale: "en-US" });
    test("shows English", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });
  });
});

test.describe("language switcher", () => {
  test.use({ locale: "de-DE" });

  test("changes the language and remembers it after a reload", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Jazyk" });
    for (const name of ["Čeština", "English", "Tiếng Việt", "Українська", "Русский"]) {
      await expect(nav.getByRole("button", { name })).toBeVisible();
    }

    await nav.getByRole("button", { name: "Українська" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");

    await nav.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
