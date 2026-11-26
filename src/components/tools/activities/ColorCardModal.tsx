// 📌 หน้าที่: การ์ดสีประลองสมอง (Teacher Hub Color Card • Stroop Effect Focus)
// ออกแบบใหม่:
// 1. ระบบ Focus Mode ซ่อนเมนูอัตโนมัติขณะเล่น เหลือเฉพาะการ์ดสีใหญ่เต็มตา 100%
// 2. เสียงประกอบใหม่ยกชุด (เสียงสับการ์ด Snap, Chime เมโลดี้, Fanfare ฉลอง)
// 3. กราฟิกการ์ด 3D สัมผัสเสมือนจริง พลิกหมุน 3D สวยงาม พร้อมแสงออร่า Glow ตามสี
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Palette,
  Swords,
  Timer,
  Sparkles,
  RotateCcw,
  Trophy,
  Award,
  Users,
  CheckCircle2,
  Shuffle,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  X,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Star,
  Settings2,
} from "lucide-react";
import { arcadeBtn, stageIconBtn } from "@/components/arcade/arcade";
import { launchConfetti } from "@/lib/confetti";
import { isAudioMuted, setGlobalMuted } from "./activityAudio";

interface Student {
  id: string;
  name: string;
  number?: number;
}

interface ColorCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: Student[];
  onAwardStudent?: (studentId: string, delta: number, reason: string, mutationId: string) => Promise<boolean>;
  embedded?: boolean;
}

const COLOR_NAMES = [
  "แดง",
  "เหลือง",
  "น้ำเงิน",
  "เขียว",
  "ชมพู",
  "ม่วง",
  "ฟ้า",
  "ดำ",
  "ส้ม",
  "น้ำตาล",
];

const SURPRISE_WORDS = [
  "หมู",
  "แก้ว",
  "กระทะ",
  "จาน",
  "ช้อน",
  "ชาม",
  "แมว",
  "หมา",
  "นก",
  "บ้าน",
  "รถ",
  "ข้าว",
  "น้ำ",
  "ไฟ",
  "ดิน",
  "ปู",
  "ปลา",
  "โต๊ะ",
  "เก้าอี้",
  "สมุด",
  "ปากกา",
  "ไก่",
  "ลิง",
  "ช้าง",
];

// Rich, high-vibrancy color palette tailored for Stroop testing
const COLOR_PALETTE = [
  { hex: "#E11D48", name: "แดง", glow: "rgba(225, 29, 72, 0.45)" },
  { hex: "#F59E0B", name: "ส้ม", glow: "rgba(245, 158, 11, 0.45)" },
  { hex: "#EAB308", name: "เหลือง", glow: "rgba(234, 179, 8, 0.45)" },
  { hex: "#10B981", name: "เขียว", glow: "rgba(16, 185, 129, 0.45)" },
  { hex: "#06B6D4", name: "ฟ้า", glow: "rgba(6, 182, 212, 0.45)" },
  { hex: "#3B82F6", name: "น้ำเงิน", glow: "rgba(59, 130, 246, 0.45)" },
  { hex: "#8B5CF6", name: "ม่วง", glow: "rgba(139, 92, 246, 0.45)" },
  { hex: "#EC4899", name: "ชมพู", glow: "rgba(236, 72, 153, 0.45)" },
  { hex: "#78350F", name: "น้ำตาล", glow: "rgba(120, 53, 15, 0.45)" },
  { hex: "#0F172A", name: "ดำ", glow: "rgba(15, 23, 42, 0.45)" },
];

