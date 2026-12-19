import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { E2E_DATABASE_URL, withPool } from "../tests/support/database";
import { findCard } from "../tests/support/menu";

// The owner uploads a Product's photo: the browser crops it to 4:3 and makes it small, the server keeps it in Postgres,
// and the menu shows it without the "ilustrační foto" badge. The new Product is removed at the end, so that the other
// specs see the seed. This file runs before reservation.spec.ts and staff.spec.ts.
const OWNER = { email: "majitel@bakery8.test", password: "bakery8-demo" };
const NAME = "Fotkový koláč";

test.use({ locale: "cs-CZ" });

test.afterAll(async () => {
  await withPool(E2E_DATABASE_URL, async (pool) => {
    await pool.query("DELETE FROM products WHERE name->>'cs' = $1", [NAME]);
    await pool.query("DELETE FROM product_photos");
  });
});

/** A 12-megapixel JPEG with grain, as a phone makes it: more than the 1 MB that the server takes. */
async function phonePhoto(): Promise<Buffer> {
  const noise = Buffer.alloc(4000 * 3000 * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = 128 + (((i * 2654435761) >>> 0) % 17) - 8;
  return sharp(path.join(process.cwd(), "public/products/dort-cokoladovy.webp"))
    .resize(4000, 3000)
    .composite([{ input: noise, raw: { width: 4000, height: 3000, channels: 3 }, blend: "overlay" }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function signInTo(page: Page, next: string) {
  await page.goto(`/staff/prihlaseni?next=${encodeURIComponent(next)}`);
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Heslo").fill(OWNER.password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replaceAll("/", "\\/")}$`));
}

test("the owner uploads a photo of a new Product, and the menu shows it without the badge", async ({ page }) => {
  const photo = await phonePhoto();
  expect(photo.length).toBeGreaterThan(1024 * 1024); // the server would refuse this one: the browser has to make it small

  await signInTo(page, "/staff/nastaveni/vyrobky/novy");
  await page.getByLabel("Název česky").fill(NAME);
  await page.getByLabel("Krátký popis česky").fill("Koláč s vlastní fotkou.");
  await page.getByLabel("Kategorie").selectOption({ label: "Sladké pečivo" });
  await page.getByLabel("Cena v Kč včetně DPH").fill("55");

  const file = page.getByLabel("Nahrát vlastní");
  await expect(file).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  await file.setInputFiles({ name: "kolac.jpg", mimeType: "image/jpeg", buffer: photo });
  const preview = page.getByTestId("photo-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("alt", "Náhled nahrané fotky");
  // The input now holds the small 800x600 file that the browser made, not the camera's.
  const sent = await file.evaluate((input: HTMLInputElement) => ({ size: input.files![0].size, type: input.files![0].type, count: input.files!.length }));
  expect(sent).toMatchObject({ type: "image/webp", count: 1 });
  expect(sent.size).toBeLessThan(300_000);
  expect(await preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([800, 600]);

  // Choosing a photo from the list instead takes the file back.
  await page.locator('select[name="photo"]').selectOption({ label: "Vánočka" });
  await expect(preview).toHaveCount(0);
  expect(await file.evaluate((input: HTMLInputElement) => input.files!.length)).toBe(0);
  await file.setInputFiles({ name: "kolac.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(preview).toBeVisible();

  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/nastaveni\/vyrobky\/\d+$/);
  await expect(page.getByRole("heading", { name: NAME, level: 1 })).toBeVisible();

  // The Product's photo is an upload, served from Postgres, and the editor offers it as the current photo.
  const saved = page.locator('img[src^="/photos/"]').first();
  const src = await saved.getAttribute("src");
  expect(src).toMatch(/^\/photos\/\d+\.webp$/);
  const served = await page.request.get(src!);
  expect(served.status()).toBe(200);
  expect(served.headers()["content-type"]).toBe("image/webp");
  expect(served.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  expect((await sharp(await served.body()).metadata())).toMatchObject({ format: "webp", width: 800, height: 600 });
  await expect(page.locator('select[name="photo"]')).toHaveValue(src!);
  await expect(page.locator('select[name="photo"]').locator("option:checked")).toHaveText("Vlastní fotka (nahraná)");
  await expect(page.getByText("ilustrační foto")).toHaveCount(0);

  // Saving again without a file keeps it.
  await page.getByLabel("Cena v Kč včetně DPH").fill("56");
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("status").first()).toHaveText("Uloženo.");
  await expect(page.locator('img[src^="/photos/"]').first()).toHaveAttribute("src", src!);

  // The menu shows the photo, and only a stock photo has the badge.
  await page.goto("/");
  const own = await findCard(page, NAME);
  await expect(own.locator(`img[src="${src}"]`)).toBeVisible();
  await expect(own.getByText("ilustrační foto")).toHaveCount(0);
  await expect(own.locator(`img[src="${src}"]`)).toHaveJSProperty("complete", true);
  expect(await own.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(800);
  const stock = await findCard(page, "Vánočka");
  await expect(stock.getByText("ilustrační foto")).toBeVisible();
});

test("an upload that is not a picture is refused with a message, and nothing is stored", async ({ page }) => {
  await signInTo(page, "/staff/nastaveni/vyrobky/novy");
  const file = page.getByLabel("Nahrát vlastní");
  await file.setInputFiles({ name: "kolac.jpg", mimeType: "image/jpeg", buffer: Buffer.from("this is not a picture") });
  await expect(page.getByText("Tento soubor nejde přečíst jako fotka")).toBeVisible();
  await expect(page.getByTestId("photo-preview")).toHaveCount(0);
  expect(await file.evaluate((input: HTMLInputElement) => input.files!.length)).toBe(0);
});
