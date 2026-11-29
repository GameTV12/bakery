import { describe, expect, it } from "vitest";
import { decodeQr } from "../../tests/support/qr";
import { qrDataUrl, qrPng } from "./qr";

describe("QR code", () => {
  it("encodes exactly the Pickup Code, in a PNG data URL", async () => {
    const url = await qrDataUrl("R-4821");
    expect(url).toMatch(/^data:image\/png;base64,/);
    expect(await decodeQr(url)).toBe("R-4821");
  });

  it("gives the same code as a PNG buffer, for Telegram", async () => {
    const png = await qrPng("R-1007");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(await decodeQr(png)).toBe("R-1007");
  });
});
