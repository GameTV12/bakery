"use client";

import Image from "next/image";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { cropBox, PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH } from "@/db/photos";
import { FIELD } from "./staff-look";

const QUALITY = 0.85;

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

/** Decodes a picture with the browser's own decoder, which turns it the way its EXIF orientation says. */
async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height };
  } catch {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const image = new window.Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight });
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      image.src = url;
    });
  }
}

/**
 * The picture, centre-cropped to 4:3 and drawn at 800x600, as a WebP of quality 0.85. A browser whose canvas cannot make
 * WebP (Safari gives a PNG) gets a JPEG of the same quality. Null when the file is not a picture the browser can read.
 */
async function cropToPhoto(file: File): Promise<File | null> {
  const picture = await decode(file);
  if (!picture || picture.width === 0 || picture.height === 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = PRODUCT_PHOTO_WIDTH;
  canvas.height = PRODUCT_PHOTO_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const box = cropBox({ width: picture.width, height: picture.height });
  context.imageSmoothingQuality = "high";
  context.drawImage(picture.source, box.left, box.top, box.width, box.height, 0, 0, PRODUCT_PHOTO_WIDTH, PRODUCT_PHOTO_HEIGHT);

  const webp = await toBlob(canvas, "image/webp");
  if (webp?.type === "image/webp") return new File([webp], "photo.webp", { type: "image/webp" });
  const jpeg = await toBlob(canvas, "image/jpeg");
  return jpeg ? new File([jpeg], "photo.jpg", { type: "image/jpeg" }) : null;
}

/**
 * The photo field of the Product form: no photo, a stock photo, the Product's current upload (in the editor), or a file
 * of the owner's own. A chosen file is cropped to 4:3 in the browser and put back into the same input, so the form sends
 * the small 800x600 picture and not the camera's 12 megapixels. Without JavaScript the raw file is sent and the server's
 * limit decides.
 */
export function PhotoField({
  stock,
  value,
  currentUpload,
  labels,
}: {
  stock: { path: string; label: string }[];
  /** The stored photo: "" for none. */
  value: string;
  /** The path of the Product's own upload, when it has one. */
  currentUpload: string | null;
  labels: { photo: string; none: string; currentUpload: string; upload: string; hint: string; preview: string; unreadable: string };
}) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [preview, setPreview] = useState<{ url: string } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const url = preview?.url;

  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);

  async function chosen(event: ChangeEvent<HTMLInputElement>) {
    const target = event.currentTarget;
    const file = target.files?.[0];
    const turn = ++latest.current;
    setPreview(null);
    setUnreadable(false);
    if (!file) return;
    const photo = await cropToPhoto(file);
    if (turn !== latest.current) return; // another file was chosen meanwhile
    if (!photo) {
      target.value = "";
      setUnreadable(true);
      return;
    }
    const files = new DataTransfer();
    files.items.add(photo);
    target.files = files.files;
    setPreview({ url: URL.createObjectURL(photo) });
  }

  /** Picking a photo from the list takes the file back: only one photo is sent. */
  function picked() {
    latest.current++;
    if (input.current) input.current.value = "";
    setPreview(null);
    setUnreadable(false);
  }

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="font-semibold">{labels.photo}</span>
        <select name="photo" defaultValue={value} onChange={picked} className={FIELD}>
          <option value="">{labels.none}</option>
          {currentUpload && <option value={currentUpload}>{labels.currentUpload}</option>}
          {stock.map((choice) => (
            <option key={choice.path} value={choice.path}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-semibold">{labels.upload}</span>
        <input
          ref={input}
          type="file"
          name="photoFile"
          accept="image/jpeg,image/png,image/webp"
          onChange={chosen}
          className={`${FIELD} file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-1.5`}
        />
        <span className="mt-1 block text-muted">{labels.hint}</span>
      </label>
      <p aria-live="polite" className={unreadable ? "font-semibold text-red-800" : "sr-only"}>
        {unreadable ? labels.unreadable : ""}
      </p>
      {preview && (
        <div className="max-w-xs overflow-hidden rounded-lg">
          <Image
            src={preview.url}
            alt={labels.preview}
            width={PRODUCT_PHOTO_WIDTH}
            height={PRODUCT_PHOTO_HEIGHT}
            unoptimized
            data-testid="photo-preview"
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
      )}
    </div>
  );
}
