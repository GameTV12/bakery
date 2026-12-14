import { expect, type Page, test } from "@playwright/test";
import { serialize } from "../src/lib/cart";
import { FAKE_TURNSTILE_TOKEN } from "../src/lib/turnstile";
import { fillIn, openCart, parts, quantity, reserve } from "../tests/support/cart-page";
import { addToCart, findCard } from "../tests/support/menu";
import { decodeQr } from "../tests/support/qr";

// The demo seed at the fixed instant, Tuesday 2026-12-01 10:00 Prague time. Every test that creates
// a Reservation cancels it, so the availability the other spec files see is as the seed left it.
//
// The rate limit is 10 checkouts per IP per hour, and every e2e request comes from one IP at one
// fixed instant, so all of them fall in one window. This file makes 7 checkout attempts per run
// (reservation 1, over-limit 1, the card button 1, race 2 for the second customer A and 1 for B, call-us 1), and
// mini-app.spec.ts makes 2 (a reservation, and one with expired init data), and widgets.spec.ts makes 1 (the Cart
// widget's test reserves), which leaves no room. Keep the total at 10 or fewer. The test of a split Cart (the last
// describe) comes from an IP of its own, so its two Reservations take two of that IP's ten and none of these.
test.use({ locale: "cs-CZ" });

const card = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** The one part of the Cart that these tests build. */
const cartRegion = (page: Page) => parts(page);

/** Picks a language on the phone: the burger's sheet, its "language" row, then the modal. The names follow the language that is shown now. */
async function chooseLanguage(page: Page, now: { menu: string; language: string }, language: string) {
  await page.getByRole("button", { name: now.menu, exact: true }).click();
  await page.getByRole("dialog", { name: now.menu, exact: true }).getByRole("button", { name: new RegExp(`^${now.language} · `) }).click();
  await page.getByRole("dialog", { name: now.language, exact: true }).getByRole("button", { name: language }).click();
}

