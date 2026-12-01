import QRCode from "qrcode";

// A quiet zone of 2 modules and 8 pixels per module: small on the page, easy for a counter scanner.
const OPTIONS = { margin: 2, scale: 8, errorCorrectionLevel: "M" } as const;

/** The QR code of a text as a PNG; for a Pickup Code the encoded text is exactly the code ("R-4821"). */
export function qrPng(code: string): Promise<Buffer> {
  return QRCode.toBuffer(code, { ...OPTIONS, type: "png" });
}

/** The same PNG as a data URL, for an `<img src>`: of a Pickup Code, or of the SPAYD string of a QR Platba. */
export function qrDataUrl(code: string): Promise<string> {
  return QRCode.toDataURL(code, { ...OPTIONS, type: "image/png" });
}
