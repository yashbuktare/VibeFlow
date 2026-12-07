"use client";

export type AmbientScene = "off" | "rain" | "vinyl" | "cafe" | "ocean";
export type SoundLabPreset = "studio" | "slowed-reverb" | "nightcore" | "bass-boost" | "8d-spatial";

export interface SoundLabState {
  preset: SoundLabPreset;
  playbackRate: number;
  preservesPitch: boolean;
  bassBoostDb: number;
  reverbWet: number;
  spatial8D: boolean;
  ambientScene: AmbientScene;
  ambientVolume: number;
}

export const DEFAULT_SOUND_LAB_STATE: SoundLabState = {
  preset: "studio",
  playbackRate: 1,
  preservesPitch: true,
  bassBoostDb: 0,
  reverbWet: 0,
  spatial8D: false,
  ambientScene: "off",
  ambientVolume: 0.25,
};

export const SOUND_LAB_PRESETS: Array<{
  id: SoundLabPreset;
  label: string;
  desc: string;
  patch: Partial<SoundLabState>;
}> = [
  {
    id: "studio",
    label: "Studio Clean",
    desc: "Original 1.0x pitch & flat response",
    patch: { playbackRate: 1, preservesPitch: true, bassBoostDb: 0, reverbWet: 0, spatial8D: false },
  },
  {
    id: "slowed-reverb",
    label: "Slowed + Reverb",
    desc: "0.86x dreamy speed & hall shimmer",
    patch: { playbackRate: 0.86, preservesPitch: false, bassBoostDb: 3, reverbWet: 0.45, spatial8D: false },
  },
  {
    id: "nightcore",
    label: "Nightcore 1.18x",
    desc: "Energetic sped-up pitch shift",
    patch: { playbackRate: 1.18, preservesPitch: false, bassBoostDb: 2, reverbWet: 0.1, spatial8D: false },
  },
  {
    id: "bass-boost",
    label: "Deep Bass Club",
    desc: "Heavy +9 dB low-end sub punch",
    patch: { playbackRate: 1, preservesPitch: true, bassBoostDb: 9, reverbWet: 0.1, spatial8D: false },
  },
  {
    id: "8d-spatial",
    label: "8D Spatial Orbit",
    desc: "Auto-panning stereo orbit + reverb",
    patch: { playbackRate: 1, preservesPitch: true, bassBoostDb: 2, reverbWet: 0.3, spatial8D: true },
  },
];

class AmbientNoiseEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private lfoInterval: ReturnType<typeof setInterval> | null = null;
  private activeScene: AmbientScene = "off";

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  stop() {
    if (this.lfoInterval) {
      clearInterval(this.lfoInterval);
      this.lfoInterval = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ("stop" in node && typeof (node as AudioScheduledSourceNode).stop === "function") {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
    this.masterGain = null;
    this.activeScene = "off";
  }

  setScene(scene: AmbientScene, volume: number) {
    if (scene === "off") {
      this.stop();
      return;
    }

    if (scene === this.activeScene && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(0.7, volume)), this.ctx.currentTime, 0.08);
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish smooth noise base
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      let sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;

      if (scene === "vinyl" && Math.random() < 0.0005) {
        sample += (Math.random() - 0.5) * 0.45;
      }
      data[i] = Math.max(-0.9, Math.min(0.9, sample));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (scene === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1150;
      filter.Q.value = 0.55;
    } else if (scene === "vinyl") {
      filter.type = "lowpass";
      filter.frequency.value = 1800;
    } else if (scene === "cafe") {
      filter.type = "lowpass";
      filter.frequency.value = 620;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 480;
    }

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(0.7, volume));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.masterGain = gain;
    this.activeScene = scene;
    this.activeNodes = [src, filter, gain];

    if (scene === "ocean") {
      let phase = 0;
      this.lfoInterval = setInterval(() => {
        if (!this.ctx || !this.masterGain) return;
        phase += 0.12;
        const swell = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(phase));
        this.masterGain.gain.setTargetAtTime(Math.max(0.03, volume * swell), this.ctx.currentTime, 0.25);
      }, 200);
    }
  }
}

export const ambientEngine = new AmbientNoiseEngine();
