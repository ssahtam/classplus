"use client";

// Audio manager for classroom sound effects and animations
export const SOUND_EFFECTS = {
  pop: "/sounds/common/pop.mp3",
  celebration: "/sounds/common/celebration.mp3",
  fanfare: "/sounds/common/fanfare.mp3",
  saveChime: "/sounds/common/save-chime.mp3",
  reveal: "/sounds/common/reveal.mp3",
  whoosh: "/sounds/common/whoosh.mp3",
  beep: "/sounds/common/beep.mp3",
  tick: "/sounds/circus-wheel/tick.mp3",
  drumroll: "/sounds/common/drumroll.mp3",
  lose: "/sounds/common/lose.mp3",
  draw: "/sounds/common/draw.mp3",
  hover: "/sounds/common/hover.mp3",
  fight: "/sounds/battle/fight.mp3",
  battleMusic: "/sounds/battle/music.mp3",
  timerEnd: "/sounds/timer/activity-end.mp3",
} as const;

export type SoundEffectName = keyof typeof SOUND_EFFECTS;

const audioCache = new Map<string, HTMLAudioElement>();
let isMuted = false;

if (typeof window !== "undefined") {
  try {
    isMuted = localStorage.getItem("teacher_hub_classroom_muted") === "true";
  } catch {
    isMuted = false;
  }
}

export function isSoundMuted(): boolean {
  return isMuted;
}

export function setSoundMuted(muted: boolean) {
  isMuted = muted;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("teacher_hub_classroom_muted", String(muted));
    } catch {}
  }
}

export function toggleSoundMuted(): boolean {
  setSoundMuted(!isMuted);
  return isMuted;
}

export function playClassroomSound(name: SoundEffectName, volume = 0.75): HTMLAudioElement | null {
  if (typeof window === "undefined" || isMuted) return null;

  const src = SOUND_EFFECTS[name];
  if (!src) return null;

  try {
    let audio = audioCache.get(src);
    if (!audio) {
      audio = new Audio(src);
      audio.preload = "auto";
      audioCache.set(src, audio);
    }

    const sound = audio.cloneNode(true) as HTMLAudioElement;
    sound.volume = Math.max(0, Math.min(1, volume));
    sound.play().catch(() => {
      // Audio autoplay restrictions gracefully handled
    });
    return sound;
  } catch {
    return null;
  }
}
