"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { launchConfetti } from "@/lib/confetti";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Sparkles,
  Users,
  Flame,
  Zap,
  Award,
  Maximize2,
  Minimize2,
  ArrowRight,
  X,
  ThumbsUp,
  Crown,
  Shield,
  Star,
} from "lucide-react";
import type { Student } from "../types";

// ═══════════════════════════════════════════════════════════════════════════
// 1. WEB AUDIO SYNTHESIZER: BGM, TENSION HEARTBEAT, DJ SCRATCH & FANFARE
// ═══════════════════════════════════════════════════════════════════════════

class MusicalChairsAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private bgmTimer: NodeJS.Timeout | null = null;
  private bgmStep: number = 0;

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopBGM();
    }
  }

  public getMuted() {
    return this.isMuted;
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined" || this.isMuted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Bouncy & Thrilling Fantasy March BGM */
  public startBGM(speedFactor = 1.0) {
    this.stopBGM();
    const ctx = this.getContext();
    if (!ctx) return;

    this.bgmStep = 0;
    const bassNotes = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 261.63, 196.0];
    const leadNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];

    const stepIntervalMs = Math.max(90, Math.round(210 / speedFactor));

    const playStep = () => {
      const c = this.getContext();
      if (!c || this.isMuted) return;

      try {
        const now = c.currentTime;
        const idx = this.bgmStep % 8;
        const bFreq = bassNotes[idx];
        const lFreq = leadNotes[(idx + 2) % 8];

        // 1. Bass bounce (triangle wave)
        const bassOsc = c.createOscillator();
        const bassGain = c.createGain();
        bassOsc.type = "triangle";
        bassOsc.frequency.setValueAtTime(bFreq / 2, now);
        bassGain.gain.setValueAtTime(0.22, now);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + (stepIntervalMs / 1000) * 0.8);
        bassOsc.connect(bassGain);
        bassGain.connect(c.destination);
        bassOsc.start(now);
        bassOsc.stop(now + (stepIntervalMs / 1000) * 0.85);

        // 2. Lead melody note (sawtooth with lowpass filter for punchy fantasy groove)
        const leadOsc = c.createOscillator();
        const filter = c.createBiquadFilter();
        const leadGain = c.createGain();

        leadOsc.type = idx % 2 === 0 ? "sawtooth" : "square";
        leadOsc.frequency.setValueAtTime(lFreq, now);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1700, now);

        leadGain.gain.setValueAtTime(0.16, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + (stepIntervalMs / 1000) * 0.7);

        leadOsc.connect(filter);
        filter.connect(leadGain);
        leadGain.connect(c.destination);

        leadOsc.start(now);
        leadOsc.stop(now + (stepIntervalMs / 1000) * 0.75);

        // 3. Staccato Wood / Crystal percussion tick
        const woodOsc = c.createOscillator();
        const woodGain = c.createGain();
        woodOsc.type = "sine";
        woodOsc.frequency.setValueAtTime(idx % 2 === 0 ? 980 : 720, now);
        woodOsc.frequency.exponentialRampToValueAtTime(260, now + 0.035);
        woodGain.gain.setValueAtTime(0.1, now);
        woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        woodOsc.connect(woodGain);
        woodGain.connect(c.destination);
        woodOsc.start(now);
        woodOsc.stop(now + 0.04);

        this.bgmStep++;
      } catch {}
    };

    playStep();
    this.bgmTimer = setInterval(playStep, stepIntervalMs);
  }

  public stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  /** DJ Record Scratch + Sudden Thunder Impact */
  public playRecordScratch() {
    this.stopBGM();
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // High-frequency scratch
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(1800, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.35);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);

      // Thunder Impact thump
      const thOsc = ctx.createOscillator();
      const thGain = ctx.createGain();
      thOsc.type = "sine";
      thOsc.frequency.setValueAtTime(140, now);
      thOsc.frequency.exponentialRampToValueAtTime(30, now + 0.4);
      thGain.gain.setValueAtTime(0.4, now);
      thGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      thOsc.connect(thGain);
      thGain.connect(ctx.destination);
      thOsc.start(now);
      thOsc.stop(now + 0.45);
    } catch {}
  }

  /** Crystal Throne Sit Chime */
  public playChairSit() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {}
  }

  /** Suspense Heartbeat Thump */
  public playHeartbeat() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Lub
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(90, now);
      osc1.frequency.exponentialRampToValueAtTime(45, now + 0.1);
      gain1.gain.setValueAtTime(0.28, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.13);

      // Dub
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(80, now + 0.13);
      osc2.frequency.exponentialRampToValueAtTime(40, now + 0.24);
      gain2.gain.setValueAtTime(0.24, now + 0.13);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.13);
      osc2.stop(now + 0.27);
    } catch {}
  }

  /** Cheering Applause */
  public playApplause() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      for (let i = 0; i < 14; i++) {
        const timeOffset = now + Math.random() * 0.6;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(420 + Math.random() * 650, timeOffset);
        osc.frequency.exponentialRampToValueAtTime(150, timeOffset + 0.05);
        gain.gain.setValueAtTime(0.15, timeOffset);
        gain.gain.exponentialRampToValueAtTime(0.001, timeOffset + 0.06);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(timeOffset);
        osc.stop(timeOffset + 0.07);
      }
    } catch {}
  }

  /** Comedic Wah-Wah when student misses a throne */
  public playFailSound() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [370, 349, 330, 293];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + i * 0.18);
        if (i === 3) {
          osc.frequency.exponentialRampToValueAtTime(freq - 35, now + i * 0.18 + 0.42);
        }
        gain.gain.setValueAtTime(0.2, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + (i === 3 ? 0.48 : 0.16));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + (i === 3 ? 0.52 : 0.18));
      });
    } catch {}
  }

  /** Grand Champion Victory Fanfare */
  public playVictoryFanfare() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const fanfareNotes = [
        { f: 523.25, t: 0.0, d: 0.12 },
        { f: 523.25, t: 0.14, d: 0.12 },
        { f: 523.25, t: 0.28, d: 0.12 },
        { f: 659.25, t: 0.42, d: 0.35 },
        { f: 587.33, t: 0.8, d: 0.12 },
        { f: 659.25, t: 0.94, d: 0.14 },
        { f: 783.99, t: 1.1, d: 0.75 },
      ];

      fanfareNotes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.3, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.05);
      });
    } catch {}
  }
}

