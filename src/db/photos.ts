/**
 * Product photos are 800x600 WebP files. A stock photo ships with the app, one per demo Product in public/products/, named
 * by slug. An upload is a row of `product_photos`, served by src/app/photos/[file]/route.ts.
 */
export const PRODUCT_PHOTO_WIDTH = 800;
export const PRODUCT_PHOTO_HEIGHT = 600;

/** The public path stored in `products.photo`, and the file's place under public/. */
export function productPhotoPath(slug: string): string {
  return `/products/${slug}.webp`;
}

/** Is this `products.photo` one of the photos that ship with the app (and so needs the "illustrative photo" label)? */
export function isStockPhoto(photo: string): boolean {
  return photo.startsWith("/products/");
}

/** The public path stored in `products.photo` for an upload. */
export function uploadedPhotoPath(id: number): string {
  return `/photos/${id}.webp`;
}

/** The id of the upload that a `products.photo` (or the file name of a request) names, or null when it is not an upload's path. */
export function uploadedPhotoId(path: string): number | null {
  const match = /^\/photos\/([1-9]\d{0,8})\.webp$/.exec(path);
  return match ? Number(match[1]) : null;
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
