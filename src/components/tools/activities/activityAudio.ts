// Classroom Activity Audio Engine & Sound Registry

let isGlobalMuted =
  typeof window !== "undefined" &&
  localStorage.getItem("th_global_activity_muted") === "1";

const activeLoops = new Set<SoundLoop>();
const activeSfxSet = new Set<HTMLAudioElement>();
const activeCustomAudios = new Set<HTMLAudioElement>();

export function registerPlayingAudio(audio: HTMLAudioElement): () => void {
  activeCustomAudios.add(audio);
  if (isGlobalMuted) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {}
  }
  return () => {
    activeCustomAudios.delete(audio);
  };
}

export function stopAllAudio(): void {
  for (const loop of activeLoops) {
    loop.stop(0);
  }
  for (const sfx of activeSfxSet) {
    try {
      sfx.pause();
      sfx.currentTime = 0;
    } catch {}
  }
  activeSfxSet.clear();
  for (const el of activeCustomAudios) {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {}
  }
}

export function setGlobalMuted(muted: boolean): void {
  isGlobalMuted = muted;
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem("th_global_activity_muted", muted ? "1" : "0");
    }
  } catch {}
  for (const loop of activeLoops) {
    loop.setMuted(muted);
  }
  if (muted) {
    stopAllAudio();
  }
}

export function isAudioMuted(): boolean {
  return isGlobalMuted;
}

export const SOUND_PATHS = {
  tick: "/sounds/activity/tick.mp3",
  tickFinal: "/sounds/common/tick-final.mp3",
  beep: "/sounds/common/beep.mp3",
  pop: "/sounds/common/pop.mp3",
  celebration: "/sounds/common/celebration.mp3",
  fanfare: "/sounds/common/fanfare.mp3",
  saveChime: "/sounds/common/save-chime.mp3",
  reveal: "/sounds/activity/reveal.mp3",
  whoosh: "/sounds/common/whoosh.mp3",
  drumroll: "/sounds/common/drumroll.mp3",
  cheer: "/sounds/activity/cheer.mp3",
  bombTick: "/sounds/activity/tick.mp3",
  bombExplosion: "/sounds/activity/explosion.mp3",
  bombMusic: "/sounds/activity/bomb-music.mp3",
  spinMusic: "/sounds/activity/spin-music.mp3",
  charge: "/sounds/common/charge.mp3",
  hover: "/sounds/common/hover.mp3",
  giftMusic: "/sounds/activity/spin-music.mp3",
};

const audioCache = new Map<string, HTMLAudioElement>();

function getOrCreateAudio(src: string): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  let audio = audioCache.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = "auto";
    audioCache.set(src, audio);
  }
  return audio;
}

export function preloadAudio(...srcs: string[]): void {
  srcs.forEach((src) => {
    try {
      const a = getOrCreateAudio(src);
      a?.load();
    } catch {}
  });
}

// Fallback Web Audio Synthesizer in case audio files fail to load
let sharedAudioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playSynthesizedSound(type: string, volume: number = 0.5) {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.value = volume;

    if (type === "tick") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.05);
      gain.gain.setValueAtTime(volume * 0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === "beep" || type === "tickFinal") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1200, now);
      gain.gain.setValueAtTime(volume * 0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === "reveal" || type === "celebration" || type === "cheer") {
      // Little chord
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(freq, now + i * 0.08);
        g.gain.setValueAtTime(volume * 0.25, now + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.5);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now + i * 0.08);
        o.stop(now + i * 0.08 + 0.52);
      });
    } else if (type === "drumroll") {
      // Noise burst for drumroll
      const bufferSize = ctx.sampleRate * 0.1;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(400, now);
      noise.connect(filter);
      filter.connect(gain);
      gain.gain.setValueAtTime(volume * 0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      noise.start(now);
    } else if (type === "explosion") {
      // Deep rumble noise
      const bufferSize = ctx.sampleRate * 0.6;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(250, now);
      filter.frequency.exponentialRampToValueAtTime(40, now + 0.6);
      noise.connect(filter);
      filter.connect(gain);
      gain.gain.setValueAtTime(volume * 0.8, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
      noise.start(now);
    } else if (type === "charge") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 1.2);
      gain.gain.setValueAtTime(volume * 0.1, now);
      gain.gain.linearRampToValueAtTime(volume * 0.6, now + 1.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 1.25);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 1.3);
    } else if (type === "hover") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(950, now);
      gain.gain.setValueAtTime(volume * 0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch {}
}

