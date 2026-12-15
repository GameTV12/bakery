import { expect, type Locator, type Page, test } from "@playwright/test";
import { serialize } from "../src/lib/cart";
import { openCart, parts, quantity } from "../tests/support/cart-page";
import { card, search, searchBox } from "../tests/support/menu";

// The menu page: search, Category filter and sort kept in the address, cards loaded 20 at a time, and the card's
// stepper. The seed has 42 Products: 8 breads, 9 rolls, 10 sweet, 8 savoury and 6 cakes, in that order.
test.use({ locale: "cs-CZ" });

const grid = (page: Page): Locator => page.getByTestId("menu-grid");
const cards = (page: Page): Locator => grid(page).getByRole("listitem");
const category = (page: Page): Locator => page.getByRole("combobox", { name: "Typ" });
const sort = (page: Page): Locator => page.getByRole("combobox", { name: "Řazení" });
const showMore = (page: Page): Locator => page.getByRole("button", { name: "Zobrazit další", exact: true });
const names = (page: Page): Promise<string[]> => cards(page).getByRole("heading").allTextContents();

test("searches the name in the current language, without diacritics and whatever the case", async ({ page }) => {
  await page.goto("/");
  await expect(searchBox(page)).toHaveAttribute("type", "search");

  await search(page, "ROHLIK");
  await expect.poll(() => names(page)).toEqual(["Rohlík", "Celozrnný rohlík", "Sýrový rohlík"]);
  await expect(page).toHaveURL(/\?q=ROHLIK$/);
  await expect(card(page, "Houska")).toHaveCount(0);
});

test("filters by Category: each card names its Category, and Vše is the default", async ({ page }) => {
  await page.goto("/");
  await expect(category(page)).toHaveValue("");
  await expect(category(page).locator("option")).toHaveText(["Vše", "Chleby", "Pečivo", "Sladké pečivo", "Slané pečivo", "Dorty"]);
  await expect(grid(page).getByRole("heading", { level: 2 })).toHaveCount(0); // a flat grid, no Category headings

  await category(page).selectOption({ label: "Dorty" });
  await expect(cards(page)).toHaveCount(6);
  for (const item of await cards(page).all()) await expect(item).toContainText(/dorty/i);
  await expect(page).toHaveURL(/\?typ=dorty$/);

  await category(page).selectOption({ label: "Vše" });
  await expect(cards(page)).toHaveCount(20);
  await expect(page).toHaveURL(/\/$/); // the default is not in the address
});

test("sorts by price, and ties keep the menu's order", async ({ page }) => {
  await page.goto("/");
  await expect(sort(page).locator("option")).toHaveText(["Doporučené", "Cena: od nejnižší", "Cena: od nejvyšší"]);

  // The rolls, in the menu's order: Rohlík 4,50, Houska 6, Kaiserka 7, Žemle 5, Bramborová bulka 12, Celozrnný rohlík 7,
  // Vícezrnná bulka 12, Bageta 39 and Bánh mì bageta 35 Kč.
  await category(page).selectOption({ label: "Pečivo" });
  await expect.poll(() => names(page)).toEqual([
    "Rohlík", "Houska", "Kaiserka", "Žemle", "Bramborová bulka", "Celozrnný rohlík", "Vícezrnná bulka", "Bageta", "Bánh mì bageta",
  ]);

  await sort(page).selectOption({ label: "Cena: od nejnižší" });
  await expect(page).toHaveURL(/razeni=cena-vzestupne/);
  await expect.poll(() => names(page)).toEqual([
    "Rohlík", "Žemle", "Houska", "Kaiserka", "Celozrnný rohlík", "Bramborová bulka", "Vícezrnná bulka", "Bánh mì bageta", "Bageta",
  ]);

  await sort(page).selectOption({ label: "Cena: od nejvyšší" });
  await expect(page).toHaveURL(/razeni=cena-sestupne/);
  await expect.poll(() => names(page)).toEqual([
    "Bageta", "Bánh mì bageta", "Bramborová bulka", "Vícezrnná bulka", "Kaiserka", "Celozrnný rohlík", "Houska", "Žemle", "Rohlík",
  ]);

  await sort(page).selectOption({ label: "Doporučené" });
  await expect(page).not.toHaveURL(/razeni/);
  expect((await names(page))[0]).toBe("Rohlík");
});

