"use client";

export type FeedbackKind = "vote" | "skip" | "join";

let audioCtx: AudioContext | null = null;

function playTone(freqStart: number, freqEnd: number, durationMs: number, gainLevel = 0.05) {
  if (typeof window === "undefined") return;
  try {
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) return;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationMs / 1000);
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  } catch {
    // Ignore Web Audio blocks prior to gesture
  }
}

export function triggerFeedback(kind: FeedbackKind): void {
  if (typeof window === "undefined") return;
  try {
    if ("vibrate" in navigator) {
      if (kind === "vote") navigator.vibrate(14);
      else if (kind === "skip") navigator.vibrate([12, 24, 12]);
      else if (kind === "join") navigator.vibrate(25);
    }
  } catch {
    // ignore
  }

  if (kind === "vote") playTone(520, 760, 85, 0.04);
  else if (kind === "skip") playTone(380, 210, 110, 0.045);
  else if (kind === "join") playTone(440, 880, 130, 0.05);
}
