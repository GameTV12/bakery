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

test("Google: the name is shown and fills the checkout, there is no phone to prefill, and signing out takes it away", async ({ page }) => {
  await page.goto("/kosik");
  await expect(signInArea(page)).toContainText("Přihlaste se, nebo pokračujte jako host"); // also with an empty Cart
  await page.getByRole("button", { name: "Přihlásit se přes Google" }).click();

  await expect(signInArea(page)).toContainText("Gustav Testovací");
  await expect(page).toHaveURL("/kosik");
  await expect(page.getByRole("button", { name: /Přihlásit se přes/ })).toHaveCount(0);
  await expect(page.getByText("Přihlášení se nepovedlo")).toHaveCount(0);

  // The menu has no sign-in, and the Customer reaches the Cart from the header.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Přihlášení", exact: true })).toHaveCount(0);
  await card(page, "Rohlík").getByRole("button", { name: "Přidat do košíku" }).click();
  await openCart(page);
  await expect(page.getByLabel("Jméno")).toHaveValue("Gustav Testovací");
  await expect(page.getByLabel("Telefon")).toHaveValue("");

  // The session survives a reload; signing out ends it and the name is gone.
  await page.reload();
  await expect(signInArea(page)).toContainText("Gustav Testovací");
  await signInArea(page).getByRole("button", { name: "Odhlásit se" }).click();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Google" })).toBeVisible();
  await expect(page).toHaveURL("/kosik");
  await expect(page.getByText("Gustav Testovací")).toHaveCount(0);
  await expect(page.getByLabel("Jméno")).toHaveValue("");
});

test("a sign-in that did not work says so and offers the buttons again", async ({ page }) => {
  await page.goto("/kosik?error=sign_in");
  await expect(page.getByRole("alert").filter({ hasText: "Přihlášení se nepovedlo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Přihlásit se přes Google" })).toBeVisible();
});
