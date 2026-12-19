import sharp from "sharp";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH } from "@/db/photos";

/** The most a Server Action takes by default is 1 MB for the whole request, so a file may not be bigger either. */
export const PHOTO_UPLOAD_MAX_BYTES = 1024 * 1024;

/** The kinds of picture the owner may upload, as sharp names them after decoding. The client's file type is never asked. */
const FORMATS = new Set(["jpeg", "png", "webp"]);

/** A picture too big to decode safely (a small PNG can hold a huge picture). 64 megapixels is more than any phone. */
const MAX_PIXELS = 64_000_000;

export type ProcessedPhoto = { data: Buffer; width: number; height: number };

/**
 * The server's photo step: the bytes of a JPEG, PNG or WebP of at most 1 MB become an 800x600 WebP, turned the way its
 * EXIF orientation says, cropped to the middle and without metadata (so the location of a phone photo goes). Null when
 * the bytes are too many, or are not a picture of one of those kinds.
 */
export async function processPhoto(bytes: Uint8Array): Promise<ProcessedPhoto | null> {
  if (bytes.length === 0 || bytes.length > PHOTO_UPLOAD_MAX_BYTES) return null;
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS });
    const { format } = await image.metadata();
    if (!format || !FORMATS.has(format)) return null;
    const data = await image
      .rotate()
      .resize(PRODUCT_PHOTO_WIDTH, PRODUCT_PHOTO_HEIGHT, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
    return { data, width: PRODUCT_PHOTO_WIDTH, height: PRODUCT_PHOTO_HEIGHT };
  } catch {
    return null;
  }
}
