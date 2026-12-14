import { expect, type Page, test } from "@playwright/test";
import { openCart } from "../tests/support/cart-page";
import { E2E_DATABASE_URL, E2E_FIXED_NOW, withPool } from "../tests/support/database";
import { initDataOf } from "../tests/support/init-data";
import { decodeQr } from "../tests/support/qr";

// The website opened as a Telegram Mini App. Telegram's script is replaced by a stub that reads the init data from the
// address, as the real one does, and sets a dark theme. Two checkout attempts per run (see reservation.spec.ts): a
// reservation, and one with expired init data.
test.use({ locale: "cs-CZ" });

const LUCIE = { id: 279058397, first_name: "Lucie", last_name: "Nováková" };
const NOW = new Date(E2E_FIXED_NOW);
const SCRIPT = "https://telegram.org/js/telegram-web-app.js";

// A dark theme, as Telegram's script would set it on the root, and a 20 px safe area under the page.
const THEME = {
  "--tg-color-scheme": "dark",
  "--tg-theme-bg-color": "#17212b",
  "--tg-theme-secondary-bg-color": "#232e3c",
  "--tg-theme-text-color": "#f5f5f5",
  "--tg-theme-hint-color": "#708499",
  "--tg-theme-button-color": "#5288c1",
  "--tg-theme-button-text-color": "#ffffff",
  "--tg-theme-accent-text-color": "#6ab3f3",
  "--tg-theme-destructive-text-color": "#ec3942",
  "--tg-viewport-stable-height": "640px",
  "--tg-safe-area-inset-bottom": "20px",
};

const STUB = `
  (function () {
    var root = document.documentElement;
    var theme = ${JSON.stringify(THEME)};
    Object.keys(theme).forEach(function (name) { root.style.setProperty(name, theme[name]); });
    var raw = new URLSearchParams(location.hash.slice(1)).get("tgWebAppData") || "";
    window.Telegram = { WebApp: { initData: raw, ready: function () { window.__ready = true; }, expand: function () { window.__expanded = true; } } };
  })();
`;

async function stubTelegram(page: Page) {
  await page.route(SCRIPT, (route) => route.fulfill({ contentType: "application/javascript", body: STUB }));
}

const miniAppAddress = (at: Date) => `/#tgWebAppData=${encodeURIComponent(initDataOf(LUCIE, at))}`;

