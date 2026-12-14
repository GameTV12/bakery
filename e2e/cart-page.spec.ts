import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { serialize } from "../src/lib/cart";
import { openCart, parts } from "../tests/support/cart-page";
import { addToCart, findCard } from "../tests/support/menu";

// The Cart page /kosik and what leads to it: the header's "Košík" item, the floating Cart button of the menu (its panel is in widgets.spec.ts). Reserving from
// the page is in reservation.spec.ts, signing in there in sign-in.spec.ts. Nothing here makes a checkout attempt.
test.use({ locale: "cs-CZ" });

const card = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

const add = (page: Page, name: string, pieces = 1) => addToCart(page, name, pieces);

test("the menu shows no Cart, only the Cart button, with the pieces in its name once there are some", async ({ page }) => {
  await page.goto("/");
  await expect(card(page, "Rohlík")).toBeVisible();
  await expect(page.getByRole("button", { name: "Košík", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Košík/ })).toHaveCount(0);

  await add(page, "Rohlík", 2);
  await expect(page.getByRole("button", { name: "Košík: 2 ks" })).toBeVisible();
  await expect(parts(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rezervovat", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Přihlášení", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Jméno")).toHaveCount(0);
});

test("the Cart button of the menu opens the panel, which leads to the Cart page", async ({ page }) => {
  await page.goto("/");
  await add(page, "Rohlík");
  await page.getByRole("button", { name: "Košík: 1 ks" }).click();
  await page.getByRole("dialog", { name: "Košík", exact: true }).getByRole("link", { name: "K rezervaci" }).click();
  await expect(page).toHaveURL("/kosik");
  await expect(parts(page)).toContainText("Rohlík");
});

test("an empty Cart page invites the Customer back to the menu, and keeps the sign-in", async ({ page }) => {
  await page.goto("/kosik");
  await expect(page.getByRole("heading", { level: 1, name: "Košík", exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByText("Košík je prázdný.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Přihlášení", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rezervovat", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Zpět na nabídku" }).click();
  await expect(page).toHaveURL("/");
  await expect(card(page, "Rohlík")).toBeVisible();
});

test("the header's Cart item has the piece count in its name, only when there are pieces", async ({ page }) => {
  await page.goto("/");
  const burger = page.getByRole("button", { name: "Menu", exact: true });
  const sheet = page.getByRole("dialog", { name: "Menu", exact: true });

  // Always there, with no count at first.
  await burger.click();
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).not.toContainText(/\d/);
  await page.keyboard.press("Escape");

  await add(page, "Rohlík");
  await add(page, "Houska", 2);
  await burger.click();
  const item = sheet.getByRole("link", { name: "Košík: 3 ks", exact: true });
  await expect(item).toBeVisible();
  await expect(item).toContainText("3"); // the badge
  await page.keyboard.press("Escape");

  // The badge follows what is done on the Cart page, too: the last piece takes it away.
  await openCart(page);
  for (const name of ["Rohlík", "Houska"]) {
    await parts(page).getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Odebrat" }).click();
  }
  await expect(page.getByRole("main").getByText("Košík je prázdný.")).toBeVisible();
  await burger.click();
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).not.toContainText(/\d/);
});

test("the burger's row is the current page on /kosik, and only there", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Menu", exact: true });
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).not.toHaveAttribute("aria-current", "page");

  await sheet.getByRole("link", { name: "Košík", exact: true }).click();
  await expect(page).toHaveURL("/kosik");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(sheet.getByRole("link", { name: "Košík", exact: true })).toHaveAttribute("aria-current", "page");
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("the header's item is the current page on /kosik, with its count, and lays the parts out beside the contact box", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    await add(page, "Rohlík");
    const item = header.getByRole("link", { name: "Košík: 1 ks" });
    await expect(item).toBeVisible();
    await expect(item).not.toHaveAttribute("aria-current", "page");

    await item.click();
    await expect(page).toHaveURL("/kosik");
    await expect(header.getByRole("link", { name: "Košík: 1 ks" })).toHaveAttribute("aria-current", "page");

    // Parts on the left, sign-in and contact on the right.
    const part = await parts(page).boundingBox();
    const contact = await page.getByRole("region", { name: "Kontaktní údaje", exact: true }).boundingBox();
    const signIn = await page.getByRole("region", { name: "Přihlášení", exact: true }).boundingBox();
    expect(contact!.x).toBeGreaterThan(part!.x + part!.width);
    expect(signIn!.x).toBe(contact!.x);
    expect(signIn!.y).toBeLessThan(contact!.y);
  });
});

