import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { uploadedPhotoId } from "@/db/photos";
import { productPhotos } from "@/db/schema";

/**
 * An uploaded Product photo, `/photos/<id>.webp`, from Postgres. Public, like the menu that shows it. A new upload is
 * a new row, so a URL never changes its picture and browsers may keep it for good.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = uploadedPhotoId(`/photos/${file}`);
  if (id === null) return new Response("Not found", { status: 404 });

  const [photo] = await getDb().select({ data: productPhotos.data }).from(productPhotos).where(eq(productPhotos.id, id));
  if (!photo) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
