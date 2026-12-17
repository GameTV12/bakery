"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { VoiceAnswer } from "@/app/api/voice/route";
import { CLIP_MAX_SECONDS } from "@/voice/limits";

/** Why there is no text: the keys of the `Assistant` messages that say it. */
export type VoiceNotice = "voiceDenied" | "voiceUnavailable" | "voiceTooLong" | "voiceRateLimited" | "voiceEmpty" | "voiceFailed";

/** The recorder stops by itself two seconds before the server's limit: a timeout, so that a late interval cannot delay it. */
const STOP_AT_S = CLIP_MAX_SECONDS - 2;
/** Opus in WebM (Chrome, Firefox) or MP4 (Safari); anything else is the browser's default. */
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4"];
const BITS_PER_SECOND = 32_000;

type Phase = "idle" | "starting" | "recording" | "sending";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * The microphone button of the chat. A click records (MediaRecorder, at most 28 seconds, then it stops by itself), a second
 * click stops, the clip goes to /api/voice and the text comes back through `onText`: the chat puts it into the input,
 * it is never sent. A failure is told through `onNotice`. The microphone is released when the recording ends and when
 * the page is left; a click while a recording is starting or being sent does nothing; an answer that comes after the
 * button is gone is ignored.
 */
export function VoiceButton({
  disabled,
  onText,
  onNotice,
}: {
  /** True while the chat waits for an answer: a new recording cannot begin. */
  disabled: boolean;
  onText: (text: string) => void;
  onNotice: (notice: VoiceNotice | null) => void;
}) {
  const t = useTranslations("Assistant");
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  // Refs as well as state: a second click must see at once that a recording is starting or running.
  const phaseNow = useRef<Phase>("idle");
  const mounted = useRef(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const hardStop = useRef<number | null>(null);
  const request = useRef<AbortController | null>(null);
  // The callbacks of the parent change with every render: the recorder calls the latest.
  const callbacks = useRef({ onText, onNotice });
  useEffect(() => {
    callbacks.current = { onText, onNotice };
  });

  function setPhase(next: Phase) {
    phaseNow.current = next;
    if (mounted.current) setPhaseState(next);
  }

  function clearTimers() {
    if (timer.current !== null) window.clearInterval(timer.current);
    if (hardStop.current !== null) window.clearTimeout(hardStop.current);
    timer.current = null;
    hardStop.current = null;
  }

  function release() {
    clearTimers();
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
  }

  // An Effect Event: the cleanup below runs the latest teardown, while the effect itself still runs only on mount and unmount.
  const leave = useEffectEvent(() => {
    request.current?.abort();
    const active = recorder.current;
    recorder.current = null;
    if (active && active.state !== "inactive") {
      active.ondataavailable = null;
      active.onstop = null;
      active.stop();
    }
    release();
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      leave();
    };
  }, []);

  async function send(clip: Blob) {
    const controller = new AbortController();
    request.current = controller;
    let notice: VoiceNotice | null = null;
    let text = "";
    try {
      const response = await fetch("/api/voice", { method: "POST", body: clip, signal: controller.signal });
      const answer: VoiceAnswer | null = await response.json().catch(() => null);
      if (response.status === 413) notice = "voiceTooLong";
      else if (response.status === 429) notice = "voiceRateLimited";
      else if (!response.ok || !answer || !("text" in answer)) notice = "voiceFailed";
      else if (answer.text === "") notice = "voiceEmpty";
      else text = answer.text;
    } catch {
      notice = "voiceFailed";
    }
    if (!mounted.current) return;
    setPhase("idle");
    if (notice) callbacks.current.onNotice(notice);
    else callbacks.current.onText(text);
  }

  async function start() {
    if (phaseNow.current !== "idle") return;
    setPhase("starting");
    callbacks.current.onNotice(null);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setPhase("idle");
      callbacks.current.onNotice("voiceUnavailable");
      return;
    }
    let opened: MediaStream;
    try {
      opened = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      setPhase("idle");
      const name = error instanceof DOMException ? error.name : "";
      callbacks.current.onNotice(name === "NotAllowedError" || name === "SecurityError" ? "voiceDenied" : "voiceUnavailable");
      return;
    }
    // The page was left while the browser asked: the microphone goes at once.
    if (!mounted.current) {
      for (const track of opened.getTracks()) track.stop();
      return;
    }

    let active: MediaRecorder;
    try {
      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      active = new MediaRecorder(opened, { audioBitsPerSecond: BITS_PER_SECOND, ...(mimeType ? { mimeType } : {}) });
    } catch {
      for (const track of opened.getTracks()) track.stop();
      setPhase("idle");
      callbacks.current.onNotice("voiceUnavailable");
      return;
    }
    const chunks: Blob[] = [];
    active.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    active.onerror = () => {
      active.onstop = null;
      release();
      recorder.current = null;
      setPhase("idle");
      callbacks.current.onNotice("voiceFailed");
    };
    // Also when the recorder stopped on its own (the browser, the device), not only on a click.
    active.onstop = () => {
      release();
      recorder.current = null;
      const clip = new Blob(chunks, { type: active.mimeType });
      if (clip.size === 0) {
        setPhase("idle");
        callbacks.current.onNotice("voiceFailed");
        return;
      }
      setPhase("sending");
      void send(clip);
    };

    stream.current = opened;
    recorder.current = active;
    const startedAt = performance.now();
    setSeconds(0);
    try {
      active.start();
    } catch {
      active.onstop = null;
      release();
      recorder.current = null;
      setPhase("idle");
      callbacks.current.onNotice("voiceUnavailable");
      return;
    }
    setPhase("recording");
    timer.current = window.setInterval(() => setSeconds(Math.floor((performance.now() - startedAt) / 1000)), 250);
    hardStop.current = window.setTimeout(stop, STOP_AT_S * 1000);
  }

  function stop() {
    const active = recorder.current;
    if (phaseNow.current !== "recording" || !active || active.state === "inactive") return;
    clearTimers();
    setPhase("sending");
    active.stop(); // the stop event sends the clip
  }

  const recording = phase === "recording";
  const label = recording ? t("voiceStop", { time: clock(seconds) }) : phase === "sending" ? t("voiceBusy") : t("voice");

  return (
    <button
      type="button"
      onClick={recording ? stop : start}
      disabled={phase === "sending" || phase === "starting" || (phase === "idle" && disabled)}
      className={`flex h-[46px] items-center justify-center gap-2 rounded-xl border px-4 font-medium transition-colors duration-150 disabled:opacity-60 ${
        recording ? "border-red-700 bg-red-50 text-red-900" : "border-accent text-accent hover:bg-soft"
      }`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {recording ? (
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
        ) : (
          <>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </>
        )}
      </svg>
      {label}
    </button>
  );
}
