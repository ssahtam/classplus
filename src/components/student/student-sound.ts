"use client";

import { sound } from "@/lib/sound";
import { playClassroomSound } from "@/lib/classroom-audio";

const STUDENT_SOUND_KEY = "teacher_hub_student_sound_muted";

export class StudentSoundManager {
  private muted: boolean = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(STUDENT_SOUND_KEY);
        this.muted = stored === "true";
        sound.setMuted(this.muted);
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMuted(): boolean {
    this.muted = !this.muted;
    sound.setMuted(this.muted);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STUDENT_SOUND_KEY, String(this.muted));
      } catch {
        /* ignore */
      }
    }
    return this.muted;
  }

  public setMuted(val: boolean) {
    this.muted = val;
    sound.setMuted(val);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STUDENT_SOUND_KEY, String(val));
      } catch {
        /* ignore */
      }
    }
  }

  public playTap() {
    if (this.muted) return;
    sound.playPop();
  }

  public playStarEarn() {
    if (this.muted) return;
    sound.playStarChime();
  }

  public playCorrect() {
    if (this.muted) return;
    sound.playWin();
  }

  public playWrong() {
    if (this.muted) return;
    sound.playWarning();
  }

  public playJoin() {
    if (this.muted) return;
    sound.playPointUp();
    try {
      playClassroomSound("whoosh", 0.6);
    } catch {
      /* ignore */
    }
  }

  public playSubmitChime() {
    if (this.muted) return;
    sound.playWin();
    try {
      playClassroomSound("saveChime", 0.8);
    } catch {
      /* ignore */
    }
  }

  public playMilestoneUnlock() {
    if (this.muted) return;
    sound.playWheelFanfare();
    try {
      playClassroomSound("fanfare", 0.9);
    } catch {
      /* ignore */
    }
  }

  public playAlarm() {
    if (this.muted) return;
    sound.playAlarm();
  }
}

export const studentSound = new StudentSoundManager();
