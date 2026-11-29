import { expect, test } from "@playwright/test";

// The Staff flow against the demo seed at the fixed instant (Tuesday 2026-12-01, 10:00 Prague time).
// It runs last (alphabetical order) and leaves Karolína Němcová's Reservation picked up: the other
// specs do not look at it.
// The demo owner's credentials are public (README.md).
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };

test.use({ locale: "cs-CZ" });

/** The number of pages of a PDF: its page objects, "/Type /Page" but not the "/Type /Pages" tree. */
function pdfPages(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
}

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

  // The Bake Plan: today's runs with their totals and locks (the clock is 10:00).
  await page.getByRole("link", { name: "Plán pečení" }).click();
  await expect(page).toHaveURL(/\/staff\/peceni$/);
  await expect(page.getByRole("heading", { name: "Plán pečení" })).toBeVisible();
  const runs = page.getByTestId("bake-run");
  const afternoon = runs.filter({ hasText: "Rohlík 14:30 — 68 (60 + 8 rezervací)" });
  await expect(afternoon).toHaveCount(1);
  await expect(afternoon).toContainText("Uzávěrka 12:30");
  await expect(afternoon).not.toContainText("Konečné");
  const morning = runs.filter({ hasText: /^Rohlík 6:00/ });
  await expect(morning).toContainText("Konečné");
  // The first visit shows no changes. The visit is recorded after the page has loaded, so the second
  // visit says nothing changed.
  await expect(page.getByTestId("changes")).toHaveCount(0);
  await expect(page.getByTestId("plan-seen")).toBeAttached();
  await expect(page.getByTestId("changes")).toHaveCount(0); // recording does not redraw the page
  await page.reload();
  await expect(page.getByTestId("changes")).toContainText("se nic nezměnilo");

  // The print view of today (40 runs on a Tuesday) is one A4 page.
  await page.getByRole("link", { name: "Tisk plánu" }).click();
  await expect(page).toHaveURL(/\/staff\/peceni\/tisk\?den=2026-12-01$/);
  await expect(page.getByRole("heading", { name: /^Plán pečení – / })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vytisknout" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Zpět na plán" })).toBeVisible();
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  expect(pdfPages(pdf)).toBe(1);

  // So is the demo's fullest day: Saturday has 42 Counter Stock runs plus Soňa Veselá's cake.
  await page.goto("/staff/peceni/tisk?den=2026-12-05");
  await expect(page.getByRole("heading", { name: /^Plán pečení – sobota/ })).toBeVisible();
  const saturday = await page.pdf({ format: "A4", preferCSSPageSize: true });
  expect(pdfPages(saturday)).toBe(1);

  // The 14-day overview: the cake that is made to order is marked, and the filter keeps what is new.
  await page.goto("/staff/peceni");
  await page.getByRole("link", { name: "Přehled" }).click();
  await expect(page).toHaveURL(/\/staff\/prehled$/);
  await expect(page.getByRole("heading", { name: "Přehled na 14 dní" })).toBeVisible();
  const linh = page.getByTestId("overview-reservation").filter({ hasText: "Linh Pham" });
  await expect(linh).toContainText("Medovník");
  await expect(linh).toContainText("Na zakázku");
  await expect(linh).toContainText("Čeká na potvrzení");
  await page.getByRole("link", { name: "Nové od včerejška" }).click();
  await expect(page).toHaveURL(/\/staff\/prehled\?nove=1$/);
  await expect(page.getByRole("link", { name: "Nové od včerejška" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByTestId("overview-reservation").filter({ hasText: "Linh Pham" })).toBeVisible();
  // Reservations that came in earlier than yesterday are not there any more.
  await expect(page.getByTestId("overview-reservation").filter({ hasText: "Pavel Beneš" })).toHaveCount(0);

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

test.describe("in an English browser", () => {
  test.use({ locale: "en-US" });

  test("the Staff screens are still Czech", async ({ page }) => {
    await page.goto("/staff/prihlaseni?next=%2Fstaff%2Fpeceni");
    await page.getByLabel("E-mail").fill(OWNER.email);
    await page.getByLabel("Heslo").fill(OWNER.password);
    await page.getByRole("button", { name: "Přihlásit se" }).click();
    await expect(page).toHaveURL(/\/staff\/peceni$/);

    await expect(page.locator("html")).toHaveAttribute("lang", "cs");
    // Czech plural rules: 2 reserved pieces are "2 rezervace", not "2 rezervací" (English would pick "other").
    const bread = page.getByTestId("bake-run").filter({ hasText: "Pšenično-žitný chléb 5:00 — 22 (20 + 2 rezervace)" });
    await expect(bread).toHaveCount(1);
  });
});
