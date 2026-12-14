"use client";

import jsQR from "jsqr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { parsePickupCode } from "@/reservations/code-text";
import { counterPath } from "@/staff/paths";

type Labels = {
  scan: string;
  close: string;
  scanning: string;
  notCode: string;
  unavailable: string;
  denied: string;
  failed: string;
};

/** Frames are scaled down to this width before decoding: a QR code is easy to read at this size. */
const FRAME_WIDTH = 640;
/** A few frames a second is enough for someone holding up a phone. */
const FRAME_INTERVAL_MS = 250;

/**
 * The QR scanner of the pickup counter. A button opens the rear camera, frames are decoded with jsQR,
 * and a Pickup Code opens the counter search for it (one match goes straight to its pickup view).
 * Any other QR code is ignored with a message. Without a camera, without permission or without a
 * secure context it says so instead of failing: the search field next to it still works. The camera
 * is stopped when a code is found, when the scanner is closed and when the page is left.
 */
export function CodeScanner({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [message, setMessage] = useState<keyof Labels | null>(null);
  const [opening, setOpening] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(true);
  // Refs, not state: a second tap must see at once that a camera is being opened or is open.
  const openingNow = useRef(false);
  const current = useRef<MediaStream | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // While a stream is open: show it, read frames, and stop every track when it ends.
  useEffect(() => {
    const element = video.current;
    if (!stream || !element) return;
    element.srcObject = stream;
    void element.play().catch(() => {});

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    // Once a code is found no more frames are read, so `router.push` runs exactly once.
    let done = false;
    const timer = window.setInterval(() => {
      if (done || !context || element.readyState < element.HAVE_CURRENT_DATA || element.videoWidth === 0) return;
      canvas.width = Math.min(FRAME_WIDTH, element.videoWidth);
      canvas.height = Math.round((element.videoHeight * canvas.width) / element.videoWidth);
      context.drawImage(element, 0, 0, canvas.width, canvas.height);
      const frame = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
      if (!found) return;
      const code = parsePickupCode(found.data);
      if (code === null) {
        setMessage("notCode");
        return;
      }
      done = true;
      window.clearInterval(timer);
      setMessage(null);
      setStream(null); // the cleanup below stops the camera
      router.push(counterPath(code));
    }, FRAME_INTERVAL_MS);

    return () => {
      done = true;
      window.clearInterval(timer);
      for (const track of stream.getTracks()) track.stop();
      if (current.current === stream) current.current = null;
      element.srcObject = null;
    };
  }, [stream, router]);

  async function open() {
    // A double tap must not open two cameras: the second one would never be stopped.
    if (openingNow.current || current.current) return;
    openingNow.current = true;
    setOpening(true);
    setMessage(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage("unavailable");
        return;
      }
      const opened = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      // After unmount, or with a camera already open, the new stream is stopped at once.
      if (!mounted.current || current.current) {
        for (const track of opened.getTracks()) track.stop();
        return;
      }
      current.current = opened;
      setStream(opened);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") setMessage("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setMessage("unavailable");
      else setMessage("failed");
    } finally {
      openingNow.current = false;
      if (mounted.current) setOpening(false);
    }
  }

  return (
    <div className="mb-6">
      {stream ? (
        <div className="space-y-2">
          <video
            ref={video}
            playsInline
            muted
            data-testid="scanner-video"
            className="aspect-video w-full rounded-lg bg-black object-cover"
          />
          <p>{labels.scanning}</p>
          <button
            type="button"
            onClick={() => setStream(null)}
            className="rounded-xl border border-line px-4 py-3 font-semibold transition-colors duration-150 hover:bg-soft"
          >
            {labels.close}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={open}
          disabled={opening}
          className="w-full disabled:opacity-60 rounded-xl bg-accent px-5 py-4 text-lg font-semibold text-white transition-colors duration-150 hover:bg-accent-hover"
        >
          {labels.scan}
        </button>
      )}
      {message && (
        <p role="status" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-red-800">
          {labels[message]}
        </p>
      )}
    </div>
  );
}
