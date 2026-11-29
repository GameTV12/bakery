import { expect, test } from "@playwright/test";

// The Staff flow against the demo seed at the fixed instant (Tuesday 2026-12-01, 10:00 Prague time).
// It runs last (alphabetical order) and leaves Karolína Němcová's Reservation picked up: the other
// specs do not look at it.
// The demo owner's credentials are public (README.md).
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };

test.use({ locale: "cs-CZ" });

test("Staff are sent to sign-in, reach the desk, confirm a Reservation, pack and hand it over, and sign out", async ({ page }) => {
  // Without a session the desk is not reachable, and sign-in brings the user back to it.
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/prihlaseni\?next=%2Fstaff$/);
  await expect(page.getByRole("heading", { name: "Přihlášení pro obsluhu" })).toBeVisible();

  // A wrong password says so and stays on the page.
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill("not-the-password");
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page.getByText("Přihlášení se nezdařilo")).toBeVisible();

  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill(OWNER.password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByTestId("day")).toContainText("1. prosince 2026");

  // The Reservation waiting for confirmation comes first, with its phone, items and total.
  const cards = page.getByTestId("reservation");
  const karolina = cards.first();
  await expect(karolina).toContainText("Karolína Němcová");
  await expect(karolina).toContainText("18:30");
  await expect(karolina.getByTestId("status")).toHaveText("Čeká na potvrzení");
  await expect(karolina).toContainText("Houska, 24 ks");
  await expect(karolina.getByRole("link", { name: /Zavolat Karolína Němcová/ })).toHaveAttribute("href", "tel:+420700000118");
  await expect(page.getByRole("heading", { name: /Čeká na potvrzení/ })).toBeVisible();

  // The rest of the day follows by pickup time, picked-up and cancelled ones too.
  await expect(cards.nth(1)).toContainText("Lucie Králová");
  await expect(cards.nth(1).getByTestId("status")).toHaveText("Vyzvednuto");
  await expect(cards.filter({ hasText: "Jakub Veselý" }).getByTestId("status")).toHaveText("Zrušeno");

  // Confirm: the page comes back to the same day, now with the status changed.
  await karolina.getByRole("button", { name: "Potvrdit" }).click();
  await expect(page).toHaveURL(/\/staff\?den=2026-12-01$/);
  const confirmed = cards.filter({ hasText: "Karolína Němcová" });
  await expect(confirmed.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(confirmed.getByRole("button", { name: "Potvrdit" })).toHaveCount(0);

  // The packing list shows what is still to prepare, by pickup hour.
  await page.getByRole("link", { name: "Balení" }).click();
  await expect(page).toHaveURL(/\/staff\/baleni$/);
  const hour = page.getByTestId("hour").filter({ hasText: "18:00–18:59" });
  await expect(hour).toContainText("Karolína Němcová");
  await expect(hour).toContainText("Houska, 24 ks");
  await expect(hour).toContainText("Potvrzeno");

  // At the counter, a search without diacritics finds the one Reservation; "Otevřít" opens its pickup view.
  await page.getByRole("link", { name: "Výdej" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej$/);
  await expect(page.getByRole("button", { name: "Skenovat QR kód" })).toBeVisible(); // the camera itself is checked by hand
  await page.getByLabel("Kód, jméno nebo telefon").fill("nemcova");
  await page.getByRole("button", { name: "Hledat" }).click();
  // A name always shows the list, even with one result: only a code or a phone opens a Reservation at once.
  await expect(page).toHaveURL(/\/staff\/vydej\?q=nemcova$/);
  await expect(page.getByTestId("result")).toHaveCount(1);
  await expect(page.getByTestId("result")).toContainText("Karolína Němcová");
  await page.getByRole("link", { name: "Otevřít" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\/\d+$/);
  await expect(page.getByTestId("name")).toHaveText("Karolína Němcová");
  await expect(page.getByTestId("status")).toHaveText("Potvrzeno");
  await expect(page.getByText("Houska, 24 ks")).toBeVisible();
  await expect(page.getByTestId("total")).toHaveText(/^228\sKč$/);
  await expect(page.getByTestId("payment")).toContainText("Nezaplaceno");
  await expect(page.getByRole("link", { name: /Zavolat Karolína Němcová/ })).toHaveAttribute("href", "tel:+420700000118");

  // "Vydáno": the Reservation is picked up and there is nothing left to press.
  await page.getByRole("button", { name: "Vydáno" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\/\d+$/);
  await expect(page.getByTestId("status")).toHaveText("Vyzvednuto");
  await expect(page.getByRole("button", { name: "Vydáno" })).toHaveCount(0);

  // For the next Customer: a picked-up Reservation is not found any more.
  await page.getByRole("link", { name: "Další zákazník" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej$/);
  await page.getByLabel("Kód, jméno nebo telefon").fill("nemcova");
  await page.getByRole("button", { name: "Hledat" }).click();
  await expect(page).toHaveURL(/\/staff\/vydej\?q=nemcova$/);
  await expect(page.getByTestId("nothing-found")).toBeVisible();

  // Signing out closes the desk again.
  await page.getByRole("button", { name: "Odhlásit" }).click();
  await expect(page).toHaveURL(/\/staff\/prihlaseni$/);
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/prihlaseni\?next=%2Fstaff$/);
});

test("a Staff API route answers 401 without a session", async ({ request }) => {
  for (const action of ["confirm", "decline", "pickup"]) {
    const response = await request.post(`/api/staff/reservations/1/${action}`, { maxRedirects: 0 });
    expect(response.status(), action).toBe(401);
  }
});
