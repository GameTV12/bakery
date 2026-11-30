import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateImage } from "ai";
import sharp from "sharp";
import { DEMO_CATALOG } from "../src/db/demo-data";
import { PHOTO_SUBJECTS } from "../src/db/photo-subjects";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH, productJpegPath, productPhotoPath } from "../src/db/photos";

// Run through `npm run photos`.
//
//   npm run photos -- --placeholders [slug ...]   draws neutral placeholders locally, no network
//   npm run photos -- [slug ...]                  generates AI photos through the Vercel AI Gateway
//   npm run photos -- --jpegs [slug ...]          makes the JPEG copies from the WebP files that exist, locally, no network
//
// Without slugs it does every demo Product. The files are public/products/<slug>.webp, 800x600, and next to each a
// <slug>.jpg of the same picture: Telegram gets the JPEG, because its docs name no image format for a photo sent by URL.
// The first two modes write both files; --jpegs only the JPEG.
// The AI mode needs AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN (from .env.local) and a card on the
// Vercel team: without one the Gateway answers 403. It costs about USD 0.007 per photo (the
// Gateway catalog price on 2026-11-29). The AI mode has not run yet: its first call got that 403.

/** The Gateway model ID. */
const IMAGE_MODEL = "recraft/recraft-v4.1-flash";
/** A size the model supports, 4:3 enough to crop to 800x600 without losing resolution. */
const GENERATION_SIZE = "1365x1024";

const STYLE =
  "Bakery menu photograph. The product sits alone in the centre of a small round light-oak board on a pale linen cloth. Plain warm cream background, soft daylight from the left, 45-degree camera angle, shallow depth of field, natural colours, photorealistic. No text, no labels, no logos, no hands, no people.";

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
async function toPhotos(input: Buffer | Uint8Array): Promise<{ webp: Buffer; jpeg: Buffer }> {
  const picture = sharp(input).resize(PRODUCT_PHOTO_WIDTH, PRODUCT_PHOTO_HEIGHT, { fit: "cover" });
  return {
    webp: await picture.clone().webp({ quality: 82 }).toBuffer(),
    jpeg: await picture.clone().flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer(),
  };
}

const fileOf = (publicPath: string) => path.join(OUTPUT_DIR, path.basename(publicPath));

async function writePhotos(slug: string, input: Buffer | Uint8Array): Promise<void> {
  const { webp, jpeg } = await toPhotos(input);
  await writeFile(fileOf(productPhotoPath(slug)), webp);
  await writeFile(fileOf(productJpegPath(productPhotoPath(slug))!), jpeg);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const placeholders = args.includes("--placeholders");
  const jpegs = args.includes("--jpegs");
  const slugArgs = args.filter((a) => !a.startsWith("--"));
  const unknownFlags = args.filter((a) => a.startsWith("--") && a !== "--placeholders" && a !== "--jpegs");
  if (unknownFlags.length === 0 && placeholders && jpegs) throw new Error("Use only one of --placeholders and --jpegs.");
  if (unknownFlags.length > 0) throw new Error(`Unknown option: ${unknownFlags.join(", ")}`);

  const unknownSlugs = slugArgs.filter((s) => !products.some((p) => p.slug === s));
  if (unknownSlugs.length > 0) throw new Error(`Unknown Product slug: ${unknownSlugs.join(", ")}`);
  const selected = slugArgs.length > 0 ? products.filter((p) => slugArgs.includes(p.slug)) : products;

  await mkdir(OUTPUT_DIR, { recursive: true });

  if (jpegs) {
    for (const { slug } of selected) {
      const webp = await readFile(fileOf(productPhotoPath(slug)));
      await writeFile(fileOf(productJpegPath(productPhotoPath(slug))!), (await toPhotos(webp)).jpeg);
      console.log(`jpeg ${slug}`);
    }
    console.log(`Done: ${selected.length} JPEGs in ${OUTPUT_DIR}`);
    return;
  }

  if (placeholders) {
    for (const { slug, category } of selected) {
      await writePhotos(slug, Buffer.from(placeholderSvg(category)));
      console.log(`placeholder ${slug}`);
    }
    console.log(`Done: ${selected.length} placeholders in ${OUTPUT_DIR}`);
    return;
  }

  // Check every subject before the first (paid) call.
  const missing = selected.filter((p) => !PHOTO_SUBJECTS[p.slug]);
  if (missing.length > 0) {
    throw new Error(`No photo subject for: ${missing.map((p) => p.slug).join(", ")}`);
  }

  const failures: { slug: string; message: string }[] = [];
  for (const { slug } of selected) {
    try {
      const { image } = await generateImage({
        model: IMAGE_MODEL,
        prompt: `${PHOTO_SUBJECTS[slug]} ${STYLE}`,
        size: GENERATION_SIZE,
      });
      await writePhotos(slug, image.uint8Array);
      console.log(`generated ${slug}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ slug, message });
      console.error(`FAILED ${slug}: ${message}`);
    }
  }

  console.log(`Done: ${selected.length - failures.length} of ${selected.length} generated.`);
  if (failures.length > 0) {
    console.error("Failures:");
    for (const f of failures) console.error(`  ${f.slug}: ${f.message}`);
    process.exitCode = 1;
  }
}

await main();