const card = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("the Customer is recognised by the Telegram account, the page follows the theme, and the Reservation carries the account", async ({
  page,
}) => {
  await stubTelegram(page);
  await page.setViewportSize({ width: 320, height: 640 });
  // The phone that the bot verified: the account's cancelled Reservation of the channel "telegram".
  await withPool(E2E_DATABASE_URL, (pool) =>
    pool.query(
      `INSERT INTO reservations (pickup_code, status, channel, telegram_user_id, customer_name, customer_phone, pickup_date, pickup_time, created_at)
       VALUES ('R-9001', 'cancelled', 'telegram', $1, 'Lucie', '+420601555111', '2026-12-01', '12:00', $2)`,
      [LUCIE.id, NOW],
    ),
  );

  try {
    await page.goto(miniAppAddress(NOW));
    await expect(page.locator("html")).toHaveAttribute("data-telegram", "");
    const calls = await page.evaluate(() => {
      const w = window as unknown as { __ready?: boolean; __expanded?: boolean };
      return [w.__ready, w.__expanded];
    });
    expect(calls).toEqual([true, true]);
    await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();

    // The cart pill (a link to the Cart page) stays above the safe area, and nothing scrolls sideways at 320 px.
    expect(await noSidewaysScroll(page)).toBe(true);
    const box = (await page.getByRole("link", { name: /Košík/ }).first().boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(640 - 20 - 16 + 1);

    // The header's link keeps the page (and the Telegram state) alive: a soft navigation.
    await openCart(page);
    // The Customer is known already: the site's sign-in is not shown.
    await expect(page.getByRole("button", { name: /Přihlásit se přes/ })).toHaveCount(0);

    // The name of the account and the phone it shared with the bot.
    await expect(page.getByLabel("Jméno")).toHaveValue("Lucie Nováková");
    await expect(page.getByLabel("Telefon")).toHaveValue("+420601555111");

    // The theme: the page, its text, a card, a button and its text.
    const look = await page.evaluate(() => {
      const style = (element: Element) => getComputedStyle(element);
      const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Rezervovat")!;
      return {
        page: style(document.body).backgroundColor,
        text: style(document.body).color,
        scheme: style(document.documentElement).colorScheme,
        button: style(button).backgroundColor,
        buttonText: style(button).color,
        card: style(document.querySelector("main section")!).backgroundColor,
      };
    });
    expect(look).toEqual({
      page: "rgb(35, 46, 60)",
      text: "rgb(245, 245, 245)",
      scheme: "dark",
      button: "rgb(82, 136, 193)",
      buttonText: "rgb(255, 255, 255)",
      card: "rgb(23, 33, 43)",
    });

    expect(await noSidewaysScroll(page)).toBe(true);

    await page.getByRole("button", { name: "Rezervovat", exact: true }).click();
    await expect(page).toHaveURL(/\/rezervace\/[0-9a-f-]{36}$/);
    const token = page.url().split("/").pop()!;
    await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
    const code = (await page.getByTestId("pickup-code").textContent())!;
    const qr = page.getByRole("img", { name: `QR kód ${code}` });
    await expect(qr).toBeVisible();
    expect(await decodeQr((await qr.getAttribute("src"))!)).toBe(code);
    expect(await noSidewaysScroll(page)).toBe(true);

    // The account is on the row, but a typed number is not verified: the channel is "web".
    const { rows } = await withPool(E2E_DATABASE_URL, (pool) =>
      pool.query("SELECT channel, telegram_user_id FROM reservations WHERE access_token = $1", [token]),
    );
    expect(rows).toEqual([{ channel: "web", telegram_user_id: String(LUCIE.id) }]);

    await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
    await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  } finally {
    await withPool(E2E_DATABASE_URL, (pool) => pool.query("DELETE FROM reservations WHERE telegram_user_id = $1", [LUCIE.id]));
  }
});

// Hover exists only with a mouse: a touch device (the project's default) never matches `hover: hover`, as in Telegram Desktop.
test.describe("with a mouse", () => {
  test.use({ hasTouch: false, isMobile: false });

  test("a hovered button is not the colour of the accent text", async ({ page }) => {
    await stubTelegram(page);
    await page.goto(miniAppAddress(NOW));
    await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
    await openCart(page);

    const rezervovat = page.getByRole("button", { name: "Rezervovat", exact: true });
    await rezervovat.hover();
    const hovered = await rezervovat.evaluate((button) => getComputedStyle(button).backgroundColor);
    // The accent text colour of THEME (#6ab3f3) and the button colour (#5288c1).
    expect(hovered).not.toBe("rgb(106, 179, 243)");
    expect(hovered).not.toBe("rgb(82, 136, 193)");
  });
});

test("init data that has expired gives no prefill, and the checkout says to open the app again", async ({ page }) => {
  await stubTelegram(page);
  await page.goto(miniAppAddress(new Date(NOW.getTime() - 25 * 3_600_000)));
  await expect(page.locator("html")).toHaveAttribute("data-telegram", "");

  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(page.getByLabel("Jméno")).toHaveValue("");
  await expect(page.getByLabel("Telefon")).toHaveValue("");

  await page.getByLabel("Jméno").fill("Jana Nováková");
  await page.getByLabel("Telefon").fill("777 123 456");
  await page.getByRole("button", { name: "Rezervovat", exact: true }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Telegram" })).toHaveText("Přihlášení z Telegramu už neplatí. Zavřete aplikaci a otevřete ji znovu z bota.");
  await expect(page).not.toHaveURL(/rezervace/);
});

test("an ordinary visit asks telegram.org for nothing and looks as before", async ({ page }) => {
  const asked: string[] = [];
  await page.route(/^https:\/\/telegram\.org\//, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });

  await page.goto("/");
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(page.getByLabel("Jméno")).toHaveValue("");
  await page.waitForLoadState("networkidle");

  expect(asked).toEqual([]);
  await expect(page.locator("html")).not.toHaveAttribute("data-telegram", "");
  // Not the Telegram theme (a dark page).
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe("rgb(35, 46, 60)");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).not.toBe("dark");
});