test("menu, cart, reservation with a QR code, and cancelling", async ({ page }) => {
  await page.goto("/");
  await expect(card(page, "Rohlík")).toContainText("Nejdříve: dnes v 10:00");
  await expect(card(page, "Houska")).toContainText("Nejdříve: dnes v 10:00");
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await card(page, "Houska").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(cartRegion(page)).toContainText("Houska");

  await reserve(page);

  // The Cart is empty now: the floating button has no count (the header's item is in the burger's sheet on a phone).
  await expect(page.getByRole("button", { name: "Košík", exact: true })).toBeVisible();

  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
  const code = (await page.getByTestId("pickup-code").textContent())!;
  expect(code).toMatch(/^R-\d{4}$/);

  // The language menu is on this page too: the status changes with it, and the choice survives a reload.
  await chooseLanguage(page, { menu: "Menu", language: "Jazyk" }, "English");
  await expect(page.getByTestId("status")).toHaveText("Confirmed");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Reservation ${code}`);
  await page.reload();
  await expect(page.getByTestId("status")).toHaveText("Confirmed");
  await chooseLanguage(page, { menu: "Menu", language: "Language" }, "Čeština");
  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");

  // The QR code encodes the same code that is written next to it.
  const qr = page.getByRole("img", { name: `QR kód ${code}` });
  expect(await decodeQr((await qr.getAttribute("src"))!)).toBe(code);

  // QR Platba: closed at first (the counter scanner must not read it), and the same data twice, as a code and as text.
  const transfer = page.getByTestId("qr-platba");
  await expect(transfer).not.toHaveAttribute("open", "");
  await transfer.getByText("Zaplatit předem převodem (QR Platba)").click();
  await expect(transfer).toHaveAttribute("open", "");
  await expect(transfer).toContainText("DEMO – fiktivní účet");
  await expect(transfer.getByTestId("transfer-account")).toHaveText("12345678/0000");
  await expect(transfer.getByTestId("transfer-iban")).toHaveText("CZ0000000000000012345678");
  await expect(transfer.getByTestId("transfer-amount")).toHaveText("10.50"); // 4,50 + 6
  await expect(transfer.getByTestId("transfer-currency")).toHaveText("CZK");
  await expect(transfer.getByTestId("transfer-message")).toHaveText("DEMO NEPLATIT");
  const symbol = (await transfer.getByTestId("transfer-symbol").textContent())!;
  expect(symbol).toMatch(/^\d+$/);
  const spayd = await decodeQr((await transfer.getByRole("img").getAttribute("src"))!);
  expect(spayd).toBe(`SPD*1.0*ACC:CZ0000000000000012345678*AM:10.50*CC:CZK*X-VS:${symbol}*MSG:DEMO NEPLATIT`);

  const items = page.getByRole("region", { name: "Co si odnesete" });
  await expect(items).toContainText("Rohlík, 1 ks");
  await expect(items).toContainText("Houska, 1 ks");
  await expect(items).toContainText(/Celkem\s*10,50\s*Kč/); // 4,50 + 6
  await expect(items).toContainText("Vyzvednutí: dnes v 10:00");
  await expect(items).toContainText("Poznámka: Bez sezamu, prosím");

  // The cart is not on the menu.
  // (Wait for the menu first: on the Reservation page the cart is absent too, so the check alone would pass before the navigation commits.)
  await page.getByRole("link", { name: "Zpět na nabídku" }).click();
  await expect(page).toHaveURL("/");
  await expect(card(page, "Rohlík")).toBeVisible();
  await expect(cartRegion(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/rezervace\//);

  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  await expect(qr).toHaveCount(0);
  await expect(page.getByTestId("pickup-code")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Zrušit rezervaci" })).toHaveCount(0);
});

test("a Reservation over the Guest limit waits for the bakery to call, and paying by card confirms it", async ({ page }) => {
  await page.goto("/");
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  const cart = cartRegion(page);
  for (let pieces = 2; pieces <= 11; pieces++) {
    await cart.getByRole("button", { name: "Přidat jeden kus" }).click();
    await expect(quantity(cart, "Rohlík", pieces)).toBeVisible();
  }

  // The card option is offered with its rule: the 06:00 run's Cutoff (12 hours before) has passed, so no automatic refund.
  await expect(page.getByRole("button", { name: "Zaplatit předem kartou" })).toBeVisible();
  await expect(page.getByText("Uzávěrka už prošla, platba se při zrušení automaticky nevrací.")).toBeVisible();

  await reserve(page);

  await expect(page.getByTestId("status")).toHaveText("Čeká na potvrzení");
  await expect(page.getByText("Pekárna vám zavolá")).toBeVisible();
  await expect(page.getByTestId("payment")).toHaveCount(0);

  // Paying by card (the fake Stripe pays at once and sends the Customer to the success page) confirms it.
  await page.getByRole("button", { name: "Zaplatit předem kartou" }).click();
  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(page).toHaveURL(/\/rezervace\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("payment")).toHaveText("Zaplaceno předem kartou");
  await expect(page.getByRole("button", { name: "Zaplatit předem kartou" })).toHaveCount(0);
  await expect(page.getByTestId("refund-rule")).toContainText("Uzávěrka už prošla");

  // Cancelling after the Cutoff gives nothing back automatically: the page says to call.
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  await expect(page.getByTestId("payment")).toHaveText("Zaplaceno předem kartou");
  await expect(page.getByTestId("refund-rule")).toContainText("zavolejte nám na +420 700 000 000");
});

test("the checkout form's own card button reserves and pays at once; cancelling before the Cutoff gives the money back", async ({ page }) => {
  await page.goto("/");
  await card(page, "Houska").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  const cart = cartRegion(page);
  for (let pieces = 2; pieces <= 3; pieces++) {
    await cart.getByRole("button", { name: "Přidat jeden kus" }).click();
    await expect(quantity(cart, "Houska", pieces)).toBeVisible(); // 3 x 6 Kč: over the 15 Kč that Stripe takes
  }
  // Tomorrow's 06:00 run has its Cutoff (12 hours before) still ahead, at 18:00 today.
  await cart.locator('select[name="date"]').selectOption({ label: "zítra" });
  await cart.getByRole("button", { name: "Změnit čas" }).click();
  await expect(cart).toContainText("Vyzvednutí: zítra");
  await expect(page.getByText(/Při zrušení do .* peníze vrátíme automaticky/)).toBeVisible();

  await fillIn(page);
  await page.getByRole("button", { name: "Zaplatit předem kartou" }).click();

  await expect(page).toHaveURL(/\/rezervace\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(page.getByTestId("payment")).toHaveText("Zaplaceno předem kartou");
  await expect(page.getByTestId("refund-rule")).toContainText("Při zrušení do");

  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  await expect(page.getByTestId("payment")).toHaveText("Platba byla vrácena");
});

test("a cart above 2,500 Kč asks the Customer to call, and creates nothing", async ({ page }) => {
  await page.goto("/");
  const cake = await findCard(page, "Čokoládový dort"); // a cake is far down the menu: search for it
  await expect(cake).toContainText("Nejdříve: so 5. 12. v 9:00");
  await cake.getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  const cart = cartRegion(page);
  for (let pieces = 2; pieces <= 4; pieces++) {
    await cart.getByRole("button", { name: "Přidat jeden kus" }).click();
    await expect(quantity(cart, "Čokoládový dort", pieces)).toBeVisible();
  }
  await expect(cart).toContainText(/2\s?760\s*Kč/); // 4 x 690 Kč

  await fillIn(page);
  await page.getByRole("button", { name: "Rezervovat", exact: true }).click();

  await expect(page.getByText("Zavolejte nám na +420 700 000 000")).toBeVisible();
  await expect(page).not.toHaveURL(/rezervace/);
  await expect(quantity(cart, "Čokoládový dort", 4)).toBeVisible(); // the cart is still there
});

test("a Customer who loses the race for the last pieces gets the next time and keeps what they typed", async ({
  page,
  request,
}) => {
  await page.goto("/");
  // Customer A puts one Rohlík in the cart: "dnes v 10:00", from the 06:00 run.
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  const rohlikId = Number(await card(page, "Rohlík").locator('input[name="product"]').first().inputValue());
  await openCart(page);
  const cart = cartRegion(page);
  await expect(cart).toContainText("Vyzvednutí: dnes v 10:00");
  await page.getByLabel("Jméno").fill("Jana Nováková");
  await page.getByLabel("Telefon").fill("777 123 456");

  // Customer B takes everything the run has left after its Cutoff: 60 of the 120 (half of the Counter Stock).
  const cartOfB = serialize({
    carts: [{ lines: [{ productId: rohlikId, quantity: 60 }], pickup: { date: "2026-12-01", time: "10:00" } }],
  });
  const taken = await request.post("/api/checkout", {
    headers: { cookie: `bakery8-cart=${encodeURIComponent(cartOfB)}` },
    multipart: {
      cart: "0",
      date: "2026-12-01",
      time: "10:00",
      name: "Petr Svoboda",
      phone: "608 123 456",
      note: "",
      "cf-turnstile-response": FAKE_TURNSTILE_TOKEN,
    },
  });
  expect(taken.status()).toBe(200);
  const urlOfB: string = (await taken.json()).url;

  // A presses the button: the pieces are gone, so the pickup moves to 14:30 (a run before its Cutoff).
  await page.getByRole("button", { name: "Rezervovat", exact: true }).click();
  await expect(page.getByText("Mezitím si někdo rezervoval poslední kusy")).toBeVisible();
  await expect(cart).toContainText("Vyzvednutí: dnes v 14:30");
  await expect(page.getByLabel("Jméno")).toHaveValue("Jana Nováková");
  await expect(page.getByLabel("Telefon")).toHaveValue("777 123 456");

  // A reserves again, now for 14:30.
  await page.getByRole("button", { name: "Rezervovat", exact: true }).click();
  await expect(page).toHaveURL(/\/rezervace\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("region", { name: "Co si odnesete" })).toContainText("Vyzvednutí: dnes v 14:30");

  // Cancel both, so the availability is as the seed left it.
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  await page.goto(urlOfB);
  await expect(page.getByTestId("status")).toHaveText("Čeká na potvrzení");
  await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
  await expect(page.getByTestId("status")).toHaveText("Zrušeno");
});

test.describe("a split Cart reserved with one press", () => {
  // Its own IP (Next keeps a forwarded-for header that the request has), so its two checkouts do not use the ten that the other files share.
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.8" } });

  test("makes a Reservation for each part, which link to each other, and cancelling one keeps the link", async ({ page }) => {
    await page.goto("/");
    await addToCart(page, "Rohlík");
    await addToCart(page, "Čokoládový dort");
    await openCart(page);
    await parts(page).getByRole("button", { name: "Rozdělit na 2 rezervace" }).click();
    await expect(parts(page)).toHaveCount(2);

    // One contact box, one button, and a row for each part.
    const contact = page.getByRole("region", { name: "Kontaktní údaje", exact: true });
    await expect(contact).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Rezervovat", exact: true })).toHaveCount(1);
    await expect(contact.getByRole("listitem")).toHaveCount(2);
    await expect(contact.getByRole("listitem").nth(0)).toContainText("Rezervace 1");
    await expect(contact.getByRole("listitem").nth(1)).toContainText("Rezervace 2");

    await reserve(page);

    // The Cart is empty now: the floating button has no count.
    await expect(page.getByRole("button", { name: "Košík", exact: true })).toBeVisible();

    // Rohlík's page: confirmed, with a link to the cake's Reservation. The cake is 690 Kč, over the Guest limit.
    await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
    const rohlikUrl = page.url();
    const others = page.getByRole("region", { name: "Další rezervace z tohoto košíku", exact: true });
    await expect(others).toContainText("Každá má vlastní kód rezervace.");
    await expect(others.getByRole("link")).toHaveCount(1);
    await expect(others.getByRole("link")).toHaveText(/^Rezervace R-\d{4} · so 5\. 12\. v 9:00 · Čeká na potvrzení$/);

    // The cake's page links back.
    await others.getByRole("link").click();
    await expect(page).not.toHaveURL(rohlikUrl);
    await expect(page.getByTestId("status")).toHaveText("Čeká na potvrzení");
    await expect(others.getByRole("link")).toHaveText(/^Rezervace R-\d{4} · dnes v 10:00 · Potvrzeno$/);

    // Cancelling the cake keeps the box.
    await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
    await expect(page.getByTestId("status")).toHaveText("Zrušeno");
    await expect(others.getByRole("link")).toHaveText(/^Rezervace R-\d{4} · dnes v 10:00 · Potvrzeno$/);

    // Back to Rohlík's, which now shows the cancelled cake, and cancel it too.
    await others.getByRole("link").click();
    await expect(page).toHaveURL(rohlikUrl);
    await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
    await expect(others.getByRole("link")).toHaveText(/^Rezervace · so 5\. 12\. v 9:00 · Zrušeno$/);
    await page.getByRole("button", { name: "Zrušit rezervaci" }).click();
    await expect(page.getByTestId("status")).toHaveText("Zrušeno");
  });
});

test.describe("an unknown confirmation link", () => {
  test("is a 404 in the language of the browser, with the language menu and a link to the menu", async ({ page }) => {
    const response = await page.goto("/rezervace/7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Stránka nenalezena" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Zpět na nabídku" })).toBeVisible();

    await chooseLanguage(page, { menu: "Menu", language: "Jazyk" }, "Русский");
    await expect(page.getByRole("heading", { level: 1, name: "Страница не найдена" })).toBeVisible();

    // A link that is not even a token is the same page, and the same status.
    expect((await page.goto("/rezervace/abc"))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Страница не найдена" })).toBeVisible();
  });

  test.describe("English browser", () => {
    test.use({ locale: "en-US" });

    test("says so in English", async ({ page }) => {
      const response = await page.goto("/rezervace/7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c");
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to the menu" })).toBeVisible();
    });
  });
});
