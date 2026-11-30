import { DEMO_CATALOG } from "@/db/demo-data";
import { productPhotoPath } from "@/db/photos";

/** The photos that ship with the app (public/products/), one per demo Product: all the owner can choose from. */
export const PHOTO_CHOICES: { path: string; label: string }[] = DEMO_CATALOG.flatMap((category) =>
  category.products.map((product) => ({ path: productPhotoPath(product.slug), label: product.name })),
);
