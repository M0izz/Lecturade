"use client";

import { useSyncExternalStore } from "react";

export type SfxKind = "select" | "match" | "error" | "win";

const MUTE_KEY = "lecturade:sfx-muted";
const MUTE_CHANGE_EVENT = "lecturade:sfx-mute-change";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    window.dispatchEvent(new Event(MUTE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

function subscribeSfxMuted(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(MUTE_CHANGE_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(MUTE_CHANGE_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

/** Reactive hook backed by localStorage with SSR-safe hydration. */
export function useSfxMuted(): boolean {
  return useSyncExternalStore(subscribeSfxMuted, isSfxMuted, () => false);
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak = 0.08,
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(kind: SfxKind): void {
  if (isSfxMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (kind === "select") {
      playTone(ctx, 520, 0, 0.06, "sine", 0.04);
    } else if (kind === "match") {
      playTone(ctx, 587.33, 0, 0.09, "triangle", 0.07);
      playTone(ctx, 880, 0.06, 0.14, "triangle", 0.08);
    } else if (kind === "error") {
      playTone(ctx, 210, 0, 0.11, "sawtooth", 0.05);
      playTone(ctx, 165, 0.08, 0.14, "sawtooth", 0.05);
    } else if (kind === "win") {
      playTone(ctx, 523.25, 0, 0.11, "triangle", 0.08);
      playTone(ctx, 659.25, 0.09, 0.11, "triangle", 0.08);
      playTone(ctx, 783.99, 0.18, 0.14, "triangle", 0.08);
      playTone(ctx, 1046.5, 0.28, 0.26, "triangle", 0.09);
    }
  } catch {
    // Audio playback is best-effort only
  }
}
