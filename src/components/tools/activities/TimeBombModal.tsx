"use client";

import { arcadeBtn, arcadeSize, stageIconBtn } from "@/components/arcade/arcade";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Bomb,
  Flame,
  Dices,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  X,
  Users,
  Award,
  Sparkles,
  CheckCircle,
  Star,
  Trophy,
  Scissors,
  ArrowRight,
  Smile,
  Eye,
  EyeOff,
} from "lucide-react";
import { isAudioMuted, setGlobalMuted, registerPlayingAudio } from "./activityAudio";
import { DancingMascot3D } from "@/components/character/DancingMascot3D";
import { Timer } from "lucide-react";

interface TimeBombModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: { id: string; name: string; number?: number }[];
  onAwardScore?: (studentName: string, delta: number, reason: string) => void;
}

const FUN_PENALTIES = [
  "เต้นท่าไก่ย่าง 10 วินาที 🐔",
  "ร้องเพลงที่ชอบ 1 ท่อน 🎤",
  "ทำหน้าตลกให้เพื่อนหัวเราะ 5 วินาที 😂",
  "กระโดดตบ 5 ครั้ง พร้อมนับดังๆ 🏃",
  "ใบ้คำด้วยท่าทาง ห้ามส่งเสียง 🤫",
  "พูดชมเพื่อนทางซ้ายมือ 1 ข้ออย่างจริงใจ 🥰",
  "ทำท่ามาสคอตประจำห้องเรียน 🦁",
  "ตอบคำถามบทเรียนทบทวน 1 ข้อ 📚",
];