const mcAudio = new MusicalChairsAudioEngine();

// ═══════════════════════════════════════════════════════════════════════════
// 2. FUN CLASSROOM CHALLENGES (ภารกิจสุดฮาประจำห้องเรียน)
// ═══════════════════════════════════════════════════════════════════════════

interface ClassroomChallengeItem {
  action: string;
  icon: string;
  hint: string;
}

const CLASSROOM_CHALLENGES: ClassroomChallengeItem[] = [
  { action: "เต้นท่าไก่ย่างกะทะร้อน 5 วินาที", icon: "🐔", hint: "เต้นให้เพื่อนทั้งห้องยิ้มกว้าง!" },
  { action: "ร้องเพลงชาติด้วยเสียงโอเปร่าทรงพลัง", icon: "🎤", hint: "ใส่อารมณ์แบบศิลปินระดับโลก" },
  { action: "ทำหน้าตลกที่สุดให้เพื่อนทั้งห้องหัวเราะ", icon: "🤪", hint: "ห้ามขำตัวเองเด็ดขาด 3 วิ" },
  { action: "เลียนเสียงแมวอ้อนคุณครู 3 ครั้งติด", icon: "🐱", hint: "เหมียวๆๆ น่ารักที่สุด" },
  { action: "กระโดดตบ 5 ครั้งเพิ่มพลังบวกให้ตัวเอง", icon: "🏋️‍♂️", hint: "นับ 1 ถึง 5 ดังๆ ลั่นห้อง" },
  { action: "บอกข้อดีของเพื่อนข้างๆ 2 ข้อให้เพื่อนฟัง", icon: "💖", hint: "ชื่นชมเพื่อนด้วยความจริงใจ" },
  { action: "โพสท่าถ่ายแบบซูเปอร์โมเดล 3 สเต็ป", icon: "📸", hint: "เก๊กท่าเท่ระดับดาราฮอลลีวูด" },
  { action: "เต้นท่ากวนๆ ฟรีสไตล์ 5 วินาที", icon: "🕺", hint: "ปล่อยสเต็ปแดนซ์กระจาย" },
];

export interface MusicalChairs3DGameProps {
  students: Student[];
  onAwardPoints?: (studentId: string, amount: number, reason?: string) => void;
  onClose?: () => void;
}

