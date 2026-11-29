import QRCode from "qrcode";

// A quiet zone of 2 modules and 8 pixels per module: small on the page, easy for a counter scanner.
const OPTIONS = { margin: 2, scale: 8, errorCorrectionLevel: "M" } as const;

/** The QR code of a Pickup Code as a PNG. The encoded text is exactly the code ("R-4821"). */
export function qrPng(code: string): Promise<Buffer> {
  return QRCode.toBuffer(code, { ...OPTIONS, type: "png" });
}

/** The same PNG as a data URL, for an `<img src>`. */
export function qrDataUrl(code: string): Promise<string> {
  return QRCode.toDataURL(code, { ...OPTIONS, type: "image/png" });
}
