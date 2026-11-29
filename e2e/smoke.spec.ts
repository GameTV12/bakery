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

  test("shows a lazy-loaded photo with the illustration label on the Rohlík card", async ({ page }) => {
    await page.goto("/");
    const card = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: "Rohlík", exact: true }) });
    const photo = card.getByRole("img", { name: "Rohlík", exact: true });
    await expect(photo).toHaveAttribute("loading", "lazy");
    await expect(card).toContainText("ilustrační foto");

    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(800);
  });

  test("has the demo footer", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo")).toHaveText(
      "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje.",
    );
  });
});

// The demo seed at the fixed instant, Tuesday 2026-12-01 10:00 Prague time.
test.describe("cart", () => {
  test.use({ locale: "cs-CZ" });

  test("shows when each Product can be ready, builds a cart, splits it and keeps it after a reload", async ({ page }) => {
    await page.goto("/");
    const card = (name: string) =>
      page
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name, exact: true }) });

    // Rohlík: the 06:00 run is past its Cutoff but has half of its 120 left. The cake (08:00 run,
    // Cutoff 72 h before) is open until Wednesday 08:00, so its first day is Saturday.
    await expect(card("Rohlík")).toContainText("Nejdříve: dnes v 10:00");
    await expect(card("Čokoládový dort")).toContainText("Nejdříve: so 5. 12. v 9:00");

    await card("Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
    const cart = page.getByRole("region", { name: "Košík", exact: true });
    await expect(cart).toContainText("1 ks");
    await card("Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
    await expect(cart).toContainText("2 ks");
    await expect(cart).not.toContainText("Čas určuje"); // one line: nobody sets the time
    await card("Čokoládový dort").getByRole("button", { name: "Přidat do košíku" }).click();

    await expect(cart).toContainText("Vyzvednutí: so 5. 12. v 9:00");
    await expect(cart).toContainText("Čas určuje: Čokoládový dort");
    await expect(page.getByRole("link", { name: "Košík: 3 ks" })).toBeVisible();

    await cart.getByRole("button", { name: "Rozdělit na 2 rezervace" }).click();
    const first = page.getByRole("region", { name: "Rezervace 1", exact: true });
    const second = page.getByRole("region", { name: "Rezervace 2", exact: true });
    await expect(first).toContainText("Rohlík");
    await expect(first).toContainText("Vyzvednutí: dnes v 10:00");
    await expect(second).toContainText("Čokoládový dort");
    await expect(second).toContainText("Vyzvednutí: so 5. 12. v 9:00");

    await page.reload();
    await expect(first).toContainText("Vyzvednutí: dnes v 10:00");
    await expect(second).toContainText("Vyzvednutí: so 5. 12. v 9:00");

    await first.getByRole("button", { name: "Přidat jeden kus" }).click();
    await expect(first).toContainText("3 ks");
    await second.getByRole("button", { name: "Odebrat" }).click();
    await expect(second).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Košík", exact: true })).toContainText("Rohlík");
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
