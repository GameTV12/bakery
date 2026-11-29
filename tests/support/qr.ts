import jsQR from "jsqr";
import sharp from "sharp";

/**
 * The text a QR code encodes, read from a PNG (a Buffer or a `data:image/png;base64,...` URL), or
 * null when no code is found. Tests compare this string, never pixels.
 */
export async function decodeQr(png: Buffer | string): Promise<string | null> {
  const bytes = typeof png === "string" ? Buffer.from(png.replace(/^data:image\/png;base64,/, ""), "base64") : png;
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null;
}
