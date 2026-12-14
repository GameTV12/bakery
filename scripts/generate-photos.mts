import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { DEMO_CATALOG } from "../src/db/demo-data";
import { PHOTO_SOURCES, type PhotoSource } from "../src/db/photo-sources";
import { cropBox, PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH, productJpegPath, productPhotoPath } from "../src/db/photos";

// Run through `npm run photos`.
//
//   npm run photos -- [slug ...]                  downloads the stock photos of src/db/photo-sources.ts and crops them to 4:3
//   npm run photos -- --placeholders [slug ...]   draws neutral placeholders locally, no network
//
// Without slugs it does every Product. The files are public/products/<slug>.webp, 800x600, and next to each a
// <slug>.jpg of the same picture: Telegram gets the JPEG, because its docs name no image format for a photo sent by URL.
// Nothing secret is needed. A slug that fails (not an image, a crop that would need upscaling, a crop of a photo that is
// listed as not cropped) is reported at the end and the others go on; the exit code is then 1.

/** The pause between two downloads, so that the sources are not hammered. */
const PAUSE_MS = 2000;
/** A generic client name: nothing of the project goes to the sources. */
const USER_AGENT = "photo-fetch/1.0";

const OUTPUT_DIR = path.resolve(import.meta.dirname, "..", "public", "products");

const products = DEMO_CATALOG.flatMap((category) =>
  category.products.map((p) => ({ slug: p.slug, category: category.slug })),
);

/** One simple line drawing per category, in an 800x600 box. */
const GLYPHS: Record<string, string> = {
  // loaf: a dome on a flat base, with three scores
  chleby: `
    <path d="M190 390 C190 270 280 205 400 205 C520 205 610 270 610 390 Z"/>
    <path d="M300 250 L275 335 M400 235 L400 335 M500 250 L525 335"/>`,
  // roll: an oval with curved scores
  pecivo: `
    <ellipse cx="400" cy="300" rx="215" ry="115"/>
    <path d="M285 215 C320 260 320 340 285 385 M400 187 C435 245 435 355 400 413 M515 215 C550 260 550 340 515 385"/>`,
  // croissant: a crescent with segment lines
  sladke: `
    <path d="M165 395 C185 260 285 195 400 195 C515 195 615 260 635 395 C595 350 565 342 535 352 C505 270 295 270 265 352 C235 342 205 350 165 395 Z"/>
    <path d="M318 215 L300 275 M400 196 L400 262 M482 215 L500 275"/>`,
  // pretzel: a looped knot with crossing arms
  slane: `
    <path d="M255 410 C170 335 190 205 290 200 C352 197 395 245 400 300 C405 245 448 197 510 200 C610 205 630 335 545 410"/>
    <path d="M255 410 C335 400 400 335 475 255 M545 410 C465 400 400 335 325 255"/>`,
  // cake: a tall round cake with icing and one candle
  dorty: `
    <path d="M225 300 L225 405 C225 435 575 435 575 405 L575 300"/>
    <ellipse cx="400" cy="300" rx="175" ry="42"/>
    <path d="M225 345 C265 375 305 335 345 365 C385 395 425 335 465 365 C505 390 545 345 575 355"/>
    <path d="M400 258 L400 185"/>
    <path d="M400 150 C420 168 420 185 400 185 C380 185 380 168 400 150 Z"/>`,
};