test("on a phone the parts come first, then the sign-in, then the contact box", async ({ page }) => {
  await page.goto("/");
  await add(page, "Rohlík");
  await openCart(page);
  const y = async (locator: ReturnType<Page["getByRole"]>) => (await locator.boundingBox())!.y;
  const part = await y(parts(page));
  const signIn = await y(page.getByRole("region", { name: "Přihlášení", exact: true }));
  const contact = await y(page.getByRole("region", { name: "Kontaktní údaje", exact: true }));
  expect(part).toBeLessThan(signIn);
  expect(signIn).toBeLessThan(contact);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test.describe("the contact block of a split Cart", () => {
  /** Sets the Cart cookie to the given parts, the way a Customer's browser would have it, and opens the Cart page. */
  async function openSplitCart(
    page: Page,
    context: BrowserContext,
    baseURL: string,
    build: (id: (name: string) => number) => Parameters<typeof serialize>[0],
  ) {
    await page.goto("/");
    const ids = new Map<string, number>();
    for (const name of ["Rohlík", "Houska", "Čokoládový dort"]) {
      ids.set(name, Number(await (await findCard(page, name)).locator('input[name="product"]').first().inputValue()));
    }
    const cart = serialize(build((name) => ids.get(name)!));
    await context.addCookies([{ name: "bakery8-cart", value: encodeURIComponent(cart), url: baseURL }]);
    await openCart(page);
  }

  test("is one box with one Rezervovat, a row for each part and a total that is their sum", async ({ page, context, baseURL }) => {
    await openSplitCart(page, context, baseURL!, (id) => ({
      carts: [
        { lines: [{ productId: id("Rohlík"), quantity: 2 }], pickup: null }, // 9 Kč
        { lines: [{ productId: id("Houska"), quantity: 1 }], pickup: null }, // 6 Kč
      ],
    }));

    await expect(parts(page)).toHaveCount(2);
    const contact = page.getByRole("region", { name: "Kontaktní údaje", exact: true });
    await expect(contact).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Rezervovat", exact: true })).toHaveCount(1);
    await expect(contact.getByLabel("Jméno")).toHaveCount(1);

    const rows = contact.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveText(/^Rezervace 1\s*9\s*Kč$/);
    await expect(rows.nth(1)).toHaveText(/^Rezervace 2\s*6\s*Kč$/);
    await expect(contact.getByText("Celkem", { exact: true }).locator("..")).toHaveText(/^Celkem\s*15\s*Kč$/);
    await expect(contact.getByText(/Rezervovat zatím nejde/)).toHaveCount(0);
  });

  test("stays when a part cannot be reserved, with Rezervovat disabled and the reason above it", async ({ page, context, baseURL }) => {
    // The cake's first day is Saturday: today at 10:00 is too early for it.
    await openSplitCart(page, context, baseURL!, (id) => ({
      carts: [
        { lines: [{ productId: id("Rohlík"), quantity: 1 }], pickup: null },
        { lines: [{ productId: id("Čokoládový dort"), quantity: 1 }], pickup: { date: "2026-12-01", time: "10:00" } },
      ],
    }));

    const contact = page.getByRole("region", { name: "Kontaktní údaje", exact: true });
    await expect(contact).toHaveCount(1);
    const submit = contact.getByRole("button", { name: "Rezervovat", exact: true });
    await expect(submit).toBeDisabled();
    const reason = contact.getByText("Rezervovat zatím nejde: nejdřív vyřešte upozornění v košíku.");
    await expect(reason).toBeVisible();
    await expect(submit).toHaveAccessibleDescription(/Rezervovat zatím nejde/);
    // What is typed stays, and the form is still there.
    await contact.getByLabel("Jméno").fill("Jana Nováková");
    await expect(contact.getByLabel("Jméno")).toHaveValue("Jana Nováková");
  });
});