export function MusicalChairs3DGame({
  students,
  onAwardPoints,
  onClose,
}: MusicalChairs3DGameProps) {
  const [survivors, setSurvivors] = useState<Student[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isScrambling, setIsScrambling] = useState<boolean>(false);
  const [eliminatedStudent, setEliminatedStudent] = useState<Student | null>(null);
  const [rotationAngle, setRotationAngle] = useState<number>(0);
  const [autoStop, setAutoStop] = useState<boolean>(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1.4);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [currentChallenge, setCurrentChallenge] = useState<ClassroomChallengeItem>(CLASSROOM_CHALLENGES[0]);
  const [chairOccupants, setChairOccupants] = useState<Map<number, Student>>(new Map());
  const [mounted, setMounted] = useState<boolean>(false);

  // 💥 Suspense & Thrill States
  const [tensionLevel, setTensionLevel] = useState<number>(0);
  const [screenShake, setScreenShake] = useState<boolean>(false);
  const [cheeredCount, setCheeredCount] = useState<number>(0);

  // 60FPS Continuous Animation Ref
  const requestRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      } else if (e.code === "Space") {
        e.preventDefault();
        if (isPlaying) {
          handleStopMusic();
        } else if (survivors.length > 1) {
          handleStartMusic();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying, survivors.length]);

  useEffect(() => {
    if (students && students.length > 0) {
      const initialPool = [...students].slice(0, Math.min(students.length, 5));
      setSurvivors(initialPool);
      setEliminatedStudent(null);
      setIsPlaying(false);
      setChairOccupants(new Map());
    }
  }, [students]);

  useEffect(() => {
    mcAudio.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    return () => {
      mcAudio.stopBGM();
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  // ─── BUTTERY SMOOTH 60FPS ROTATION ───
  useEffect(() => {
    if (!isPlaying) {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      lastTimeRef.current = null;
      return;
    }

    const animate = (time: number) => {
      if (lastTimeRef.current !== null) {
        const delta = time - lastTimeRef.current;
        const speed = 72 * speedMultiplier;
        setRotationAngle((prev) => (prev + (speed * delta) / 1000) % 360);
      }
      lastTimeRef.current = time;
      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying, speedMultiplier]);

  // ─── TENSION METER & SUSPENSE CLIMAX ───
  useEffect(() => {
    if (!isPlaying) {
      setTensionLevel(0);
      return;
    }

    const tensionInterval = setInterval(() => {
      setTensionLevel((prev) => {
        const next = Math.min(100, prev + Math.floor(Math.random() * 8) + 4);
        if (next >= 60 && Math.random() > 0.5) {
          mcAudio.playHeartbeat();
        }
        return next;
      });
    }, 450);

    return () => clearInterval(tensionInterval);
  }, [isPlaying]);

  // ระบบสุ่มหยุดเพลงอัตโนมัติ (Suspense Stop Timer 4 - 8.5 วินาที)
  useEffect(() => {
    if (!isPlaying || !autoStop || survivors.length <= 1) return;

    const randomDurationMs = (4.0 + Math.random() * 4.5) * 1000;
    const stopTimer = setTimeout(() => {
      handleStopMusic();
    }, randomDurationMs);

    return () => clearTimeout(stopTimer);
  }, [isPlaying, autoStop, survivors.length]);

  const chairCount = useMemo(() => {
    return Math.max(1, survivors.length - 1);
  }, [survivors.length]);

  const handleSelectPlayerCount = (count: number) => {
    if (isPlaying) return;
    mcAudio.stopBGM();
    setIsPlaying(false);
    setIsScrambling(false);
    setEliminatedStudent(null);
    setChairOccupants(new Map());

    const shuffled = [...students].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(shuffled.length, count));
    setSurvivors(selected.length > 0 ? selected : students.slice(0, count));
  };

  // 🎯 เริ่มเล่นดนตรี: เปิดโหมดเต็มจออัตโนมัติ
  const handleStartMusic = () => {
    if (survivors.length <= 1) return;
    setEliminatedStudent(null);
    setChairOccupants(new Map());
    setIsScrambling(false);
    setScreenShake(false);
    setCheeredCount(0);
    setIsPlaying(true);
    setIsFullscreen(true);
    mcAudio.startBGM(speedMultiplier);
  };

  // 🛑 จังหวะเพลงดับระทึก (Climax DJ Scratch & Scramble)
  const handleStopMusic = useCallback(() => {
    if (!isPlaying || survivors.length <= 1) return;

    setIsPlaying(false);
    setIsScrambling(true);
    setScreenShake(true);
    mcAudio.playRecordScratch();

    // Reset screen shake after 400ms
    setTimeout(() => setScreenShake(false), 400);

    const outIndex = Math.floor(Math.random() * survivors.length);
    const victim = survivors[outIndex];
    const winners = survivors.filter((_, idx) => idx !== outIndex);

    setTimeout(() => {
      const newOccupants = new Map<number, Student>();
      winners.forEach((st, idx) => {
        newOccupants.set(idx, st);
      });
      setChairOccupants(newOccupants);
      mcAudio.playChairSit();
      setIsScrambling(false);

      setEliminatedStudent(victim);
      setSurvivors(winners);
      setCurrentChallenge(
        CLASSROOM_CHALLENGES[Math.floor(Math.random() * CLASSROOM_CHALLENGES.length)]
      );

      if (winners.length === 1) {
        setTimeout(() => {
          mcAudio.playVictoryFanfare();
          launchConfetti();
        }, 600);
      } else {
        mcAudio.playFailSound();
      }
    }, 450);
  }, [isPlaying, survivors]);

  const handleResetGame = () => {
    mcAudio.stopBGM();
    setIsPlaying(false);
    setIsScrambling(false);
    setEliminatedStudent(null);
    setChairOccupants(new Map());
    setCheeredCount(0);
    const initialPool = [...students].slice(0, Math.min(students.length, 5));
    setSurvivors(initialPool);
  };

  const handleGiveCheer = () => {
    setCheeredCount((prev) => prev + 1);
    mcAudio.playApplause();
    launchConfetti();
  };

  // รูปประจำตัวนักเรียน
  const getAvatarImage = (st: Student) => {
    if (st.photo && (st.photo.startsWith("/") || st.photo.startsWith("http"))) {
      return st.photo;
    }
    if (st.avatar) {
      if (st.avatar.startsWith("/") || st.avatar.startsWith("http")) return st.avatar;
      if (st.avatar.startsWith("avatar-") || st.avatar.startsWith("student-")) {
        return `/avatars/${st.avatar}.png`;
      }
    }
    const safeIdx = ((Math.abs(st.number || 1) - 1) % 8) + 1;
    return `/avatars/avatar-${safeIdx}.png`;
  };

  const isWinnerDeclared = survivors.length === 1 && !isPlaying && !isScrambling;
  const winner = isWinnerDeclared ? survivors[0] : null;

  // รัศมีและการจัดวางองค์ประกอบบนเวที 3D
  const arenaDiameter = isFullscreen ? 580 : 440;
  const walkingRadius = isFullscreen ? 215 : 160;
  const throneRadius = isFullscreen ? 120 : 90;

  const gameContent = (
    <div
      className={`relative select-none text-white overflow-hidden transition-all duration-300 font-sans ${
        isFullscreen
          ? "fixed inset-0 z-[9999] flex h-screen w-screen flex-col overflow-hidden m-0 p-0"
          : "flex w-full flex-col overflow-hidden rounded-[2.5rem] border border-amber-300/30 shadow-2xl min-h-[640px]"
      } ${screenShake ? "animate-wiggle" : ""}`}
      style={{
        background: "url('/backgrounds/fantasy-arena-bg.jpg') center/cover no-repeat",
        backgroundColor: "#070b14",
      }}
    >
      {/* ─── Ambient Cinematic Lighting & Stardust Overlay ─── */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/75 z-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgba(0,0,0,0.7)_100%)] z-0" />

      {/* Floating Stardust / Ember Particles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 opacity-60">
        <div className="absolute top-12 left-1/4 h-2 w-2 rounded-full bg-cyan-300 blur-[1px] animate-ping" />
        <div className="absolute top-1/3 right-1/4 h-2.5 w-2.5 rounded-full bg-amber-300 blur-[1px] animate-pulse" />
        <div className="absolute bottom-24 left-1/5 h-2 w-2 rounded-full bg-purple-300 blur-[1px] animate-ping" />
        <div className="absolute bottom-1/3 right-1/6 h-3 w-3 rounded-full bg-yellow-200 blur-[1.5px] animate-pulse" />
      </div>

      {/* ─── 1. TOP HEADER / HUD BAR ─── */}
      {!isPlaying ? (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="relative z-30 flex flex-wrap items-center justify-between border-b border-amber-400/30 bg-slate-950/75 px-5 py-3 shadow-xl backdrop-blur-md"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 text-xl font-black shadow-md shadow-amber-500/25 border border-amber-300/60">
              👑
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-gradient-to-r from-amber-400/20 to-orange-500/20 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-amber-300 uppercase border border-amber-400/40">
                  FANTASY COLISEUM • เก้าอี้ดนตรี 3D
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white drop-shadow-sm flex items-center gap-2">
                <span>สมรภูมิเก้าอี้ดนตรีแฟนตาซี</span>
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mt-2 sm:mt-0">
            {/* Player & Throne Count */}
            <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-3.5 py-1.5 text-xs font-black border border-white/15 backdrop-blur-xs">
              <Users className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-slate-300">ผู้เล่น:</span>
              <span className="text-amber-300 font-mono tabular-nums">{survivors.length} คน</span>
              <span className="text-white/30">•</span>
              <span className="text-slate-300">บัลลังก์:</span>
              <span className="text-rose-300 font-mono tabular-nums">{chairCount} ที่</span>
            </div>

            {/* Auto-Stop Toggle */}
            <button
              type="button"
              onClick={() => setAutoStop((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-black transition border cursor-pointer ${
                autoStop
                  ? "bg-amber-400 text-slate-950 border-amber-300 shadow-md"
                  : "bg-white/10 text-slate-300 border-white/15 hover:bg-white/20"
              }`}
              title="สุ่มเวลาเพลงหยุด 4-8.5 วินาที"
            >
              <span>🎲</span>
              <span>{autoStop ? "สุ่มหยุดอัตโนมัติ" : "ครูกดหยุดเอง"}</span>
            </button>

            {/* Speed Multiplier Pill */}
            <div className="flex items-center rounded-2xl bg-white/10 p-1 border border-white/15 text-[11px] font-black">
              {[
                { val: 1.0, label: "1x" },
                { val: 1.4, label: "1.4x" },
                { val: 1.8, label: "⚡1.8x" },
              ].map((spd) => (
                <button
                  key={spd.val}
                  type="button"
                  onClick={() => {
                    setSpeedMultiplier(spd.val);
                    if (isPlaying) mcAudio.startBGM(spd.val);
                  }}
                  className={`rounded-xl px-2 py-1 transition cursor-pointer ${
                    speedMultiplier === spd.val
                      ? "bg-amber-400 text-slate-950 shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {spd.label}
                </button>
              ))}
            </div>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition border border-white/15 cursor-pointer"
              title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            </button>

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition border border-white/15 cursor-pointer"
              title={isFullscreen ? "ย่อหน้าจอ" : "เต็มจอ Smartboard"}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            {/* Close Modal */}
            {onClose && (
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  onClose();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/25 text-rose-200 hover:bg-rose-500/50 transition border border-rose-400/30 cursor-pointer"
                title="ปิดเกม"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        // ─── SUSPENSE TENSION HUD DURING GAMEPLAY ───
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-4 inset-x-6 z-40 flex items-center justify-between pointer-events-none"
        >
          {/* Tension Bar Badge */}
          <div className="pointer-events-auto flex items-center gap-3.5 rounded-3xl bg-slate-950/85 px-6 py-2.5 border-2 border-amber-400/80 shadow-[0_0_30px_rgba(245,158,11,0.4)] backdrop-blur-md">
            <span className={`text-2xl ${tensionLevel > 60 ? "animate-ping text-rose-400" : "animate-bounce text-amber-300"}`}>
              💓
            </span>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wide text-amber-300 uppercase">
                  {tensionLevel > 75 ? "🚨 จังหวะระทึกวิกฤต! เพลงจะดับวินาทีไหนก็ได้!!" : "🎵 ดนตรีแฟนตาซีบรรเลง... ลุ้นระทึก!"}
                </span>
                <span className="text-[11px] font-black text-amber-200/80 font-mono tabular-nums">
                  ({tensionLevel}%)
                </span>
              </div>
              {/* Animated Progress Bar */}
              <div className="mt-1 h-2.5 w-52 sm:w-72 rounded-full bg-white/10 overflow-hidden border border-white/20">
                <motion.div
                  className={`h-full rounded-full transition-all duration-300 ${
                    tensionLevel > 75
                      ? "bg-gradient-to-r from-orange-500 via-rose-500 to-red-600 animate-pulse"
                      : "bg-gradient-to-r from-cyan-400 via-amber-400 to-orange-500"
                  }`}
                  style={{ width: `${tensionLevel}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-black/70 text-white hover:bg-black/90 transition border border-white/20 backdrop-blur-md cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            </button>
            <button
              type="button"
              onClick={() => {
                handleStopMusic();
                setIsFullscreen(false);
              }}
              className="flex h-10 items-center gap-1.5 rounded-2xl bg-rose-600/85 px-4 text-xs font-black text-white hover:bg-rose-600 transition border border-rose-300/40 backdrop-blur-md shadow-lg cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>ออกเต็มจอ</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* ─── 2. MAIN 3D FANTASY COLISEUM STAGE ─── */}
      <div className="relative flex flex-1 flex-col items-center justify-center p-3 sm:p-6 min-h-[480px] overflow-hidden z-10">
        {/* ─── DRAMATIC SCRAMBLE FLASH BANNER ─── */}
        <AnimatePresence>
          {isScrambling && (
            <motion.div
              initial={{ opacity: 0, scale: 0.6, y: -40 }}
              animate={{ opacity: 1, scale: 1.15, y: 0 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="absolute z-50 flex items-center gap-4 rounded-3xl border-4 border-amber-300 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 px-10 py-5 text-white shadow-[0_0_60px_rgba(239,68,68,0.9)] backdrop-blur-md animate-bounce"
            >
              <span className="text-5xl animate-spin">⚡</span>
              <div>
                <span className="block text-2xl sm:text-3xl font-black tracking-wider uppercase drop-shadow-md">
                  เพลงหยุดแล้ว!! รีบแย่งบัลลังก์ด่วน!!
                </span>
                <span className="text-xs sm:text-sm font-bold text-amber-200">
                  ใครไม่มีบัลลังก์นั่ง จะต้องออกมารับภารกิจสุดฮา!
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── 3D FLOATING FANTASY COLISEUM DIORAMA ─── */}
        <div
          className="relative flex items-center justify-center transition-all duration-700"
          style={{
            perspective: "1200px",
            width: `${arenaDiameter}px`,
            height: `${arenaDiameter}px`,
          }}
        >
          {/* Deep Floating Coliseum Shadow */}
          <div
            className="absolute rounded-full bg-black/85 blur-3xl pointer-events-none"
            style={{
              width: `${arenaDiameter * 0.96}px`,
              height: `${arenaDiameter * 0.45}px`,
              bottom: "-40px",
            }}
          />

          {/* 3D Isometric Coliseum Platform */}
          <div
            className="relative flex items-center justify-center rounded-full transition-all duration-500"
            style={{
              width: `${arenaDiameter}px`,
              height: `${arenaDiameter}px`,
              transform: "rotateX(20deg)",
              transformStyle: "preserve-3d",
              background:
                "radial-gradient(circle at 48% 42%, rgba(245, 158, 11, 0.15) 0%, rgba(15, 23, 42, 0.85) 45%, rgba(6, 12, 28, 0.98) 100%)",
              border: "6px solid rgba(245, 158, 11, 0.5)",
              boxShadow:
                "0 35px 80px -15px rgba(0,0,0,0.95), inset 0 0 50px rgba(245, 158, 11, 0.25), inset 0 10px 25px rgba(56, 189, 248, 0.2)",
            }}
          >
            {/* Outer Rotating Ancient Rune Ring (Gold Celestial Runes) */}
            <div
              className="absolute inset-0 rounded-full pointer-events-none transition-transform duration-1000"
              style={{
                transform: `rotate(${rotationAngle * 0.4}deg)`,
              }}
            >
              <svg viewBox="0 0 400 400" className="w-full h-full opacity-45">
                <circle cx="200" cy="200" r="190" fill="none" stroke="#F59E0B" strokeWidth="2" strokeDasharray="8 12" />
                <circle cx="200" cy="200" r="175" fill="none" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="18 24" />
                {Array.from({ length: 16 }).map((_, i) => {
                  const angle = (i * 360) / 16;
                  const rad = (angle * Math.PI) / 180;
                  const x = 200 + Math.cos(rad) * 182;
                  const y = 200 + Math.sin(rad) * 182;
                  return (
                    <text
                      key={i}
                      x={x}
                      y={y}
                      fill="#FBBF24"
                      fontSize="10"
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      ✦
                    </text>
                  );
                })}
              </svg>
            </div>

            {/* Inner Counter-Rotating Arcane Ring (Cyan Runes) */}
            <div
              className="absolute rounded-full pointer-events-none transition-transform duration-1000"
              style={{
                width: `${walkingRadius * 2 + 10}px`,
                height: `${walkingRadius * 2 + 10}px`,
                transform: `rotate(-${rotationAngle * 0.6}deg)`,
              }}
            >
              <svg viewBox="0 0 300 300" className="w-full h-full opacity-40">
                <circle cx="150" cy="150" r="145" fill="none" stroke="#06B6D4" strokeWidth="2.5" strokeDasharray="12 16" />
                <circle cx="150" cy="150" r="130" fill="none" stroke="#F59E0B" strokeWidth="1" strokeDasharray="6 10" />
              </svg>
            </div>

            {/* Glowing Marching Runway Track */}
            <div
              className="absolute rounded-full border-2 border-dashed border-amber-400/40 pointer-events-none"
              style={{
                width: `${walkingRadius * 2}px`,
                height: `${walkingRadius * 2}px`,
                background:
                  "radial-gradient(circle, transparent 60%, rgba(245, 158, 11, 0.2) 70%, transparent 80%)",
              }}
            />

            {/* ─── CENTRAL CELESTIAL CRYSTAL CORE (เสาคริสตัลเวทมนตร์กลางเวที) ─── */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              {/* Radiating Magical Energy Aura */}
              <motion.div
                animate={{
                  scale: isPlaying ? [1, 1.35, 1.15, 1.3, 1] : [1, 1.15, 1],
                  opacity: isPlaying ? [0.65, 0.95, 0.7, 0.95, 0.65] : [0.4, 0.6, 0.4],
                }}
                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                className="absolute h-44 w-44 rounded-full bg-gradient-to-r from-cyan-500/40 via-amber-500/35 to-purple-600/40 blur-2xl pointer-events-none"
              />

              {/* 3D Glowing Monolith Crystal Podium */}
              <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-slate-950/90 border-4 border-amber-400/80 shadow-[0_0_35px_rgba(245,158,11,0.5),inset_0_4px_16px_rgba(0,0,0,0.9)]">
                {/* Orbiting Magical Energy Ring */}
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
                  className="absolute inset-1 rounded-full border-2 border-dashed border-cyan-400/70"
                />

                {/* Floating Multi-Facet Crystal Core */}
                <motion.div
                  animate={{
                    scale: isPlaying ? [1, 1.2, 0.95, 1.15, 1] : [1, 1.08, 1],
                    y: [-4, 4, -4],
                  }}
                  transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
                  className="relative z-10 flex flex-col items-center justify-center select-none"
                >
                  <span className="text-4xl filter drop-shadow-[0_0_15px_rgba(56,189,248,0.9)]">
                    💎
                  </span>
                </motion.div>
              </div>

              <div className="mt-2 text-center">
                <span className="rounded-full bg-slate-950/90 px-3.5 py-0.5 text-[10px] font-black tracking-tight text-amber-300 border border-amber-400/50 backdrop-blur-sm shadow-md">
                  {isPlaying ? "🎵 ดนตรีกำลังบรรเลง..." : "✨ บัลลังก์เวทมนตร์เปิดแล้ว"}
                </span>
              </div>
            </div>

            {/* ─── 3D ROYAL FANTASY CRYSTAL & GOLDEN THRONES ─── */}
            {Array.from({ length: chairCount }).map((_, chairIdx) => {
              const totalChairs = chairCount;
              const angleDeg = (360 / totalChairs) * chairIdx - 90;
              const angleRad = (angleDeg * Math.PI) / 180;
              const cx = Math.cos(angleRad) * throneRadius;
              const cy = Math.sin(angleRad) * throneRadius;

              const occupant = chairOccupants.get(chairIdx);

              return (
                <div
                  key={`chair-${chairIdx}`}
                  style={{
                    transform: `translate(${cx}px, ${cy}px)`,
                  }}
                  className="absolute z-10 flex flex-col items-center justify-center transition-all duration-300"
                >
                  {/* 3D Throne Container */}
                  <motion.div
                    animate={
                      occupant
                        ? { scale: [1.35, 0.95, 1.1, 1], y: [-14, 0] }
                        : { scale: 1, y: 0 }
                    }
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className={`relative flex items-center justify-center rounded-2xl border-2 transition-all shadow-2xl ${
                      occupant
                        ? "h-16 w-16 bg-gradient-to-b from-amber-400 via-yellow-400 to-amber-600 border-white shadow-[0_0_30px_rgba(245,158,11,0.85)]"
                        : "h-14 w-14 bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 border-cyan-400/60 shadow-[0_0_20px_rgba(6,182,212,0.4)]"
                    }`}
                  >
                    {occupant ? (
                      // Occupied with Crown & Student Avatar
                      <div className="relative flex flex-col items-center">
                        <img
                          src={getAvatarImage(occupant)}
                          alt={occupant.name}
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.onerror = null;
                            target.src = "/avatars/avatar-1.png";
                          }}
                          className="h-12 w-12 rounded-full object-cover border-2 border-white bg-amber-100 shadow-md"
                        />
                        <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black text-white shadow-md border-2 border-white">
                          ✓
                        </span>
                      </div>
                    ) : (
                      // Empty Glowing 3D Fantasy Throne
                      <div className="flex flex-col items-center">
                        <span className="text-2xl filter drop-shadow-[0_0_10px_rgba(6,182,212,0.8)] select-none">
                          🪑
                        </span>
                        <span className="text-[9px] font-black text-cyan-300 font-mono tabular-nums">
                          #{chairIdx + 1}
                        </span>
                      </div>
                    )}
                  </motion.div>

                  {occupant && (
                    <span className="mt-1.5 rounded-full bg-slate-950/95 px-2.5 py-0.5 text-[10px] font-black text-emerald-300 truncate max-w-[76px] border border-emerald-400/50 shadow-md">
                      {occupant.name.split(" ")[0]}
                    </span>
                  )}
                </div>
              );
            })}

            {/* ─── WALKING PLAYERS (60FPS BUTTERY SMOOTH MARCHING ORBIT) ─── */}
            {survivors.map((st, idx) => {
              const totalSurvivors = Math.max(1, survivors.length);
              const baseAngle = (360 / totalSurvivors) * idx - 90;
              const deg = baseAngle + (isPlaying ? rotationAngle : 0);
              const rad = (deg * Math.PI) / 180;
              const px = Math.cos(rad) * walkingRadius;
              const py = Math.sin(rad) * walkingRadius;

              const isSitting =
                !isPlaying &&
                !isScrambling &&
                Array.from(chairOccupants.values()).some((o) => o.id === st.id);
              if (isSitting) return null;

              return (
                <div
                  key={st.id}
                  style={{
                    transform: `translate(${px}px, ${py}px)`,
                  }}
                  className="absolute z-20 flex flex-col items-center will-change-transform"
                >
                  {/* Floating Musical Notes and Stars when marching */}
                  {isPlaying && (
                    <motion.div
                      animate={{ y: [-8, -28], opacity: [1, 0], scale: [0.8, 1.4] }}
                      transition={{ repeat: Infinity, duration: 1.0, delay: idx * 0.15 }}
                      className="absolute -top-7 pointer-events-none text-base font-black text-amber-300 drop-shadow-md"
                    >
                      {idx % 3 === 0 ? "🎵" : idx % 3 === 1 ? "✨" : "⭐"}
                    </motion.div>
                  )}

                  {/* Character Avatar with Marching Bouncing Motion */}
                  <motion.div
                    animate={
                      isPlaying
                        ? {
                            y: [-14, 2, -14],
                            rotate: [-8, 8, -8],
                            scale: [1, 1.08, 1],
                          }
                        : { y: 0, rotate: 0, scale: 1 }
                    }
                    transition={{
                      repeat: isPlaying ? Infinity : 0,
                      duration: 0.35 / speedMultiplier,
                      ease: "easeInOut",
                    }}
                    className="relative flex flex-col items-center"
                  >
                    {/* Glowing Footstep Stardust Trail */}
                    <div className="absolute -bottom-1 h-3 w-12 rounded-full bg-cyan-400/30 blur-[4px] pointer-events-none" />

                    {/* 3D Gold Character Medallion */}
                    <div className="relative">
                      <div className="rounded-full p-1 bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-600 shadow-[0_0_25px_rgba(245,158,11,0.6)]">
                        <img
                          src={getAvatarImage(st)}
                          alt={st.name}
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.onerror = null;
                            target.src = "/avatars/avatar-1.png";
                          }}
                          className="h-14 w-14 sm:h-16 sm:w-16 rounded-full object-cover border-2 border-white bg-amber-100 shadow-md"
                        />
                      </div>

                      {/* Number Tag */}
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950 text-[10px] font-black text-amber-300 border-2 border-amber-400 shadow-sm font-mono tabular-nums">
                        {st.number || idx + 1}
                      </span>
                    </div>

                    {/* Student Name Pill */}
                    <span className="mt-1.5 rounded-full bg-slate-950/95 px-2.5 py-0.5 text-[10px] font-black text-white shadow-xl border border-white/25 whitespace-nowrap">
                      {st.name.split(" ")[0]}
                    </span>
                  </motion.div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ─── 3. RESULTS & CHALLENGE CARDS (แสดงเมื่อเพลงหยุด) ─── */}
        {!isPlaying && (
          <div className="mt-6 w-full max-w-lg z-30">
            <AnimatePresence mode="wait">
              {/* 👑 GRAND CHAMPION VICTORY PODIUM 👑 */}
              {winner && (
                <motion.div
                  key="winner-banner"
                  initial={{ opacity: 0, scale: 0.85, y: 25 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="rounded-3xl border-4 border-amber-300 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 p-6 text-slate-950 shadow-[0_0_50px_rgba(245,158,11,0.6)] text-center"
                >
                  <div className="flex items-center justify-center gap-4">
                    <div className="text-5xl animate-bounce">👑</div>
                    <img
                      src={getAvatarImage(winner)}
                      alt={winner.name}
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.onerror = null;
                        target.src = "/avatars/avatar-1.png";
                      }}
                      className="h-20 w-20 rounded-full border-4 border-white bg-white object-cover shadow-2xl"
                    />
                    <div className="text-left">
                      <span className="rounded-full bg-black/25 px-3 py-0.5 text-[10px] font-black uppercase text-amber-950">
                        CHAMPION • ผู้ชนะเลิศเก้าอี้ดนตรี 3D
                      </span>
                      <h3 className="text-2xl font-black text-slate-950">{winner.name}</h3>
                      <p className="text-xs font-bold text-amber-950">
                        คว้าบัลลังก์สุดท้ายในสมรภูมิแฟนตาซีไปครองได้สำเร็จ!
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {onAwardPoints && (
                      <button
                        type="button"
                        onClick={() => {
                          onAwardPoints(winner.id, 2, "แชมป์เก้าอี้ดนตรี 3D");
                          launchConfetti();
                        }}
                        className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-5 py-2.5 text-xs font-black text-amber-300 shadow-xl hover:bg-slate-900 transition active:scale-95 cursor-pointer"
                      >
                        <Award className="h-4 w-4 text-amber-400" />
                        <span>มอบ +2 แต้มให้แชมป์</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetGame}
                      className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-xs font-black text-slate-900 hover:bg-slate-100 transition shadow-md active:scale-95 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>เริ่มแข่งรอบใหม่</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* 🎯 ELIMINATED STUDENT & FUN SECRET CHALLENGE 🎯 */}
              {eliminatedStudent && !winner && (
                <motion.div
                  key="eliminated-banner"
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="rounded-3xl border-3 border-rose-400 bg-gradient-to-br from-rose-950/95 via-slate-900/95 to-purple-950/95 p-5 shadow-[0_0_40px_rgba(244,63,94,0.5)] backdrop-blur-md text-white"
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative">
                      <img
                        src={getAvatarImage(eliminatedStudent)}
                        alt={eliminatedStudent.name}
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.onerror = null;
                          target.src = "/avatars/avatar-1.png";
                        }}
                        className="h-16 w-16 rounded-full border-3 border-rose-400 bg-rose-200 object-cover shadow-xl"
                      />
                      <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-xs shadow-md border border-white">
                        🔒
                      </span>
                    </div>

                    <div className="flex-1 text-center sm:text-left">
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <span className="rounded-full bg-rose-500/30 px-2.5 py-0.5 text-[10px] font-black text-rose-300 uppercase border border-rose-400/40">
                          นั่งบัลลังก์ไม่ทัน!
                        </span>
                        <h4 className="text-base font-black text-white">{eliminatedStudent.name}</h4>
                      </div>

                      {/* Fun Challenge Action Box */}
                      <div className="mt-2.5 flex items-center gap-2.5 rounded-2xl bg-white/10 px-3.5 py-2.5 border border-white/15">
                        <span className="text-2xl">{currentChallenge.icon}</span>
                        <div className="flex-1 text-left">
                          <span className="block text-xs font-black text-amber-300">
                            ภารกิจฮาหน้าชั้น: {currentChallenge.action}
                          </span>
                          <span className="block text-[10px] text-slate-300 font-medium">
                            {currentChallenge.hint}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={handleGiveCheer}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3.5 py-2 text-xs font-black text-amber-200 border border-amber-400/40 hover:bg-amber-500/35 transition cursor-pointer"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>👏 ปรบมือให้กำลังใจ ({cheeredCount})</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {onAwardPoints && (
                        <button
                          type="button"
                          onClick={() => {
                            onAwardPoints(eliminatedStudent.id, 1, "ผ่านภารกิจเก้าอี้ดนตรี 3D");
                            handleGiveCheer();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 px-3 py-2 text-xs font-black transition cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5 fill-slate-950" />
                          <span>ผ่านภารกิจ (+1 แต้ม)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleStartMusic}
                        className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2 text-xs font-black text-white hover:from-emerald-400 hover:to-teal-500 shadow-lg transition cursor-pointer"
                      >
                        <span>เล่นรอบถัดไป</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ─── FLOATING GIANT STOP BUTTON DURING GAMEPLAY ─── */}
        {isPlaying && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="absolute bottom-8 z-50 flex flex-col items-center"
          >
            <button
              type="button"
              onClick={handleStopMusic}
              className="group relative flex items-center gap-3 rounded-full bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 px-10 py-4.5 text-lg sm:text-xl font-black text-white shadow-[0_0_50px_rgba(225,29,72,0.8)] hover:scale-105 active:scale-95 transition border-3 border-rose-300 animate-pulse cursor-pointer"
            >
              <Pause className="h-6 w-6 fill-current" />
              <span>🛑 หยุดเพลง! (แย่งบัลลังก์ด่วน)</span>
            </button>
            {autoStop && (
              <span className="mt-2 text-xs font-bold text-amber-300 animate-pulse bg-slate-950/80 px-3 py-1 rounded-full border border-amber-400/40">
                🎲 กำลังสุ่มเวลาหยุดเพลงอัตโนมัติ... หรือกด Spacebar เพื่อหยุดทันที
              </span>
            )}
          </motion.div>
        )}
      </div>

      {/* ─── 4. BOTTOM ACTION CONTROL BAR (แสดงตอนเตรียมตัว/จบตา) ─── */}
      {!isPlaying && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-20 flex flex-wrap items-center justify-between border-t border-amber-400/30 bg-slate-950/90 px-6 py-4 backdrop-blur-md gap-4 shadow-xl"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-300">
            <span className="font-black text-amber-300">สุ่มผู้เล่น:</span>
            {[3, 4, 5, 6, 8].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => handleSelectPlayerCount(cnt)}
                className={`rounded-xl px-3 py-1.5 text-xs font-black transition border cursor-pointer ${
                  survivors.length === cnt
                    ? "bg-amber-400 text-slate-950 border-amber-300 shadow-md"
                    : "bg-white/10 text-slate-300 border-white/15 hover:bg-white/20"
                }`}
              >
                {cnt} คน
              </button>
            ))}
            <button
              type="button"
              onClick={handleResetGame}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-300 border border-white/20 hover:bg-white/20 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>เริ่มใหม่</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleStartMusic}
              disabled={survivors.length <= 1}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-8 py-3.5 text-base font-black text-white shadow-xl shadow-emerald-500/30 hover:from-emerald-400 hover:to-teal-400 hover:scale-105 active:scale-95 transition disabled:opacity-40 cursor-pointer btn-3d"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>🎵 เริ่มบรรเลงเพลงเดินวน (Spacebar)</span>
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );

  if (mounted && isFullscreen && typeof document !== "undefined") {
    return createPortal(gameContent, document.body);
  }

  return gameContent;
}
