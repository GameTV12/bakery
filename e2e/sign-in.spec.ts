import { expect, type Page, test } from "@playwright/test";
import { openCart } from "../tests/support/cart-page";

// Customer sign-in against the fakes of src/identity/fake.ts: the "provider" sends the Customer straight back to our own
// callback, so no network is needed. The sign-in is on the Cart page (/kosik) and returns there. Nothing here makes a
// Reservation or a checkout attempt (see reservation.spec.ts), and the users it creates are nobody else's business: no
// other spec looks at users.
test.use({ locale: "cs-CZ" });

const card = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

const signInArea = (page: Page) => page.getByRole("region", { name: "Přihlášení", exact: true });

test("Telegram: the name is shown, the phone it shared fills the checkout, and signing out takes it away", async ({ page }) => {
  await page.goto("/kosik");
  await expect(signInArea(page)).toContainText("Přihlaste se, nebo pokračujte jako host"); // also with an empty Cart
  await expect(page.getByRole("button", { name: "Přihlásit se přes Google" })).toBeVisible();
  await page.getByRole("button", { name: "Přihlásit se přes Telegram" }).click();

  await expect(signInArea(page)).toContainText("Tereza Testová");
  await expect(page).toHaveURL("/kosik");
  await expect(page.getByRole("button", { name: /Přihlásit se přes/ })).toHaveCount(0);
  await expect(page.getByText("Přihlášení se nepovedlo")).toHaveCount(0);

  // The menu has no sign-in, and the Customer reaches the Cart from the header.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Přihlášení", exact: true })).toHaveCount(0);
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(page.getByLabel("Jméno")).toHaveValue("Tereza Testová");
  await expect(page.getByLabel("Telefon")).toHaveValue("+420700000901");

  // The session survives a reload; signing out ends it and the fields are empty again.
  await page.reload();
  await expect(signInArea(page)).toContainText("Tereza Testová");
  await signInArea(page).getByRole("button", { name: "Odhlásit se" }).click();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Telegram" })).toBeVisible();
  await expect(page).toHaveURL("/kosik");
  await expect(page.getByText("Tereza Testová")).toHaveCount(0);
  await expect(page.getByLabel("Jméno")).toHaveValue("");
  await expect(page.getByLabel("Telefon")).toHaveValue("");
});

test("Google: the name is shown, and there is no phone to prefill", async ({ page }) => {
  await page.goto("/kosik");
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();

  await expect(signInArea(page)).toContainText("Gustav Testovací");
  await expect(page).toHaveURL("/kosik");

  await page.goto("/");
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(page.getByLabel("Jméno")).toHaveValue("Gustav Testovací");
  await expect(page.getByLabel("Telefon")).toHaveValue("");
});

test("a sign-in that did not work says so and offers the buttons again", async ({ page }) => {
  await page.goto("/kosik?error=sign_in");
  await expect(page.getByRole("alert").filter({ hasText: "Přihlášení se nepovedlo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Telegram" })).toBeVisible();
});
