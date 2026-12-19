# 08: Upload a Product photo

**What to build:** The owner can upload a Product's photo on the new Product page and in the editor. The browser crops it to 4:3, the server makes it an 800×600 WebP and keeps it in Postgres, and the menu shows it without the "ilustrační foto" badge.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- Unit tests for the server's photo step (sharp):
  - a 3000×2000 JPEG with EXIF (GPS) becomes an 800×600 WebP without EXIF;
  - PNG and WebP are accepted;
  - more than 1 MB is the photo error;
  - a file that isn't an image (or claims a wrong type) is the photo error.
- A unit test for the badge rule: `/products/<slug>.webp` is a stock photo, and `/photos/<id>.webp` is not.
- Integration tests:
  - saving a Product with an upload stores a row and sets `photo` to `/photos/<id>.webp`;
  - replacing the upload deletes the old row, and so does choosing a stock photo or no photo;
  - the seed deletes every upload.
- Route tests for `/photos/[file]`:
  - 200 with the bytes, `image/webp` and the immutable cache header;
  - 404 for an unknown id or a bad file name.
- An e2e test: on the new Product page, choose a fixture photo, see the preview and save. The menu shows the photo without the badge.

- [x] A `product_photos` table and its migration: id, `bytea` data, width, height, created at.
- [x] The photo field offers no photo, the stock photos, or "Nahrát vlastní" with `<input type="file" accept="image/*">`. On a phone that also offers the camera.
- [x] In the browser, the chosen picture is drawn centre-cropped to 4:3 at 800×600, encoded as WebP (JPEG 0.85 where the canvas can't make WebP), and shown as a preview. Only that is sent.
- [x] The server checks the type and size, then decodes, crops and resizes with sharp, and re-encodes as WebP. sharp moves to `dependencies`.
- [x] `/photos/[file]` serves an upload from Postgres with `Cache-Control: public, max-age=31536000, immutable`.
- [x] `ProductPhoto` shows the badge only for stock photos. The photo credits page is unchanged.
- [x] Upload works on the new Product page and in the editor. An editor without an upload keeps its current photo.
- [x] The seed, and so the nightly reset, deletes the uploads.
- [x] New strings are in all five languages.

## Comments

- Product form: `src/components/product-form.tsx` (`PHOTO_CHOICES` select). Validation: `src/catalog/service.ts` (`photo` must be one of `PHOTO_CHOICES` today). Display: `src/components/product-photo.tsx` (`next/image`, `unoptimized`). Stock photos: `src/catalog/photos.ts` and `src/db/photos.ts`.
- Body limit: Server Actions take 1 MB by default. Read `node_modules/next/dist/docs/` for this version's `serverActions` options before changing anything. The browser's 800×600 file is about 50–200 KB, so the default should do.
- Safari's `canvas.toBlob(…, "image/webp")` gives a PNG. Check the blob's type, and use JPEG when it isn't WebP.
- The route belongs outside `/staff`, so the menu can load it, and outside `public/`, which only serves files.
- Done on 2026-12-19.
  - The file input accepts `image/jpeg,image/png,image/webp` rather than `image/*`. Those are the types the server takes. An iPhone also turns a HEIC photo into a JPEG when HEIC isn't accepted. Phones should still offer the camera for image types, but that hasn't been tried on a device: it goes in the owner's checklist (ticket 12).
  - In Chromium, a 12-megapixel JPEG of 1.9 MB became a 67 KB WebP in the browser.
  - The Server Action body limit stays at its default.
  - Not covered automatically: Safari's JPEG fallback, and a raw upload without JavaScript (only the server's unit tests check that path).
