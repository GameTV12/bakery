import Image from "next/image";
import { useTranslations } from "next-intl";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH } from "@/db/photos";

/**
 * A Product's photo, 4:3, with the "illustrative photo" label in a corner. The label is part of
 * the page, not of the image file, so it is translated and read by screen readers. Used on the
 * menu and on the assistant's cards.
 */
export function ProductPhoto({ src, alt }: { src: string; alt: string }) {
  const t = useTranslations("ProductPhoto");
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-amber-50">
      {/* The files are already 800x600 and ship with the app: skip the image optimisation. next/image is lazy by default. */}
      <Image
        src={src}
        alt={alt}
        width={PRODUCT_PHOTO_WIDTH}
        height={PRODUCT_PHOTO_HEIGHT}
        unoptimized
        loading="lazy"
        className="h-full w-full object-cover"
      />
      {/* A literal white (text-[#fff]): `white` follows the Telegram theme. */}
      <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-xs text-[#fff]">
        {t("label")}
      </span>
    </div>
  );
}
