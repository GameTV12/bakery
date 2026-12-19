import { expect, type Page, test } from "@playwright/test";

// A Reservation's card is tinted by its status, on the desk and on the Packing List. The demo seed at the
// fixed instant (Tuesday 2026-12-01, 10:00 Prague time) has every status. This file runs before
// staff.spec.ts, which confirms and hands over Karolína Němcová's pending Reservation.
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };

test.use({ locale: "cs-CZ" });

async function signInTo(page: Page, path: string) {
  await page.goto(`/staff/prihlaseni?next=${encodeURIComponent(path)}`);
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill(OWNER.password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replaceAll("/", "\\/")}$`));
}

test("on the desk every status has its tint, and the status word stays", async ({ page }) => {
  await signInTo(page, "/staff");
  const card = (name: string) => page.getByTestId("reservation").filter({ hasText: name });

  const cases = [
    { name: "Lucie Králová", status: "picked_up", tint: /\bbg-tint-picked-up\b/, word: "Vyzvednuto" },
    { name: "Jakub Veselý", status: "cancelled", tint: /\bbg-tint-cancelled\b/, word: "Zrušeno" },
    { name: "Pham Thu Huong", status: "confirmed", tint: /\bbg-tint-confirmed\b/, word: "Potvrzeno" },
    { name: "Karolína Němcová", status: "pending", tint: /\bbg-tint-pending\b/, word: "Čeká na potvrzení" },
  ];
  for (const c of cases) {
    const el = card(c.name);
    await expect(el, c.name).toHaveAttribute("data-status", c.status);
    await expect(el, c.name).toHaveClass(c.tint);
    await expect(el, c.name).not.toHaveClass(/opacity-70/);
    await expect(el.getByTestId("status"), c.name).toHaveText(c.word);
  }
  // The label of a confirmed Reservation is blue; the others keep the ink.
  await expect(card("Pham Thu Huong").getByTestId("status")).toHaveClass(/\btext-tint-confirmed-ink\b/);
  await expect(card("Lucie Králová").getByTestId("status")).not.toHaveClass(/text-tint-confirmed-ink/);

  // A No-show is a confirmed Reservation of a day that has closed.
  await page.goto("/staff?den=2026-11-30");
  const noShow = card("Eva Procházková");
  await expect(noShow).toHaveAttribute("data-status", "no_show");
  await expect(noShow).toHaveClass(/\bbg-tint-no-show\b/);
  await expect(noShow.getByTestId("status")).toHaveText("Nevyzvednuto");
});

test("on the Packing List the open Reservations are yellow or blue", async ({ page }) => {
  await signInTo(page, "/staff/baleni");
  const card = (name: string) => page.getByTestId("packing-reservation").filter({ hasText: name });

  await expect(card("Karolína Němcová")).toHaveAttribute("data-status", "pending");
  await expect(card("Karolína Němcová")).toHaveClass(/\bbg-tint-pending\b/);
  await expect(card("Pham Thu Huong")).toHaveAttribute("data-status", "confirmed");
  await expect(card("Pham Thu Huong")).toHaveClass(/\bbg-tint-confirmed\b/);
  await expect(card("Pham Thu Huong")).toContainText("Potvrzeno");
});
