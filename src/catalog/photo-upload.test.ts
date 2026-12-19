import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { PHOTO_UPLOAD_MAX_BYTES, processPhoto } from "./photo-upload";

/** A smooth picture (a few KB), or with `noisy` one that does not compress. */
function picture(width: number, height: number, noisy = false) {
  const pixels = Buffer.alloc(width * height * 3);
  for (let i = 0; i < pixels.length; i++) {
    const pixel = Math.floor(i / 3);
    pixels[i] = noisy ? (i * 7919) % 251 : ((pixel % width) / width) * 200 + ((i % 3) * 20);
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } });
}

describe("processPhoto", () => {
  it("makes an 800x600 WebP without EXIF of a 3000x2000 JPEG with a location", async () => {
    const jpeg = await picture(3000, 2000)
      .jpeg({ quality: 40 })
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "50/1 5/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "14/1 25/1 0/1" } })
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined(); // the fixture has the location

    const photo = await processPhoto(jpeg);

    expect(photo).not.toBeNull();
    const meta = await sharp(photo!.data).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 800, height: 600 });
    expect(meta.exif).toBeUndefined();
    expect(photo).toMatchObject({ width: 800, height: 600 });
  });

  it("turns a picture the way its EXIF orientation says", async () => {
    // 400x200 on disk, orientation 6 (rotate 90 degrees): it is a portrait picture, red on top once turned.
    const left = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer();
    const right = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#0000ff" } }).png().toBuffer();
    const sideways = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#000" } })
      .composite([{ input: left, left: 0, top: 0 }, { input: right, left: 200, top: 0 }])
      .jpeg({ quality: 100 })
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const photo = await processPhoto(sideways);

    const { data, info } = await sharp(photo!.data).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([800, 600]);
    const pixel = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    expect(pixel(400, 20)[0]).toBeGreaterThan(200); // red at the top
    expect(pixel(400, 580)[2]).toBeGreaterThan(200); // blue at the bottom
  });

  it("takes a PNG and a WebP, and makes a small or a portrait picture 800x600 too", async () => {
    const png = await picture(900, 1200).png().toBuffer();
    const webp = await picture(320, 240).webp().toBuffer();
    for (const bytes of [png, webp]) {
      const photo = await processPhoto(bytes);
      expect(await sharp(photo!.data).metadata()).toMatchObject({ format: "webp", width: 800, height: 600 });
    }
  });

  it("refuses more than 1 MB, and takes exactly 1 MB", async () => {
    const jpeg = await picture(1600, 1200, true).jpeg({ quality: 100 }).toBuffer();
    expect(jpeg.length).toBeGreaterThan(PHOTO_UPLOAD_MAX_BYTES); // the fixture is a real, valid picture that is too big
    expect(await processPhoto(jpeg)).toBeNull();

    const exact = Buffer.concat([await picture(64, 48).png().toBuffer()]);
    expect(await processPhoto(Buffer.concat([exact, Buffer.alloc(PHOTO_UPLOAD_MAX_BYTES - exact.length)]))).not.toBeNull(); // trailing bytes after the PNG's end
    expect(await processPhoto(Buffer.concat([exact, Buffer.alloc(PHOTO_UPLOAD_MAX_BYTES - exact.length + 1)]))).toBeNull();
  });

  it("refuses what is not a picture, an empty file, and a picture of a kind it does not take", async () => {
    expect(await processPhoto(Buffer.from("<script>alert(1)</script>"))).toBeNull();
    expect(await processPhoto(Buffer.alloc(0))).toBeNull();
    expect(await processPhoto(Buffer.from("%PDF-1.4\n%âãÏÓ\n"))).toBeNull();
    expect(await processPhoto(await picture(100, 100).gif().toBuffer())).toBeNull();
    expect(await processPhoto(await picture(100, 100).tiff().toBuffer())).toBeNull();
    expect(await processPhoto(Buffer.from(await picture(100, 100).jpeg().toBuffer()).subarray(0, 300))).toBeNull(); // cut off
  });
});