function placeholderSvg(category: string): string {
  const glyph = GLYPHS[category];
  if (!glyph) throw new Error(`No placeholder glyph for category ${category}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PRODUCT_PHOTO_WIDTH}" height="${PRODUCT_PHOTO_HEIGHT}" viewBox="0 0 800 600">
  <defs>
    <radialGradient id="bg" cx="50%" cy="45%" r="75%">
      <stop offset="0%" stop-color="#fdf6e7"/>
      <stop offset="100%" stop-color="#f1e0bf"/>
    </radialGradient>
  </defs>
  <rect width="800" height="600" fill="url(#bg)"/>
  <circle cx="400" cy="300" r="245" fill="#f8ecd2" stroke="#ead3a5" stroke-width="4"/>
  <g fill="none" stroke="#a9763f" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
</svg>`;
}

/** The 800x600 picture as the WebP of the site and the JPEG of Telegram. */
async function toPhotos(picture: Sharp): Promise<{ webp: Buffer; jpeg: Buffer }> {
  return {
    webp: await picture.clone().webp({ quality: 82 }).toBuffer(),
    jpeg: await picture.clone().flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer(),
  };
}

const fileOf = (publicPath: string) => path.join(OUTPUT_DIR, path.basename(publicPath));

async function writePhotos(slug: string, picture: Sharp): Promise<void> {
  const { webp, jpeg } = await toPhotos(picture);
  await writeFile(fileOf(productPhotoPath(slug)), webp);
  await writeFile(fileOf(productJpegPath(productPhotoPath(slug))!), jpeg);
}

/** Downloads the file of a manifest entry; throws when the answer is not an image. */
async function download(entry: PhotoSource): Promise<Buffer> {
  const response = await fetch(entry.file, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(entry.file).hostname}`);
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new Error(`not an image (content-type "${type}")`);
  return Buffer.from(await response.arrayBuffer());
}

/** The 800x600 picture of a manifest entry: orientation applied, cropped to 4:3 around the focus, resized. */
async function cropped(entry: PhotoSource, downloaded: Buffer): Promise<Sharp> {
  let oriented: Buffer;
  let width: number | undefined;
  let height: number | undefined;
  try {
    oriented = await sharp(downloaded).rotate().toBuffer();
    ({ width, height } = await sharp(oriented).metadata());
  } catch {
    throw new Error("not an image (the file cannot be read)");
  }
  if (!width || !height) throw new Error("not an image (no size)");

  const box = cropBox({ width, height, focus: entry.focus, zoom: entry.zoom });
  if (box.width < PRODUCT_PHOTO_WIDTH || box.height < PRODUCT_PHOTO_HEIGHT) {
    throw new Error(`the crop is ${box.width}x${box.height}, smaller than ${PRODUCT_PHOTO_WIDTH}x${PRODUCT_PHOTO_HEIGHT} (image ${width}x${height})`);
  }
  if (!entry.cropped && (box.width !== width || box.height !== height)) {
    throw new Error(`listed as not cropped, but the 4:3 box is ${box.width}x${box.height} of an image ${width}x${height}`);
  }
  return sharp(oriented).extract(box).resize(PRODUCT_PHOTO_WIDTH, PRODUCT_PHOTO_HEIGHT);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const placeholders = args.includes("--placeholders");
  const slugArgs = args.filter((a) => !a.startsWith("--"));
  const unknownFlags = args.filter((a) => a.startsWith("--") && a !== "--placeholders");
  if (unknownFlags.length > 0) throw new Error(`Unknown option: ${unknownFlags.join(", ")}`);

  const unknownSlugs = slugArgs.filter((s) => !products.some((p) => p.slug === s));
  if (unknownSlugs.length > 0) throw new Error(`Unknown Product slug: ${unknownSlugs.join(", ")}`);
  const selected = slugArgs.length > 0 ? products.filter((p) => slugArgs.includes(p.slug)) : products;

  await mkdir(OUTPUT_DIR, { recursive: true });

  if (placeholders) {
    for (const { slug, category } of selected) {
      await writePhotos(slug, sharp(Buffer.from(placeholderSvg(category))).resize(PRODUCT_PHOTO_WIDTH, PRODUCT_PHOTO_HEIGHT));
      console.log(`placeholder ${slug}`);
    }
    console.log(`Done: ${selected.length} placeholders in ${OUTPUT_DIR}`);
    return;
  }

  const failures: { slug: string; message: string }[] = [];
  let first = true;
  for (const { slug } of selected) {
    const entry = PHOTO_SOURCES.find((s) => s.slug === slug);
    if (!entry) {
      failures.push({ slug, message: "no entry in src/db/photo-sources.ts" });
      console.error(`FAILED ${slug}: no entry in src/db/photo-sources.ts`);
      continue;
    }
    if (!first) await sleep(PAUSE_MS);
    first = false;
    try {
      await writePhotos(slug, await cropped(entry, await download(entry)));
      console.log(`photo ${slug}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ slug, message });
      console.error(`FAILED ${slug}: ${message}`);
    }
  }

  console.log(`Done: ${selected.length - failures.length} of ${selected.length} photos in ${OUTPUT_DIR}.`);
  if (failures.length > 0) {
    console.error("Failures:");
    for (const f of failures) console.error(`  ${f.slug}: ${f.message}`);
    process.exitCode = 1;
  }
}

await main();