test("keeps the state in the address: a reload, a shared link and Back from the Cart restore it", async ({ page }) => {
  await page.goto("/");
  await search(page, "rohlik");
  await sort(page).selectOption({ label: "Cena: od nejvyšší" });
  await expect(page).toHaveURL(/\?q=rohlik&razeni=cena-sestupne$/);
  await expect.poll(() => names(page)).toEqual(["Sýrový rohlík", "Celozrnný rohlík", "Rohlík"]);

  await page.reload();
  await expect(searchBox(page)).toHaveValue("rohlik");
  await expect(sort(page)).toHaveValue("cena-sestupne");
  await expect.poll(() => names(page)).toEqual(["Sýrový rohlík", "Celozrnný rohlík", "Rohlík"]);

  // The Cart, then Back: no history entry was made per keystroke, so one Back is the menu with its state.
  await openCart(page);
  await page.goBack();
  await expect(page).toHaveURL(/\?q=rohlik&razeni=cena-sestupne$/);
  await expect(searchBox(page)).toHaveValue("rohlik");
  await expect(sort(page)).toHaveValue("cena-sestupne");
  await expect.poll(() => names(page)).toEqual(["Sýrový rohlík", "Celozrnný rohlík", "Rohlík"]);

  // A shared link, and what an address with nonsense in it reads as.
  await page.goto("/?typ=dorty&razeni=cena-vzestupne");
  await expect(category(page)).toHaveValue("dorty");
  await expect(cards(page)).toHaveCount(6);
  await expect(cards(page).first()).toContainText("Mrkvový dort");
  await page.goto("/?typ=pizza&razeni=nahodne");
  await expect(category(page)).toHaveValue("");
  await expect(sort(page)).toHaveValue("");
  await expect(cards(page)).toHaveCount(20);
});

test("shows 20 cards and loads 20 more as the end of the grid is scrolled to", async ({ page }) => {
  await page.goto("/");
  await expect(cards(page)).toHaveCount(20);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(cards(page)).toHaveCount(40);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(cards(page)).toHaveCount(42);
  await expect(showMore(page)).toHaveCount(0); // nothing more to load

  // A change of the filters starts again at 20.
  await page.evaluate(() => window.scrollTo(0, 0));
  await sort(page).selectOption({ label: "Cena: od nejnižší" });
  await expect(cards(page)).toHaveCount(20);
});

test("has a Zobrazit další button as the fallback when the end of the grid is never observed", async ({ page }) => {
  await page.addInitScript(() => {
    window.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  });
  await page.goto("/");
  await expect(cards(page)).toHaveCount(20);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(cards(page)).toHaveCount(20); // scrolling alone loads nothing here

  await showMore(page).click();
  await expect(cards(page)).toHaveCount(40);
  await showMore(page).click();
  await expect(cards(page)).toHaveCount(42);
  await expect(showMore(page)).toHaveCount(0);

  // No button when everything fits in the first 20.
  await category(page).selectOption({ label: "Dorty" });
  await expect(showMore(page)).toHaveCount(0);
});

test("says so when nothing matches, and one button clears search, Category and sort", async ({ page }) => {
  await page.goto("/");
  await category(page).selectOption({ label: "Dorty" });
  await sort(page).selectOption({ label: "Cena: od nejnižší" });
  await search(page, "pizza");

  await expect(cards(page)).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Nic jsme nenašli");
  await page.getByRole("button", { name: "Zrušit filtry" }).click();

  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(searchBox(page)).toHaveValue("");
  await expect(category(page)).toHaveValue("");
  await expect(sort(page)).toHaveValue("");
  await expect(cards(page)).toHaveCount(20);
  await expect(page).toHaveURL(/\/$/);
});

