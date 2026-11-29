import { expect, test } from "@playwright/test";

// The Staff flow against the demo seed at the fixed instant (Tuesday 2026-12-01, 10:00 Prague time).
// It runs last (alphabetical order) and leaves Karolína Němcová's Reservation confirmed: the other
// specs do not look at it. Ticket 08 extends this spec with search and pickup.
// The demo owner's credentials are public (README.md).
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };

test.use({ locale: "cs-CZ" });

test("Staff are sent to sign-in, reach the desk, confirm a Reservation and sign out", async ({ page }) => {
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

  // Signing out closes the desk again.
  await page.getByRole("button", { name: "Odhlásit" }).click();
  await expect(page).toHaveURL(/\/staff\/prihlaseni$/);
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/prihlaseni\?next=%2Fstaff$/);
});

test("a Staff API route answers 401 without a session", async ({ request }) => {
  const response = await request.post("/api/staff/reservations/1/confirm", { maxRedirects: 0 });
  expect(response.status()).toBe(401);
});