export function playSfx(src: string, volume: number = 0.8): HTMLAudioElement | null {
  if (typeof window === "undefined" || isGlobalMuted) return null;
  try {
    const cached = getOrCreateAudio(src);
    if (cached) {
      const clone = cached.cloneNode(true) as HTMLAudioElement;
      clone.volume = Math.max(0, Math.min(1, volume));
      activeSfxSet.add(clone);
      clone.onended = () => activeSfxSet.delete(clone);
      clone.onerror = () => activeSfxSet.delete(clone);
      clone.play().catch(() => {
        activeSfxSet.delete(clone);
        // Fallback to synthesizer
        if (isGlobalMuted) return;
        const fallbackKey = Object.entries(SOUND_PATHS).find(([, v]) => v === src)?.[0] || "tick";
        playSynthesizedSound(fallbackKey, volume);
      });
      return clone;
    }
  } catch {
    if (!isGlobalMuted) {
      const fallbackKey = Object.entries(SOUND_PATHS).find(([, v]) => v === src)?.[0] || "tick";
      playSynthesizedSound(fallbackKey, volume);
    }
  }
  return null;
}

export function stopAudio(audio: HTMLAudioElement | null): void {
  if (audio) {
    try {
      activeSfxSet.delete(audio);
      audio.pause();
      audio.currentTime = 0;
    } catch {}
  }
}

export class SoundLoop {
  private audio: HTMLAudioElement | null = null;
  private maxVolume: number;
  private fadeTimer: number | null = null;
  private wantPlaying = false;
  private target = 0;

  constructor(src: string, maxVolume = 0.6) {
    this.maxVolume = maxVolume;
    activeLoops.add(this);
    if (typeof window !== "undefined" && typeof Audio !== "undefined") {
      this.audio = new Audio(src);
      this.audio.loop = true;
      this.audio.preload = "auto";
      this.audio.volume = 0;
      (this.audio as unknown as { preservesPitch?: boolean }).preservesPitch = true;
    }
  }

  play(fadeMs = 300): void {
    if (!this.audio || isGlobalMuted) return;
    this.wantPlaying = true;
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    }
    this.fadeTo(this.maxVolume, fadeMs);
  }

  pause(fadeMs = 250): void {
    this.wantPlaying = false;
    this.fadeTo(0, fadeMs);
  }

  stop(fadeMs = 250): void {
    this.pause(fadeMs);
    if (!this.audio) return;
    window.setTimeout(() => {
      if (!this.wantPlaying && this.audio) {
        this.audio.currentTime = 0;
        this.audio.playbackRate = 1;
      }
    }, fadeMs + 20);
  }

  setMuted(muted: boolean): void {
    if (!this.audio) return;
    if (muted) {
      this.audio.pause();
      this.audio.volume = 0;
    } else if (this.wantPlaying) {
      this.audio.play().catch(() => {});
      this.fadeTo(this.maxVolume, 150);
    }
  }

  setVolume(vol: number): void {
    this.maxVolume = Math.max(0, Math.min(1, vol));
    if (this.wantPlaying) {
      this.fadeTo(this.maxVolume, 80);
    }
  }

  setRate(rate: number): void {
    if (this.audio && Math.abs(this.audio.playbackRate - rate) > 0.01) {
      this.audio.playbackRate = rate;
    }
  }

  dispose(): void {
    activeLoops.delete(this);
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.wantPlaying = false;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
  }

  private fadeTo(targetVol: number, durationMs: number): void {
    const audio = this.audio;
    if (!audio) return;
    this.target = targetVol;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const steps = Math.max(1, Math.round(durationMs / 10));
    const stepDiff = (this.target - audio.volume) / steps;
    let step = 0;

    this.fadeTimer = window.setInterval(() => {
      if (!this.audio) {
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        return;
      }
      step++;
      audio.volume = step >= steps ? this.target : Math.max(0, Math.min(1, audio.volume + stepDiff));
      if (step >= steps) {
        if (this.fadeTimer !== null) {
          window.clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        if (this.target === 0 && !this.wantPlaying) {
          audio.pause();
        }
      }
    }, 10);
  }
}
