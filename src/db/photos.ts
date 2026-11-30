/**
 * Product photos ship with the app: one 800x600 WebP per Product in public/products/, named by slug, and a JPEG copy
 * of it next to it for Telegram, whose docs name no image format for a photo sent by URL.
 */
export const PRODUCT_PHOTO_WIDTH = 800;
export const PRODUCT_PHOTO_HEIGHT = 600;

/** The public path stored in `products.photo`, and the file's place under public/. */
export function productPhotoPath(slug: string): string {
  return `/products/${slug}.webp`;
}

/** The public path of the JPEG copy of a Product's photo, given the path of its WebP; null for any path that is not one of ours. */
export function productJpegPath(photo: string): string | null {
  const found = /^\/products\/([a-z0-9-]+)\.webp$/.exec(photo);
  return found ? `/products/${found[1]}.jpg` : null;
}