// Bomb SVG Graphic with animated burning fuse and spark along cubic bezier
function BombGraphic({
  burn,
  warning,
  lit,
}: {
  burn: number;
  warning: boolean;
  lit: boolean;
}) {
  const fuseCurve = "M128 52 C 150 30, 170 44, 178 26 S 200 8, 214 18";

  return (
    <svg viewBox="0 0 240 240" className="w-full h-full overflow-visible select-none" aria-hidden="true">
      <defs>
        <radialGradient id="tb-body" cx="38%" cy="34%" r="70%">
          <stop offset="0%" stopColor={warning ? "#ef4444" : "#475569"} />
          <stop offset="55%" stopColor={warning ? "#991b1b" : "#1e293b"} />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
      </defs>

      {/* Shadow */}
      <ellipse cx="112" cy="222" rx="70" ry="10" fill="#0f172a" opacity="0.25" />

      {/* Main Bomb Sphere */}
      <circle cx="112" cy="140" r="78" fill="url(#tb-body)" />

      {/* Surface Highlights */}
      <ellipse cx="84" cy="108" rx="22" ry="14" fill="#fff" opacity="0.22" transform="rotate(-30 84 108)" />
      <circle cx="72" cy="96" r="6" fill="#fff" opacity="0.4" />

      {/* Fuse Metal Cap */}
      <rect x="100" y="50" width="40" height="26" rx="6" fill="#64748b" transform="rotate(20 120 63)" />
      <rect x="104" y="52" width="32" height="8" rx="3" fill="#94a3b8" transform="rotate(20 120 63)" />

      {/* Fuse Rope */}
      <path
        d={fuseCurve}
        fill="none"
        stroke="#d6d3d1"
        strokeWidth="6"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={100 - burn * 100}
      />

      {/* Spark at Burning Tip */}
      {lit && burn > 0 && (
        <g style={{ offsetPath: `path("${fuseCurve}")`, offsetDistance: `${burn * 100}%` }}>
          <circle r="12" fill="#fde047" opacity="0.6" className="animate-ping" />
          <path
            d="M0 -14 L2 -3 L12 -6 L4 1 L10 10 L0 4 L-10 10 L-4 1 L-12 -6 L-2 -3 Z"
            fill="#f97316"
            className="animate-spin"
            style={{ animationDuration: "0.6s" }}
          />
          <circle r="4" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}

export const TimeBombModal: React.FC<TimeBombModalProps> = ({
  isOpen,
  onClose,
  students = [],
  onAwardScore,
}) => {
  // Gameplay Modes: 'defusal' (challenge to defuse) vs 'hot_potato' (pass to friends)
  const [gameMode, setGameMode] = useState<"defusal" | "hot_potato">("defusal");
  const [selectedDuration, setSelectedDuration] = useState<number>(30);
  const [isRandomSecretTime, setIsRandomSecretTime] = useState<boolean>(true);
  const [enablePenalties, setEnablePenalties] = useState<boolean>(true);

  // Active game states
  const [phase, setPhase] = useState<"setup" | "active" | "defused" | "exploded">("setup");
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [totalSec, setTotalSec] = useState<number>(0);

  // Student assignment
  const [currentHolder, setCurrentHolder] = useState<string>("");
  const [passedCount, setPassedCount] = useState<number>(0);
  const [currentPenalty, setCurrentPenalty] = useState<string>("");
  const [awardedFeedback, setAwardedFeedback] = useState<string | null>(null);

  // Audio & Fullscreen
  const [isMuted, setIsMuted] = useState<boolean>(() => isAudioMuted());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showMascotDance, setShowMascotDance] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const targetEndRef = useRef<number>(0);
  const pausedRemainingRef = useRef<number>(0);
  const lastTickSecRef = useRef<number>(0);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const explosionSfxRef = useRef<HTMLAudioElement | null>(null);

  // Audio setup
  useEffect(() => {
    if (typeof window === "undefined") return;
    const bgm = new Audio("/sounds/activity/bomb-music.mp3");
    bgm.loop = true;
    bgmRef.current = bgm;
    const unregBgm = registerPlayingAudio(bgm);

    const boom = new Audio("/sounds/activity/explosion.mp3");
    explosionSfxRef.current = boom;
    const unregBoom = registerPlayingAudio(boom);

    return () => {
      unregBgm();
      unregBoom();
      bgm.pause();
      boom.pause();
    };
  }, []);

  // Stop audio immediately when modal closes
  useEffect(() => {
    if (!isOpen) {
      if (bgmRef.current) {
        bgmRef.current.pause();
        bgmRef.current.currentTime = 0;
      }
      if (explosionSfxRef.current) {
        explosionSfxRef.current.pause();
        explosionSfxRef.current.currentTime = 0;
      }
    }
  }, [isOpen]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      setGlobalMuted(next);
      if (next) {
        if (bgmRef.current) bgmRef.current.pause();
        if (explosionSfxRef.current) explosionSfxRef.current.pause();
      } else if (phase === "active" && !isPaused) {
        if (bgmRef.current) bgmRef.current.play().catch(() => {});
      }
      return next;
    });
  }, [phase, isPaused]);

  const handleClose = useCallback(() => {
    if (bgmRef.current) {
      bgmRef.current.pause();
      bgmRef.current.currentTime = 0;
    }
    if (explosionSfxRef.current) {
      explosionSfxRef.current.pause();
      explosionSfxRef.current.currentTime = 0;
    }
    onClose();
  }, [onClose]);

  const playTick = useCallback(
    (isFast = false) => {
      if (isMuted || typeof window === "undefined") return;
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(isFast ? 880 : 520, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.06);
      } catch (e) {}
    },
    [isMuted]
  );

  const playExplosionSound = useCallback(() => {
    if (isMuted || !explosionSfxRef.current) return;
    try {
      explosionSfxRef.current.currentTime = 0;
      explosionSfxRef.current.volume = 1.0;
      explosionSfxRef.current.play().catch(() => {});
    } catch (e) {}
  }, [isMuted]);

  // Handle Start
  const handleStart = () => {
    let duration = selectedDuration;
    if (isRandomSecretTime) {
      duration = Math.floor(Math.random() * (selectedDuration - 10 + 1)) + 10;
    }

    setTotalSec(duration);
    setRemainingSec(duration);
    pausedRemainingRef.current = duration;
    targetEndRef.current = performance.now() + duration * 1000;
    lastTickSecRef.current = Math.ceil(duration);
    setPassedCount(0);
    setAwardedFeedback(null);

    // Pick student
    if (students && students.length > 0) {
      const randomIdx = Math.floor(Math.random() * students.length);
      setCurrentHolder(students[randomIdx].name);
    } else {
      setCurrentHolder("ผู้กล้าหมายเลข 1");
    }

    // Pick penalty
    const pen = FUN_PENALTIES[Math.floor(Math.random() * FUN_PENALTIES.length)];
    setCurrentPenalty(pen);

    setPhase("active");
    setIsPaused(false);

    if (!isMuted && bgmRef.current) {
      bgmRef.current.volume = 0.55;
      bgmRef.current.playbackRate = 1.0;
      bgmRef.current.currentTime = 0;
      bgmRef.current.play().catch(() => {});
    }
  };

  // Timer Tick Loop
  useEffect(() => {
    if (phase !== "active" || isPaused) return;

    const loop = (now: number) => {
      const leftMs = targetEndRef.current - now;
      const leftSec = Math.max(0, leftMs / 1000);
      setRemainingSec(leftSec);

      // Play tick sound every second
      const currentIntSec = Math.ceil(leftSec);
      if (currentIntSec !== lastTickSecRef.current && currentIntSec > 0) {
        lastTickSecRef.current = currentIntSec;
        const isUrgent = leftSec <= 6;
        playTick(isUrgent);

        // Accelerate music as time runs low
        if (bgmRef.current) {
          bgmRef.current.playbackRate = isUrgent ? 1.4 : leftSec <= 12 ? 1.2 : 1.0;
        }
      }

      if (leftMs <= 0) {
        // Boom!
        if (bgmRef.current) bgmRef.current.pause();
        playExplosionSound();
        setPhase("exploded");
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      } else {
        animFrameRef.current = requestAnimationFrame(loop);
      }
    };

    animFrameRef.current = requestAnimationFrame(loop);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [phase, isPaused, playTick, playExplosionSound]);

  // Defuse action (for Defusal mode)
  const handleDefuseSuccess = () => {
    if (bgmRef.current) bgmRef.current.pause();
    setPhase("defused");
    confetti({
      particleCount: 120,
      spread: 80,
      origin: { y: 0.6 },
      colors: ["#10B981", "#3B82F6", "#F59E0B", "#EC4899"],
    });
  };

  // Pass bomb to next student (for Hot Potato mode)
  const handlePassToNextStudent = () => {
    playTick(true);
    setPassedCount((prev) => prev + 1);

    if (students && students.length > 0) {
      const candidates = students.filter((s) => s.name !== currentHolder);
      const nextStudent =
        candidates[Math.floor(Math.random() * candidates.length)] || students[0];
      setCurrentHolder(nextStudent.name);
    } else {
      setCurrentHolder(`ผู้กล้าหมายเลข ${passedCount + 2}`);
    }
  };

  const handleAward = (delta: number) => {
    if (!currentHolder) return;
    if (onAwardScore) {
      onAwardScore(currentHolder, delta, phase === "defused" ? "กู้ระเบิดเวลาสำเร็จ" : "ความกล้าแสดงออกในเกมระเบิด");
    }
    setAwardedFeedback(`มอบ ${delta > 0 ? "+" + delta : delta} แต้มให้ ${currentHolder} แล้ว!`);
    setTimeout(() => setAwardedFeedback(null), 3000);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (!isOpen) return null;

  const burnProgress = totalSec > 0 ? remainingSec / totalSec : 1;
  const isUrgent = remainingSec <= 6 && phase === "active";
  const shakeIntensity = isUrgent ? 8 : remainingSec <= 12 && phase === "active" ? 4 : 0;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[99999] w-screen h-[100dvh] bg-[var(--wc-paper)] text-[#2B2A33] flex flex-col overflow-hidden select-none"
    >
      {/* Background Ambience (Warm 3D Clay Light Mesh) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <div
          className={`absolute inset-0 transition-colors duration-700 ${
            phase === "exploded"
              ? "bg-[radial-gradient(circle_at_center,_rgba(254,202,202,0.6)_0%,_rgba(250,248,245,1)_80%)]"
              : isUrgent
              ? "bg-[radial-gradient(circle_at_center,_rgba(254,215,170,0.7)_0%,_rgba(250,248,245,1)_80%)] animate-pulse"
              : "bg-[radial-gradient(circle_at_center,_rgba(254,243,199,0.5)_0%,_rgba(250,248,245,1)_80%)]"
          }`}
        />
        <div className="wc-wash -left-[10vw] -top-[14vh] h-[55vh] w-[50vw]" style={{ background: "var(--wc-wash-peach)", opacity: 0.55, filter: "blur(40px)" }} />
        <div className="wc-wash -bottom-[18vh] -right-[10vw] h-[50vh] w-[45vw]" style={{ background: "var(--wc-wash-butter)", opacity: 0.55, filter: "blur(44px)" }} />
      </div>

      {/* Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-white/95 backdrop-blur-md border-b-[3px] border-[#2B2A33]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl border-[3px] border-[#2B2A33] bg-[#FFD45A] p-1.5 shadow-[0_3px_0_#2B2A33] flex items-center justify-center">
            <Timer className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div>
            <h2 className="m-0 text-base sm:text-lg font-extrabold flex items-center gap-2 font-[family-name:var(--font-prompt)]">
              เกมระเบิดเวลา Time Bomb
              <span className="hidden sm:inline text-[11px] px-2.5 py-0.5 rounded-full border-2 border-[#2B2A33] bg-[#FFD45A] font-bold">
                {gameMode === "defusal" ? "โหมดกู้ระเบิดตอบคำถาม" : "โหมดส่งต่อระเบิด Hot Potato"}
              </span>
            </h2>
            <p className="m-0 text-xs text-[var(--wc-text-secondary)] hidden md:block">
              สร้างความตื่นเต้นท้าทายในห้องเรียน ลุ้นระทึกพร้อมอนิเมชั่นเผาไหม้และตัวละครเต้นฉลอง
            </p>
          </div>
        </div>

        {/* Header Controls */}
        <div className="flex items-center gap-2">
          {/* Mascot Dance Toggle */}
          <button
            onClick={() => setShowMascotDance(!showMascotDance)}
            aria-pressed={showMascotDance}
            className={`${stageIconBtn} ${showMascotDance ? "bg-[#FFD45A]" : ""}`}
            title="เปิด/ปิด ตัวละครเต้น 3D"
          >
            <span>💃</span>
            <span className="hidden sm:inline">ตัวละครเต้น 3D</span>
          </button>

          <button
            onClick={handleToggleMute}
            className={stageIconBtn}
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={toggleFullscreen}
            className={stageIconBtn}
            title="ขยายเต็มจอ"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={handleClose}
            className={stageIconBtn}
            aria-label="ปิด"
            title="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Arena */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
        {/* Floating Mascot Companion when enabled on stage */}
        {showMascotDance && (
          <div className="absolute top-4 right-6 z-20 hidden md:block">
            <DancingMascot3D
              size="sm"
              speechText="ระเบิดจะทำงานแล้ววว รีบตอบเร้ววว! 💃🔥"
              showSpeech={true}
              showControls={false}
            />
          </div>
        )}

        {/* SETUP PHASE */}
        {phase === "setup" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-xl rounded-[28px] border-[3px] border-[#2B2A33] bg-white shadow-[0_8px_0_#2B2A33] p-6 md:p-8 space-y-6"
          >
            <div className="text-center space-y-1.5">
              <h3 className="m-0 text-xl sm:text-2xl font-extrabold flex items-center justify-center gap-2 font-[family-name:var(--font-prompt)]">
                <Flame className="w-6 h-6 text-[#D93348] motion-safe:animate-bounce" />
                ตั้งค่าเกมระเบิดเวลา
              </h3>
              <p className="m-0 text-sm text-[var(--wc-text-secondary)]">
                เลือกรูปแบบการเล่นและเวลาที่ต้องการท้าทายนักเรียน
              </p>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGameMode("defusal")}
                aria-pressed={gameMode === "defusal"}
                className={`p-4 rounded-2xl border-[3px] text-left transition-all ${
                  gameMode === "defusal"
                    ? "bg-[#FFF3CF] border-[#2B2A33] shadow-[0_4px_0_#2B2A33] -translate-y-0.5"
                    : "bg-white border-[#2B2A33]/30 hover:border-[#2B2A33]"
                }`}
              >
                <div className="font-extrabold text-base flex items-center gap-1.5 mb-1 font-[family-name:var(--font-prompt)]">
                  <Scissors className="w-4 h-4 text-orange-500" />
                  กู้ระเบิดตอบคำถาม
                </div>
                <div className="text-sm text-[var(--wc-text-secondary)] leading-relaxed">
                  สุ่มนักเรียนตอบคำถาม ตอบทันกดกู้ระเบิดรับแต้มทันที
                </div>
              </button>

              <button
                type="button"
                onClick={() => setGameMode("hot_potato")}
                aria-pressed={gameMode === "hot_potato"}
                className={`p-4 rounded-2xl border-[3px] text-left transition-all ${
                  gameMode === "hot_potato"
                    ? "bg-[#FFF3CF] border-[#2B2A33] shadow-[0_4px_0_#2B2A33] -translate-y-0.5"
                    : "bg-white border-[#2B2A33]/30 hover:border-[#2B2A33]"
                }`}
              >
                <div className="font-extrabold text-base flex items-center gap-1.5 mb-1 font-[family-name:var(--font-prompt)]">
                  <ArrowRight className="w-4 h-4 text-orange-500" />
                  ส่งต่อระเบิด Hot Potato
                </div>
                <div className="text-sm text-[var(--wc-text-secondary)] leading-relaxed">
                  สุ่มคนถือระเบิดแล้วส่งต่อไปเรื่อยๆ ใครถือตอนระเบิดโดนทำภารกิจ
                </div>
              </button>
            </div>

            {/* Time Selection */}
            <div className="space-y-2">
              <label className="text-sm font-bold block">
                เลือกระยะเวลาสูงสุด:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSelectedDuration(sec)}
                    aria-pressed={selectedDuration === sec}
                    className={`min-h-12 rounded-xl border-2 border-[#2B2A33] font-extrabold text-base transition-all tabular-nums active:translate-y-[2px] ${
                      selectedDuration === sec
                        ? "bg-[#D93348] text-white shadow-[0_4px_0_#2B2A33]"
                        : "bg-white hover:bg-[#FFF8E6] shadow-[0_2px_0_#2B2A33]"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-3 pt-3 border-t-2 border-dashed border-[#2B2A33]/20 text-sm">
              <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-2xl bg-[var(--wc-paper)] border-2 border-[#2B2A33]/20 hover:border-[#2B2A33] transition">
                <span className="flex items-center gap-2 font-semibold">
                  {isRandomSecretTime ? <EyeOff className="w-4 h-4 text-[#E86A1C]" /> : <Eye className="w-4 h-4 text-[#E86A1C]" />}
                  ซ่อนเวลาลับ (Secret Timer ไม่ให้เด็กรู้ว่าเหลือกี่วิ)
                </span>
                <input
                  type="checkbox"
                  checked={isRandomSecretTime}
                  onChange={(e) => setIsRandomSecretTime(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[#D93348]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-2xl bg-[var(--wc-paper)] border-2 border-[#2B2A33]/20 hover:border-[#2B2A33] transition">
                <span className="flex items-center gap-2 font-semibold">
                  <Smile className="w-4 h-4 text-[#E86A1C]" />
                  เปิดระบบภารกิจฮาๆ / คำถามพิเศษเมื่อระเบิด
                </span>
                <input
                  type="checkbox"
                  checked={enablePenalties}
                  onChange={(e) => setEnablePenalties(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[#D93348]"
                />
              </label>
            </div>

            {/* Start Button */}
            <button
              onClick={handleStart}
              className={`${arcadeBtn.red} ${arcadeSize.xl} w-full`}
            >
              <Play className="w-5 h-5 fill-current" />
              <span>เริ่มจุดชนวนระเบิด! 💣🔥</span>
            </button>
          </motion.div>
        )}

        {/* ACTIVE PHASE */}
        {phase === "active" && (
          <div
            className="flex flex-col items-center justify-center w-full max-w-xl text-center"
            style={{
              transform:
                shakeIntensity > 0
                  ? `translate(${(Math.random() - 0.5) * shakeIntensity}px, ${(Math.random() - 0.5) * shakeIntensity}px)`
                  : undefined,
            }}
          >
            {/* Current Student Target Badge */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="mb-4 px-6 py-2.5 rounded-full border-[3px] border-[#2B2A33] bg-white shadow-[0_5px_0_#2B2A33]"
            >
              <span className="text-sm text-[var(--wc-text-secondary)] font-bold mr-2">
                ผู้ถือระเบิดตอนนี้:
              </span>
              <span className="text-xl md:text-3xl font-extrabold font-[family-name:var(--font-prompt)]">
                {currentHolder}
              </span>
            </motion.div>

            {/* Bomb Graphic Stage */}
            <div className="w-64 h-64 md:w-80 md:h-80 relative my-2">
              <BombGraphic burn={burnProgress} warning={isUrgent} lit={true} />
            </div>

            {/* Time Indicator (Visible or Secret) */}
            <div className="my-2">
              {!isRandomSecretTime ? (
                <div
                  className={`text-5xl md:text-6xl font-extrabold tabular-nums font-[family-name:var(--font-prompt)] ${
                    isUrgent ? "text-[#D93348] motion-safe:animate-pulse" : "text-[#2B2A33]"
                  }`}
                >
                  {Math.ceil(remainingSec)}s
                </div>
              ) : (
                <div className="flex items-center gap-2 px-4 py-1.5 rounded-full border-2 border-[#2B2A33] bg-[#FFF3CF] text-sm font-bold animate-pulse">
                  <Flame className="w-4 h-4 text-[#D93348]" />
                  ชนวนกำลังเผาไหม้อย่างลับๆ...
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {gameMode === "defusal" ? (
                <button
                  onClick={handleDefuseSuccess}
                  className={`${arcadeBtn.green} ${arcadeSize.xl}`}
                >
                  <Scissors className="w-6 h-6" />
                  กู้ระเบิดสำเร็จ! (ตอบถูก)
                </button>
              ) : (
                <button
                  onClick={handlePassToNextStudent}
                  className={`${arcadeBtn.yellow} ${arcadeSize.xl}`}
                >
                  <ArrowRight className="w-6 h-6" />
                  ตอบแล้ว! ส่งต่อระเบิดให้เพื่อน ➡️
                </button>
              )}

              <button
                onClick={() => setIsPaused(!isPaused)}
                className={`${arcadeBtn.paper} min-h-[72px] w-[72px] px-0`}
                aria-label={isPaused ? "เล่นต่อ" : "พักชั่วคราว"}
                title={isPaused ? "เล่นต่อ" : "พักชั่วคราว"}
              >
                {isPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5 fill-current" />}
              </button>
            </div>
          </div>
        )}

        {/* DEFUSED VICTORY PHASE */}
        {phase === "defused" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg rounded-[28px] border-[3px] border-[#2B2A33] bg-white shadow-[0_8px_0_#2B2A33] p-6 sm:p-8 text-center relative overflow-hidden"
          >
            {/* 3D Dancing Mascot Stage */}
            <div className="flex justify-center -mt-2 mb-2">
              <DancingMascot3D
                size="sm"
                speechText={`กู้ระเบิดสำเร็จ! สุดยอดมากเลย ${currentHolder}! 💃🎉`}
                showSpeech={true}
                showControls={true}
              />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border-2 border-[#2B2A33] bg-[#168A4A] text-white text-sm font-black">
              <Sparkles className="w-4 h-4" />
              ภารกิจกู้ระเบิดสำเร็จ!
            </span>

            <h3 className="text-3xl sm:text-4xl font-extrabold my-2 font-[family-name:var(--font-prompt)]">
              {currentHolder}
            </h3>
            <p className="m-0 text-sm text-[var(--wc-text-secondary)] mb-4">
              ตอบคำถามได้ทันเวลาก่อนระเบิดทำงาน ยอดเยี่ยมมาก!
            </p>

            {/* Award Points */}
            <div className="space-y-2 mb-5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleAward(1)}
                  className={`${arcadeBtn.paper} min-h-12 px-2 text-sm`}
                >
                  <Star className="w-4 h-4 text-[#F2A516] fill-[#F2A516]" />
                  +1 แต้ม
                </button>
                <button
                  onClick={() => handleAward(2)}
                  className={`${arcadeBtn.paper} min-h-12 px-2 text-sm`}
                >
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                  +2 แต้ม
                </button>
                <button
                  onClick={() => handleAward(5)}
                  className={`${arcadeBtn.paper} min-h-12 px-2 text-sm`}
                >
                  <Trophy className="w-3.5 h-3.5 text-sky-600" />
                  +5 แต้ม
                </button>
              </div>

              {awardedFeedback && (
                <p className="text-xs text-emerald-600 font-black mt-2 animate-bounce">
                  ✓ {awardedFeedback}
                </p>
              )}
            </div>

            <button
              onClick={() => setPhase("setup")}
              className={`${arcadeBtn.green} ${arcadeSize.lg} w-full`}
            >
              เล่นรอบถัดไป 🔄
            </button>
          </motion.div>
        )}

        {/* EXPLODED PHASE */}
        {phase === "exploded" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg rounded-[28px] border-[3px] border-[#2B2A33] bg-white shadow-[0_8px_0_#2B2A33] p-6 sm:p-8 text-center relative overflow-hidden"
          >
            {/* 3D Dancing Mascot Stage to make penalty hilarious and lighthearted */}
            <div className="flex justify-center -mt-2 mb-2">
              <DancingMascot3D
                size="sm"
                speechText={`เต้นเป็นเพื่อน ${currentHolder} เร็ววว! 💃🔥`}
                showSpeech={true}
                showControls={true}
              />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border-2 border-[#2B2A33] bg-[#D93348] text-white text-sm font-black">
              <Flame className="w-4 h-4" />
              ตูมมมม! ระเบิดทำงานแล้ว!
            </span>

            <div className="my-3 py-3 px-5 rounded-2xl bg-[#FFF3CF] border-2 border-[#2B2A33]">
              <span className="text-xs text-slate-500 block mb-0.5">ผู้ที่ถือระเบิดตอนระเบิดคือ:</span>
              <span className="text-3xl sm:text-4xl font-extrabold font-[family-name:var(--font-prompt)]">{currentHolder}</span>
            </div>

            {/* Optional Fun Penalty Card */}
            {enablePenalties && currentPenalty && (
              <div className="my-3 p-4 rounded-2xl bg-[var(--wc-paper)] border-2 border-[#2B2A33]/30 text-left space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-800">
                  <span className="flex items-center gap-1.5">
                    <Smile className="w-4 h-4 text-amber-600" />
                    ภารกิจสนุกๆ ประจำรอบนี้:
                  </span>
                  <button
                    onClick={() => {
                      const newPen = FUN_PENALTIES[Math.floor(Math.random() * FUN_PENALTIES.length)];
                      setCurrentPenalty(newPen);
                    }}
                    className={stageIconBtn}
                  >
                    <Dices className="w-3 h-3" />
                    สุ่มภารกิจใหม่
                  </button>
                </div>
                <div className="text-base sm:text-lg font-extrabold p-3 rounded-xl bg-white border-2 border-[#2B2A33] text-center">
                  {currentPenalty}
                </div>
              </div>
            )}

            {/* Encouragement Star */}
            <div className="mb-4">
              <button
                onClick={() => handleAward(1)}
                className={`${arcadeBtn.paper} min-h-11 px-4 text-sm`}
              >
                <Star className="w-4 h-4 text-[#F2A516] fill-[#F2A516]" />
                มอบ +1 แต้มสำหรับความกล้าแสดงออก
              </button>
              {awardedFeedback && (
                <p className="text-xs text-emerald-600 font-bold mt-1.5 animate-bounce">
                  ✓ {awardedFeedback}
                </p>
              )}
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => setPhase("setup")}
                className={`${arcadeBtn.red} ${arcadeSize.lg} flex-1`}
              >
                เริ่มรอบใหม่ 🔄
              </button>
              <button
                onClick={onClose}
                className={`${arcadeBtn.paper} ${arcadeSize.lg}`}
              >
                ปิด
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default TimeBombModal;