export function ColorCardModal({
  isOpen,
  onClose,
  students = [],
  onAwardStudent,
  embedded = false,
}: ColorCardModalProps) {
  // Game Modes: "classic" | "battle_1v1" | "speed_rush"
  const [mode, setMode] = useState<"classic" | "battle_1v1" | "speed_rush">("classic");

  // Focus Mode: auto-hide header menu when user is actively playing
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [hasStartedPlaying, setHasStartedPlaying] = useState(false);

  // Challenge Rule: "color_ink" (อ่านสีของหมึก) vs "word_text" (อ่านคำที่เขียน)
  const [challengeType, setChallengeType] = useState<"color_ink" | "word_text">("color_ink");

  // Core Word & Color State
  const [word, setWord] = useState("ส้ม");
  const [activeColorObj, setActiveColorObj] = useState(COLOR_PALETTE[1]);
  const [textColor, setTextColor] = useState("#78350F");
  const [isSurpriseWord, setIsSurpriseWord] = useState(false);
  const [flipCount, setFlipCount] = useState(0);

  // 1v1 Battle State
  const [playerA, setPlayerA] = useState<Student | null>(null);
  const [playerB, setPlayerB] = useState<Student | null>(null);
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [lastWinnerMessage, setLastWinnerMessage] = useState<string | null>(null);
  const [savingPlayer, setSavingPlayer] = useState<"A" | "B" | null>(null);
  const [awardError, setAwardError] = useState("");
  const awardInFlight = useRef(false);
  const pendingAward = useRef<{ studentId: string; mutationId: string } | null>(null);
  const activePlayerA = playerA ? students.find((s) => s.id === playerA.id) ?? null : null;
  const activePlayerB = playerB ? students.find((s) => s.id === playerB.id) ?? null : null;

  // Speed Rush State
  const [rushTimeLeft, setRushTimeLeft] = useState(30);
  const [rushActive, setRushActive] = useState(false);
  const [rushScore, setRushScore] = useState(0);

  // Audio & Fullscreen
  const [isMuted, setIsMuted] = useState<boolean>(() => isAudioMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Sound Engine: Fresh, clean Web Audio synthesis
  const getAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // 1. Crisp Card Snap / Flip Sound (เสียงสับการ์ดกระทบโต๊ะ)
  const playCardSnapSound = useCallback(() => {
    if (isMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      // Noise burst for air swoosh
      const bufferSize = ctx.sampleRate * 0.05;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1800, t);
      filter.frequency.exponentialRampToValueAtTime(400, t + 0.05);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t);

      // Subtle thud tone
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 0.04);
      oscGain.gain.setValueAtTime(0.2, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    } catch {
      // Fallback
    }
  }, [isMuted, getAudioContext]);

  // 2. Harmonic Point Chime (เสียงเมโลดี้ให้คะแนนดาว)
  const playStarChime = useCallback(() => {
    if (isMuted) return;
    try {
      const sfx = new Audio("/sounds/common/save-chime.mp3");
      sfx.volume = 0.8;
      sfx.play().catch(() => {});
    } catch {}
  }, [isMuted]);

  // 3. Surprise / Fanfare Sound
  const playSurpriseSound = useCallback(() => {
    if (isMuted) return;
    try {
      const sfx = new Audio("/sounds/common/fanfare.mp3");
      sfx.volume = 0.7;
      sfx.play().catch(() => {});
    } catch {}
  }, [isMuted]);

  // 4. Battle Victory Celebration
  const playBattleWinSound = useCallback(() => {
    if (isMuted) return;
    try {
      const sfx = new Audio("/sounds/common/celebration.mp3");
      sfx.volume = 0.85;
      sfx.play().catch(() => {});
    } catch {}
  }, [isMuted]);

  // Pick Next Random Card with proper Stroop Contrast
  const handleFlip = useCallback(() => {
    if (awardInFlight.current) return;
    pendingAward.current = null;
    setAwardError("");
    setHasStartedPlaying(true);
    // When playing, ensure menu stays hidden so users can focus 100%
    setIsMenuVisible(false);

    const isSurprise = Math.random() < 0.12;
    setIsSurpriseWord(isSurprise);

    const wordPool = isSurprise ? SURPRISE_WORDS : COLOR_NAMES;

    let nextWord = word;
    for (let i = 0; i < 20; i++) {
      const candidate = wordPool[Math.floor(Math.random() * wordPool.length)];
      if (candidate !== word) {
        nextWord = candidate;
        break;
      }
    }

    // Pick a new background color
    let nextColorObj = activeColorObj;
    for (let i = 0; i < 20; i++) {
      const candidate = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
      if (candidate.hex !== activeColorObj.hex) {
        nextColorObj = candidate;
        break;
      }
    }

    // Pick contrasting text color (different from background)
    const textCandidates = COLOR_PALETTE.filter(
      (c) => c.hex !== nextColorObj.hex && c.hex !== textColor
    );
    const nextTextColor =
      textCandidates[Math.floor(Math.random() * textCandidates.length)]?.hex || "#FFFFFF";

    // Play fresh sound effect
    if (isSurprise) {
      playSurpriseSound();
    } else {
      playCardSnapSound();
    }

    setWord(nextWord);
    setActiveColorObj(nextColorObj);
    setTextColor(nextTextColor);
    setFlipCount((prev) => prev + 1);

    if (rushActive) {
      setRushScore((s) => s + 1);
    }
  }, [word, activeColorObj, textColor, rushActive, playCardSnapSound, playSurpriseSound]);

  // Keyboard shortcut: Spacebar or Enter to flip, Escape to close, M to toggle menu
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!awardInFlight.current) onClose();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        setIsMenuVisible((v) => !v);
        return;
      }
      if (e.key === " " || e.key === "Enter") {
        if (awardInFlight.current) return;
        if (e.target instanceof HTMLElement && ["BUTTON", "INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
        e.preventDefault();
        handleFlip();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleFlip, onClose]);

  // 1v1 Battle - Random Pair Picker
  const pickRandomPair = useCallback(() => {
    if (students.length < 2) return;
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    setPlayerA(shuffled[0]);
    setPlayerB(shuffled[1]);
    setScoreA(0);
    setScoreB(0);
    setLastWinnerMessage(null);
    pendingAward.current = null;
    setAwardError("");
    handleFlip();
  }, [students, handleFlip]);

  useEffect(() => {
    if (mode === "battle_1v1" && !activePlayerA && students.length >= 2) {
      pickRandomPair();
    }
  }, [mode, activePlayerA, students, pickRandomPair]);

  // Award Point to Player A or B in 1v1
  const handleAwardPoint = async (player: "A" | "B") => {
    const targetStudent = player === "A" ? activePlayerA : activePlayerB;
    if (!targetStudent || awardInFlight.current) return;

    if (!onAwardStudent) {
      if (player === "A") setScoreA((s) => s + 1);
      else setScoreB((s) => s + 1);
      setLastWinnerMessage(`🎉 ${targetStudent.name} ได้รับ +1 แต้ม!`);
      playStarChime();
      launchConfetti();
      setTimeout(() => {
        handleFlip();
      }, 450);
      return;
    }

    const reason = "ชนะเกมการ์ดสีประลองสมอง (+1 แต้ม)";
    const mutationId =
      pendingAward.current?.studentId === targetStudent.id ? pendingAward.current.mutationId : crypto.randomUUID();
    pendingAward.current = { studentId: targetStudent.id, mutationId };
    awardInFlight.current = true;
    setSavingPlayer(player);
    setAwardError("");
    try {
      const confirmed = await onAwardStudent(targetStudent.id, 1, reason, mutationId);
      if (!confirmed) throw new Error();
      pendingAward.current = null;
      setAwardError("");
      if (player === "A") setScoreA((s) => s + 1);
      else setScoreB((s) => s + 1);
      setLastWinnerMessage(`บันทึกแล้ว +1 แต้มให้ ${targetStudent.name}`);
      playStarChime();
      launchConfetti();
      setTimeout(() => {
        handleFlip();
      }, 450);
    } catch {
      setLastWinnerMessage(null);
      setAwardError("ยังยืนยันยอดไม่ได้ กดรางวัลเดิมเพื่อตรวจอีกครั้ง");
    } finally {
      awardInFlight.current = false;
      setSavingPlayer(null);
    }
  };

  // Speed Rush Countdown Timer
  useEffect(() => {
    if (!rushActive) return;
    const interval = setInterval(() => {
      setRushTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          setRushActive(false);
          playBattleWinSound();
          launchConfetti();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [rushActive, playBattleWinSound]);

  const startSpeedRush = (sec: number) => {
    setRushTimeLeft(sec);
    setRushScore(0);
    setRushActive(true);
    handleFlip();
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    setGlobalMuted(next);
  };

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      onClick={handleFlip}
      className={`${embedded ? "absolute inset-0 z-10 w-full h-full" : "fixed inset-0 z-[99999] w-screen h-[100dvh]"} overflow-hidden select-none cursor-pointer flex flex-col items-center justify-between transition-colors duration-300 font-sans`}
      style={{
        backgroundColor: activeColorObj.hex,
      }}
    >
      <style>{`@keyframes cc-pop{0%{transform:scale(.55) rotate(-6deg);opacity:0}55%{transform:scale(1.12) rotate(2deg);opacity:1}100%{transform:scale(1) rotate(0)}}.cc-pop{animation:cc-pop .32s cubic-bezier(.34,1.56,.64,1)}@media (prefers-reduced-motion:reduce){.cc-pop{animation:none}}`}</style>
      {/* ─── Ambient Glow & Vignette ─── */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <div className="absolute inset-0 bg-radial from-transparent via-black/5 to-black/25" />
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "radial-gradient(#2B2A33 0.7px, transparent 0.7px)", backgroundSize: "7px 7px" }} />
      </div>

      {/* ─── Top Header (Auto-Hides during Play for Maximum Focus) ─── */}
      {/* Moves up offscreen when playing, slides down on hover or when toggle clicked */}
      <header
        onClick={(e) => e.stopPropagation()}
        className={`w-full relative z-40 transition-all duration-300 transform ${
          isMenuVisible
            ? "translate-y-0 opacity-100 pointer-events-auto"
            : "-translate-y-full opacity-0 pointer-events-none"
        }`}
      >
        <div className="mx-auto max-w-5xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white text-[#2B2A33] border-[3px] border-t-0 border-[#2B2A33] rounded-b-3xl shadow-[0_6px_0_#2B2A33]">
          {/* Brand & Rule Switcher */}
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33]">
              <Palette className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-extrabold font-[family-name:var(--font-prompt)]">
                  การ์ดสีประลองสมอง
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] text-[10px] font-black">
                  Focus Mode
                </span>
              </div>
              <p className="m-0 text-xs text-[var(--wc-text-secondary)]">
                แตะหน้าจอ หรือกด Spacebar เพื่อเปลี่ยนการ์ด (เมนูจะซ่อนอัตโนมัติ)
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode("classic");
                setIsMenuVisible(false);
              }}
              className={`min-h-11 px-3 rounded-xl border-2 border-[#2B2A33] text-sm font-bold transition-all flex items-center gap-1 ${
                mode === "classic"
                  ? "bg-[#D93348] text-white shadow-[0_3px_0_#2B2A33]"
                  : "bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
              }`}
            >
              สุ่มคลาสสิก
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("battle_1v1");
                pickRandomPair();
                setIsMenuVisible(false);
              }}
              className={`min-h-11 px-3 rounded-xl border-2 border-[#2B2A33] text-sm font-bold transition-all flex items-center gap-1 ${
                mode === "battle_1v1"
                  ? "bg-[#1B6FE0] text-white shadow-[0_3px_0_#2B2A33]"
                  : "bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>ประลอง 1v1</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("speed_rush");
                startSpeedRush(30);
                setIsMenuVisible(false);
              }}
              className={`min-h-11 px-3 rounded-xl border-2 border-[#2B2A33] text-sm font-bold transition-all flex items-center gap-1 ${
                mode === "speed_rush"
                  ? "bg-[#F2A516] text-[#2B2A33] shadow-[0_3px_0_#2B2A33]"
                  : "bg-white text-[#2B2A33] hover:bg-[#FFF8E6]"
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Speed Rush (30s)</span>
            </button>
          </div>

          {/* Utility Tools */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleMute}
              className={stageIconBtn}
              title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-[#D93348]" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className={stageIconBtn}
              title="เต็มจอ"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              disabled={savingPlayer !== null}
              onClick={() => {
                if (!awardInFlight.current) onClose();
              }}
              className={stageIconBtn}
              title="ปิด"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ─── Discreet Floating Controls Trigger (Always accessible at top edge) ─── */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-3 right-4 z-50 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => setIsMenuVisible((v) => !v)}
          className={stageIconBtn}
          title="สลับการแสดงเมนู"
        >
          <Settings2 className="w-4 h-4" />
          <span>{isMenuVisible ? "ซ่อนเมนู" : "เมนู & กติกา"}</span>
        </button>

        <button
          type="button"
          disabled={savingPlayer !== null}
          onClick={() => {
            if (!awardInFlight.current) onClose();
          }}
          className={stageIconBtn}
          aria-label="ออกจากการ์ดสี"
          title="ออกจากการ์ดสี"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ─── Main 3D Card Stage (Ultra-Clean & Focused) ─── */}
      <div className="relative z-10 flex-1 w-full flex flex-col items-center justify-center p-4 sm:p-8">
        {/* Surprise Badge if active */}
        {isSurpriseWord && (
          <div className="mb-4 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border-[3px] border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33] text-sm font-black motion-safe:animate-bounce shadow-[0_4px_0_#2B2A33]">
            <span>✨</span>
            <span>คำเซอร์ไพรส์ปนลวงหลอกตา!</span>
          </div>
        )}

        {/* 3D Floating Word Presentation */}
        <div className="relative flex flex-col items-center justify-center">
          <h1
            key={`${word}-${flipCount}`}
            className="cc-pop text-8xl sm:text-9xl md:text-[12rem] lg:text-[15rem] font-extrabold tracking-tight text-center break-words select-none leading-none max-w-[92vw] font-[family-name:var(--font-prompt)]"
            style={{
              color: textColor,
              textShadow: "0 8px 0 rgba(43,42,51,.35)",
            }}
          >
            {word}
          </h1>

          {/* Minimalist Hint Bar */}
          <div className="mt-8 flex flex-col items-center gap-2">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border-[3px] border-[#2B2A33] bg-white text-[#2B2A33] text-sm font-bold shadow-[0_4px_0_#2B2A33]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#168A4A] animate-pulse" />
              <span>
                {challengeType === "color_ink"
                  ? "กติกา: ให้อ่านสีของตัวหนังสือ! (ห้ามอ่านคำ)"
                  : "กติกา: ให้อ่านคำที่เขียน! (ห้ามมองสี)"}
              </span>
            </div>

            {!hasStartedPlaying && (
              <span className="rounded-full bg-white/85 px-3 py-0.5 text-xs font-semibold text-[#2B2A33] animate-pulse">
                แตะที่ใดก็ได้ หรือกด Spacebar เพื่อเปลี่ยนการ์ด
              </span>
            )}
          </div>
        </div>

        {/* Speed Rush Live Timer Widget */}
        {mode === "speed_rush" && (
          <div className="mt-8 flex items-center gap-3 bg-white px-6 py-2.5 rounded-full border-[3px] border-[#2B2A33] shadow-[0_5px_0_#2B2A33] text-[#2B2A33]">
            <Timer className="w-5 h-5 text-[#D93348] animate-pulse" />
            <span className="text-2xl font-extrabold tabular-nums font-[family-name:var(--font-prompt)]">
              {rushTimeLeft}s
            </span>
            <span className="text-[#2B2A33]/30">|</span>
            <span className="text-sm font-bold">
              ตอบไปแล้ว <strong className="text-[#D93348] text-lg tabular-nums">{rushScore}</strong> คำ
            </span>
          </div>
        )}
      </div>

      {/* ─── 1v1 Battle Bottom Scoring Arena ─── */}
      {mode === "battle_1v1" && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl mx-auto mb-6 px-4 relative z-30 cursor-default"
        >
          <div className="bg-white border-[3px] border-[#2B2A33] rounded-3xl p-4 shadow-[0_6px_0_#2B2A33] flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Player A */}
            <div
              data-color-player="A"
              data-color-player-id={activePlayerA?.id ?? ""}
              className="flex-1 flex items-center justify-between gap-3 bg-[#E3EEFD] border-2 border-[#2B2A33] rounded-2xl p-2.5 sm:p-3 w-full sm:w-auto"
            >
              <div className="min-w-0">
                <span className="text-xs font-black text-[#1B6FE0]">
                  ผู้ท้าชิง A
                </span>
                <p className="m-0 text-sm font-black text-[#2B2A33] truncate">
                  {activePlayerA ? `${activePlayerA.number ? `เลขที่ ${activePlayerA.number} · ` : ""}${activePlayerA.name}` : "รอเลือกผู้เล่น"}
                </p>
                <span className="text-xs font-bold tabular-nums text-[#2B2A33]">คะแนน: {scoreA} แต้ม</span>
              </div>
              <button
                type="button"
                onClick={() => void handleAwardPoint("A")}
                disabled={!activePlayerA || savingPlayer !== null}
                className={`${arcadeBtn.blue} min-h-11 shrink-0 px-3.5 text-sm`}
              >
                {savingPlayer === "A" ? "กำลังบันทึก…" : "+1 แต้ม"}
              </button>
            </div>

            {/* Center VS & Shuffle */}
            <div className="flex flex-col items-center gap-1 shrink-0">
              <span className="px-2.5 py-0.5 rounded-full bg-[#2B2A33] text-white text-xs font-black tracking-widest">
                VS
              </span>
              <button
                type="button"
                disabled={savingPlayer !== null}
                onClick={pickRandomPair}
                className={stageIconBtn}
              >
                <Shuffle className="w-4 h-4" />
                <span>สลับคู่</span>
              </button>
            </div>

            {/* Player B */}
            <div
              data-color-player="B"
              data-color-player-id={activePlayerB?.id ?? ""}
              className="flex-1 flex items-center justify-between gap-3 bg-[#FBE5E8] border-2 border-[#2B2A33] rounded-2xl p-2.5 sm:p-3 w-full sm:w-auto"
            >
              <div className="min-w-0">
                <span className="text-xs font-black text-[#D93348]">
                  ผู้ท้าชิง B
                </span>
                <p className="m-0 text-sm font-black text-[#2B2A33] truncate">
                  {activePlayerB ? `${activePlayerB.number ? `เลขที่ ${activePlayerB.number} · ` : ""}${activePlayerB.name}` : "รอเลือกผู้เล่น"}
                </p>
                <span className="text-xs font-bold tabular-nums text-[#2B2A33]">คะแนน: {scoreB} แต้ม</span>
              </div>
              <button
                type="button"
                onClick={() => void handleAwardPoint("B")}
                disabled={!activePlayerB || savingPlayer !== null}
                className={`${arcadeBtn.red} min-h-11 shrink-0 px-3.5 text-sm`}
              >
                {savingPlayer === "B" ? "กำลังบันทึก…" : "+1 แต้ม"}
              </button>
            </div>
          </div>

          {awardError && (
            <p role="alert" className="text-center text-sm font-black text-white bg-[#D93348] py-1 px-4 rounded-full max-w-fit mx-auto mt-2 border-2 border-[#2B2A33]">
              {awardError}
            </p>
          )}

          {/* Last Winner Toast Notification */}
          {lastWinnerMessage && (
            <p className="text-center text-sm font-black text-[#2B2A33] bg-[#FFD45A] py-1 px-4 rounded-full max-w-fit mx-auto mt-2 border-2 border-[#2B2A33] motion-safe:animate-bounce">
              {lastWinnerMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default ColorCardModal;
