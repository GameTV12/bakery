import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { productPhotos } from "@/db/schema";
import { GET } from "./route";

const db = getDb();

const get = (file: string) => GET(new Request(`http://localhost/photos/${file}`), { params: Promise.resolve({ file }) });

describe("GET /photos/[file]", () => {
  it("serves an upload with its bytes, as an immutable WebP", async () => {
    const data = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c08040" } }).webp().toBuffer();
    const [row] = await db.insert(productPhotos).values({ data, width: 800, height: 600 }).returning();

    const response = await get(`${row.id}.webp`);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(Buffer.from(await response.arrayBuffer()).equals(data)).toBe(true);
  });

  it("answers 404 for an id that is not there and for a name that is not an upload's", async () => {
    for (const file of ["999.webp", "abc.webp", "1.jpg", "1", "0.webp", "01.webp", "-1.webp", "1.webp.webp", "99999999999.webp", ".webp"]) {
      expect((await get(file)).status, file).toBe(404);
    }
  });
});
