/** Product photos ship with the app: one 800x600 WebP per Product in public/products/, named by slug. */
export const PRODUCT_PHOTO_WIDTH = 800;
export const PRODUCT_PHOTO_HEIGHT = 600;

/** The public path stored in `products.photo`, and the file's place under public/. */
export function productPhotoPath(slug: string): string {
  return `/products/${slug}.webp`;
}
