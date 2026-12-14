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

/** A box inside an image, in whole pixels. */
export type CropBox = { left: number; top: number; width: number; height: number };

/**
 * The part of an image that becomes a Product's photo: the largest 4:3 box in the image, divided by the zoom (1 or more),
 * centred on the focus (0 to 1 across and down, the middle by default). A box that would leave the image is moved, not shrunk.
 */
export function cropBox({
  width,
  height,
  focus = { x: 0.5, y: 0.5 },
  zoom = 1,
}: {
  width: number;
  height: number;
  focus?: { x: number; y: number };
  zoom?: number;
}): CropBox {
  const ratio = PRODUCT_PHOTO_WIDTH / PRODUCT_PHOTO_HEIGHT;
  const largestWidth = Math.min(width, height * ratio);
  const boxWidth = Math.min(width, Math.round(largestWidth / zoom));
  const boxHeight = Math.min(height, Math.round(boxWidth / ratio));
  const place = (centre: number, box: number, whole: number) => Math.max(0, Math.min(whole - box, Math.round(centre - box / 2)));
  return {
    left: place(focus.x * width, boxWidth, width),
    top: place(focus.y * height, boxHeight, height),
    width: boxWidth,
    height: boxHeight,
  };
}
