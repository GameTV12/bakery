import { describe, expect, it } from "vitest";
import { decodeQr } from "../../tests/support/qr";
import { qrDataUrl } from "./qr";

describe("QR code", () => {
  it("encodes exactly the Pickup Code, in a PNG data URL", async () => {
    const url = await qrDataUrl("R-4821");
    expect(url).toMatch(/^data:image\/png;base64,/);
    expect(await decodeQr(url)).toBe("R-4821");
  });
});