test("turns Přidat into a stepper that counts the pieces and goes back to Přidat at 0", async ({ page }) => {
  await page.goto("/");
  const roll = card(page, "Rohlík");
  await expect(roll.getByRole("button", { name: "Přidat do košíku", exact: true })).toHaveText("Přidat");

  await roll.getByRole("button", { name: "Přidat do košíku", exact: true }).click();
  await expect(quantity(roll, "Rohlík", 1)).toBeVisible();
  await expect(quantity(roll, "Rohlík", 1)).toContainText("1");
  await expect(roll.getByRole("button", { name: "Přidat do košíku" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Košík: 1 ks" })).toBeVisible();

  await roll.getByRole("button", { name: "Přidat jeden kus" }).click();
  await expect(quantity(roll, "Rohlík", 2)).toContainText("2");
  await expect(page.getByRole("button", { name: "Košík: 2 ks" })).toBeVisible();

  await roll.getByRole("button", { name: "Ubrat jeden kus" }).click();
  await expect(quantity(roll, "Rohlík", 1)).toBeVisible();
  await roll.getByRole("button", { name: "Ubrat jeden kus" }).click();
  await expect(roll.getByRole("button", { name: "Přidat do košíku", exact: true })).toBeVisible();
  await expect(roll.getByRole("button", { name: "Ubrat jeden kus" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Košík", exact: true })).toBeVisible(); // no count in its name

  await roll.getByRole("button", { name: "Přidat do košíku", exact: true }).click();
  await expect(quantity(roll, "Rohlík", 1)).toBeVisible();
});

test("keeps the search while the stepper changes the Cart", async ({ page }) => {
  await page.goto("/");
  await search(page, "rohlik");
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku", exact: true }).click();
  await expect(quantity(card(page, "Rohlík"), "Rohlík", 1)).toBeVisible();
  await expect(searchBox(page)).toHaveValue("rohlik");
  await expect(cards(page)).toHaveCount(3);
});

test("keeps a search typed right after the page loads when the stepper changes the Cart", async ({ page }) => {
  // Forces a race that a slow phone can hit. Next's router learns of `history.replaceState` only through a patch that
  // the App Router installs in a passive effect, after hydration. A keystroke between the hydration commit and those
  // effects writes an address that the router never learns, and the router puts its old one back at its next update
  // (here the server action of "Přidat"), which the menu would follow as a navigation and clear the search.
  // The init script wraps `replaceState`. On Next's own first call (it syncs the address during the hydration commit)
  // a microtask types "rohlik": it runs after the commit and before the passive effects, so before the patch.
  // It relies on Next writing the address during the hydration commit. If an upgrade stops that, nothing is typed and
  // the test fails at the first address check, never passing falsely.
  await page.addInitScript(() => {
    const original = history.replaceState.bind(history);
    let typed = false;
    history.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
      const result = original(data, unused, url);
      if (!typed && data && typeof data === "object" && "__NA" in data) {
        typed = true;
        queueMicrotask(() => {
          const input = document.querySelector<HTMLInputElement>('input[type="search"]');
          if (!input) return;
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "rohlik");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }
      return result;
    } as typeof history.replaceState;
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\?q=rohlik$/);
  await expect(searchBox(page)).toHaveValue("rohlik");

  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku", exact: true }).click();
  await expect(quantity(card(page, "Rohlík"), "Rohlík", 1)).toBeVisible();
  await expect(searchBox(page)).toHaveValue("rohlik");
  await expect(page).toHaveURL(/\?q=rohlik$/);
});

test("takes a piece from the LAST part of a split Cart", async ({ page, context, baseURL }) => {
  await page.goto("/");
  const productId = async (name: string) => Number(await card(page, name).locator('input[name="product"]').first().inputValue());
  const [rohlik, houska] = [await productId("Rohlík"), await productId("Houska")];
  // The Product is in two parts: 2 pieces in the first, 1 in the last (next to a Houska).
  const cart = serialize({
    carts: [
      { lines: [{ productId: rohlik, quantity: 2 }], pickup: null },
      { lines: [{ productId: rohlik, quantity: 1 }, { productId: houska, quantity: 1 }], pickup: null },
    ],
  });
  await context.addCookies([{ name: "bakery8-cart", value: encodeURIComponent(cart), url: baseURL! }]);
  await page.goto("/");

  const roll = card(page, "Rohlík");
  await expect(quantity(roll, "Rohlík", 3)).toBeVisible(); // across all parts

  // The last part has 1: its line goes, and the Houska stays there.
  await roll.getByRole("button", { name: "Ubrat jeden kus" }).click();
  await expect(quantity(roll, "Rohlík", 2)).toBeVisible();
  await openCart(page);
  await expect(parts(page)).toHaveCount(2);
  await expect(quantity(page.getByRole("region", { name: /^Rezervace 1/ }), "Rohlík", 2)).toBeVisible();
  await expect(page.getByRole("region", { name: /^Rezervace 2/ })).not.toContainText("Rohlík");
  await expect(page.getByRole("region", { name: /^Rezervace 2/ })).toContainText("Houska");

  // Now the last part holding it is the first: 2 becomes 1.
  await page.getByRole("link", { name: "Bakery8", exact: true }).click();
  await card(page, "Rohlík").getByRole("button", { name: "Ubrat jeden kus" }).click();
  await expect(quantity(card(page, "Rohlík"), "Rohlík", 1)).toBeVisible();
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });

  test("shows 4 cards per row and the three controls in one row", async ({ page }) => {
    await page.goto("/");
    const lefts = await cards(page).evaluateAll((items) => items.slice(0, 8).map((el) => Math.round(el.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(4);
    const [box, type, order] = await Promise.all([searchBox(page), category(page), sort(page)].map((l) => l.boundingBox()));
    expect(Math.abs(box!.y - type!.y)).toBeLessThan(4);
    expect(Math.abs(type!.y - order!.y)).toBeLessThan(4);
  });
});

test("on a phone: one column, the search on its own row and the two selects together", async ({ page }) => {
  await page.goto("/");
  const lefts = await cards(page).evaluateAll((items) => items.slice(0, 4).map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
  const [box, type, order] = await Promise.all([searchBox(page), category(page), sort(page)].map((l) => l.boundingBox()));
  expect(type!.y).toBeGreaterThan(box!.y + box!.height - 1);
  expect(Math.abs(type!.y - order!.y)).toBeLessThan(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("follows a navigation from outside: the header's Bakery8 link resets search, Category and sort", async ({ page }) => {
  await page.goto("/");
  await search(page, "rohl");
  await category(page).selectOption({ label: "Pečivo" });
  await expect(page).toHaveURL(/\?q=rohl&typ=pecivo$/);

  await page.getByRole("link", { name: "Bakery8", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(searchBox(page)).toHaveValue("");
  await expect(category(page)).toHaveValue("");
  await expect(sort(page)).toHaveValue("");
  await expect(cards(page)).toHaveCount(20);
});

test("keeps fast typing: the whole word ends in the box and in the address", async ({ page }) => {
  await page.goto("/");
  await expect(searchBox(page)).toHaveAttribute("type", "search");
  await expect(async () => {
    await searchBox(page).fill("");
    await searchBox(page).pressSequentially("celozrnny rohlik");
    await expect(searchBox(page)).toHaveValue("celozrnny rohlik", { timeout: 1_000 });
  }).toPass();
  await expect(page).toHaveURL(/\?q=celozrnny\+rohlik$/);
  await page.waitForTimeout(500); // late echoes of the router must not undo it
  await expect(searchBox(page)).toHaveValue("celozrnny rohlik");
  await expect(page).toHaveURL(/\?q=celozrnny\+rohlik$/);
});
