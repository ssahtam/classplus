"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Crown,
  Sparkles,
  Star,
  Trophy,
  X,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RotateCcw,
  Camera,
  CheckCircle2,
  Zap,
  Dice5,
  Sparkle,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";

export interface RandomizerStudent {
  id: string;
  name: string;
  number: number;
  points: number;
  avatar: string;
  photo?: string;
  attendanceStatus?: string | null;
}

interface SpotlightRandomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: RandomizerStudent[];
  /** ไม่ส่ง = ระบบดาวปิด (ซ่อนปุ่มให้ดาว) */
  onAddPoints?: (studentId: string, amount: number) => void | Promise<void>;
  classroomName?: string;
  initialPick?: boolean;
}

export function SpotlightRandomizerModal({
  isOpen,
  onClose,
  students,
  onAddPoints,
  classroomName = "ห้องเรียน",
  initialPick = true,
}: SpotlightRandomizerModalProps) {
  const [mounted, setMounted] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [currentCandidate, setCurrentCandidate] = useState<RandomizerStudent | null>(null);
  const [winner, setWinner] = useState<RandomizerStudent | null>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [noRepeat, setNoRepeat] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [awardedPointsToast, setAwardedPointsToast] = useState<number | null>(null);
  const [imgError, setImgError] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const spinTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync mute state with sound engine
  useEffect(() => {
    setIsMuted(sound.getMuted());
  }, []);

  const toggleSound = () => {
    const next = sound.toggleMuted();
    setIsMuted(next);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      modalRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Reset img error when candidate changes
  useEffect(() => {
    setImgError(false);
  }, [currentCandidate?.id, winner?.id]);

  // Main Spinning Logic with Authentic Suspense Deceleration
  const startSpin = useCallback(() => {
    if (students.length === 0 || isSpinning) return;

    if (spinTimerRef.current) {
      clearTimeout(spinTimerRef.current);
    }

    setIsSpinning(true);
    setWinner(null);
    setAwardedPointsToast(null);

    // Determine candidate pool based on noRepeat
    let pool = students;
    if (noRepeat) {
      const remaining = students.filter((s) => !pickedIds.includes(s.id));
      if (remaining.length > 0) {
        pool = remaining;
      } else {
        // Pool exhausted, reset picked history
        setPickedIds([]);
        pool = students;
      }
    }

    // Step delays for game-show suspense deceleration
    const stepDelays = [
      50, 50, 50, 55, 55, 60, 65, 75, 85, 100, 120, 150, 190, 240, 310, 400, 520, 680,
    ];
    let stepIndex = 0;

    const runNextStep = () => {
      // Pick random temporary candidate
      const randomCandidate = pool[Math.floor(Math.random() * pool.length)];
      setCurrentCandidate(randomCandidate);
      sound.playTick();

      stepIndex++;

      if (stepIndex < stepDelays.length) {
        spinTimerRef.current = setTimeout(runNextStep, stepDelays[stepIndex]);
      } else {
        // Final winner selection
        const finalWinner = pool[Math.floor(Math.random() * pool.length)];
        setCurrentCandidate(finalWinner);
        setWinner(finalWinner);
        setIsSpinning(false);

        // Record in picked history
        setPickedIds((prev) => (prev.includes(finalWinner.id) ? prev : [...prev, finalWinner.id]));

        // Celebration
        sound.playWin();
        sound.playStarChime();
        launchConfetti();
      }
    };

    runNextStep();
  }, [students, isSpinning, noRepeat, pickedIds]);

  // Start initial spin on modal open
  useEffect(() => {
    if (isOpen && initialPick && !winner && !isSpinning && students.length > 0) {
      const timer = setTimeout(() => {
        startSpin();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialPick, winner, isSpinning, students.length, startSpin]);

  // Keyboard Shortcuts (Space to Spin, Esc to Close, 1 or 2 to Award Points)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.code === "Space") {
        e.preventDefault();
        if (!isSpinning) {
          startSpin();
        }
      } else if (e.key === "1" && winner && !isSpinning) {
        handleAward(1);
      } else if (e.key === "2" && winner && !isSpinning) {
        handleAward(2);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSpinning, winner, onClose, startSpin]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const handleAward = async (amount: number) => {
    if (!winner || !onAddPoints) return;
    sound.playStarChime();
    setAwardedPointsToast(amount);
    await onAddPoints(winner.id, amount);
    // Update local winner points for instant feedback
    setWinner((prev) => (prev ? { ...prev, points: prev.points + amount } : null));
    setTimeout(() => setAwardedPointsToast(null), 2000);
  };

  const handleResetPool = () => {
    setPickedIds([]);
    sound.playPop();
  };

  if (!isOpen || !mounted) return null;

  const activeStudent = isSpinning ? currentCandidate : winner;
  const remainingCount = Math.max(0, students.length - pickedIds.length);

  const modalContent = (
    <div
      ref={modalRef}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md select-none overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="randomizer-modal-title"
    >
      {/* ─── Ambient Stage Spotlight Rays ─── */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-full bg-gradient-to-b from-amber-300/30 via-amber-400/10 to-transparent blur-3xl opacity-80" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 w-80 h-80 rounded-full bg-purple-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -top-20 -right-20 w-80 h-80 rounded-full bg-amber-400/20 blur-3xl" />

      {/* ─── Grand Stage Card ─── */}
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-[2.5rem] sm:rounded-[3rem] border-4 border-amber-300/90 bg-gradient-to-b from-white via-[#FFFDF9] to-amber-50/60 p-6 sm:p-8 shadow-[0_25px_80px_rgba(245,158,11,0.35)] flex flex-col items-center text-center">
        {/* Top Header Bar */}
        <div className="flex w-full items-center justify-between border-b border-amber-200/80 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-soft-sm shadow-amber-500/25">
              <Crown className="h-5 w-5 stroke-[2.4]" />
            </span>
            <div className="text-left">
              <h2 id="randomizer-modal-title" className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                <span>สุ่มเลือกผู้โชคดี</span>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                  SPOTLIGHT
                </span>
              </h2>
              <p className="text-xs font-bold text-slate-500">
                {classroomName} • กิจกรรมสุ่มตอบคำถาม / ทำภารกิจ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              className={`grid h-9 w-9 place-items-center rounded-xl border transition active:scale-95 ${
                isMuted
                  ? "border-rose-200 bg-rose-50 text-rose-600"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
              title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition active:scale-95"
              title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ Smartboard"}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition active:scale-95"
              aria-label="ปิดหน้าต่างสุ่ม"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* ─── State Ribbon (Spinning vs Winner) ─── */}
        <div className="mb-4">
          <AnimatePresence mode="wait">
            {isSpinning ? (
              <motion.div
                key="spinning"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="inline-flex items-center gap-2 rounded-full border-2 border-amber-300 bg-amber-100/90 px-4 py-1.5 text-xs font-black text-amber-900 shadow-2xs"
              >
                <Dice5 className="h-4 w-4 animate-spin text-amber-600" />
                <span>กำลังหมุนค้นหาผู้โชคดี...</span>
              </motion.div>
            ) : winner ? (
              <motion.div
                key="winner"
                initial={{ opacity: 0, scale: 0.8, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 350, damping: 20 }}
                className="inline-flex items-center gap-2 rounded-full border-2 border-amber-400 bg-gradient-to-r from-amber-400 via-amber-300 to-orange-400 px-5 py-1.5 text-xs sm:text-sm font-black text-amber-950 shadow-md shadow-amber-500/30"
              >
                <Sparkles className="h-4 w-4 text-amber-950" />
                <span>ผู้โชคดีประจำรอบนี้!</span>
                <Sparkles className="h-4 w-4 text-amber-950" />
              </motion.div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 text-xs font-bold text-slate-600">
                <span>พร้อมแล้ว แตะปุ่มด้านล่างเพื่อเริ่มสุ่ม</span>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* ─── Avatar / Photo Spotlight Arena ─── */}
        <div className="relative my-3 flex items-center justify-center">
          {/* Animated Halo Rings */}
          <div
            className={`absolute h-64 w-64 sm:h-72 sm:w-72 rounded-full transition-all duration-700 ${
              isSpinning
                ? "border-4 border-dashed border-amber-400 animate-spin opacity-80"
                : winner
                ? "border-4 border-amber-400 ring-8 ring-amber-300/40 shadow-[0_0_80px_rgba(251,191,36,0.6)] opacity-100 scale-100"
                : "border-2 border-slate-200 opacity-50"
            }`}
          />

          {/* Floating Sparkles for Winner */}
          {winner && (
            <div className="pointer-events-none absolute inset-0 z-30">
              <span className="animate-ping absolute -top-3 -right-2 text-2xl text-amber-500">✨</span>
              <span className="animate-ping absolute -bottom-2 -left-2 text-2xl text-yellow-500" style={{ animationDelay: "200ms" }}>★</span>
              <span className="animate-pulse absolute top-1/2 -left-6 text-xl text-amber-400">✦</span>
              <span className="animate-pulse absolute top-1/3 -right-6 text-xl text-orange-400">✦</span>
            </div>
          )}

          {/* Center Stage Avatar Frame */}
          <div className="relative z-10 flex h-52 w-52 sm:h-60 sm:w-60 items-center justify-center rounded-full bg-gradient-to-b from-amber-50 via-white to-amber-100/60 p-3 shadow-inner">
            <AnimatePresence mode="wait">
              {activeStudent ? (
                <motion.div
                  key={activeStudent.id + (isSpinning ? "_spin" : "_win")}
                  initial={isSpinning ? { opacity: 0.6, scale: 0.95 } : { opacity: 0, scale: 0.6, rotate: -4 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  exit={{ opacity: 0.4, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 400, damping: 25 }}
                  className="relative flex h-full w-full items-center justify-center"
                >
                  {/* ───────────────────────────────────────────────────────────
                      🌟 PHOTO VS MASCOT LOGIC:
                      ถ้านักเรียนมีรูปถ่ายจริง (photo) ให้ขึ้นรูปถ่ายจริง 100%
                      ถ้าไม่มีรูปถ่าย ให้แสดง Living 3D Pixar Mascot Avatar
                     ─────────────────────────────────────────────────────────── */}
                  {activeStudent.photo && !imgError ? (
                    <div className="relative h-44 w-44 sm:h-52 sm:w-52 rounded-full overflow-hidden border-4 border-white shadow-2xl bg-amber-50 ring-4 ring-amber-300/80">
                      <img
                        src={activeStudent.photo}
                        alt={activeStudent.name}
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                        onError={() => setImgError(true)}
                      />
                      {/* Photo Badge Pill */}
                      <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-slate-900/80 backdrop-blur-xs px-2.5 py-0.5 text-[9px] font-black text-amber-300 shadow-md border border-amber-300/60">
                        <Camera className="h-2.5 w-2.5 text-amber-400" />
                        <span>รูปถ่ายจริง</span>
                      </div>
                    </div>
                  ) : (
                    /* 3D Pixar Mascot Character Avatar */
                    <div className="relative flex flex-col items-center justify-center">
                      {(() => {
                        const model = getStudent3DModel(
                          {
                            number: activeStudent.number,
                            avatar: activeStudent.avatar,
                            name: activeStudent.name,
                          },
                          winner ? "celebrate" : "default"
                        );
                        return (
                          <img
                            src={model.src}
                            alt={activeStudent.name}
                            draggable={false}
                            className={`h-44 w-44 sm:h-52 sm:w-52 object-contain pointer-events-none drop-shadow-[0_12px_24px_rgba(0,0,0,0.25)] ${
                              winner ? "animate-happy-bounce" : ""
                            }`}
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (!target.src.includes("primary-boy-1.png")) {
                                target.src = "/students/primary-boy-1.png";
                              }
                            }}
                          />
                        );
                      })()}
                    </div>
                  )}
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center text-amber-400">
                  <span className="text-6xl font-black animate-pulse">?</span>
                  <span className="text-xs font-bold text-amber-800/70 mt-1">กดสุ่มเลย</span>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* ─── Winner Identity Card ─── */}
        <div className="w-full max-w-lg space-y-2 mt-2">
          {activeStudent ? (
            <div className="space-y-1.5 animate-fade-in">
              <div className="flex items-center justify-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-sm font-black text-white shadow-soft-sm font-mono tabular-nums">
                  {activeStudent.number}
                </span>
                <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight drop-shadow-2xs text-balance">
                  {activeStudent.name}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-amber-950 shadow-2xs font-mono tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-950" />
                  <span>{activeStudent.points}</span>
                </span>
              </div>

              {winner && (
                <p className="text-xs sm:text-sm font-bold text-amber-800 mt-1">
                  🎯 ขอเชิญเป็นตัวแทนตอบคำถามหรือออกมาทำกิจกรรมหน้าชั้นเรียน!
                </p>
              )}
            </div>
          ) : (
            <div className="py-2">
              <h3 className="text-xl font-black text-slate-400">ยังไม่ได้เริ่มสุ่ม</h3>
              <p className="text-xs text-slate-400">แตะปุ่มด้านล่างหรือกด Spacebar เพื่อเริ่มสุ่ม</p>
            </div>
          )}
        </div>

        {/* Award Point Toast Notification */}
        {awardedPointsToast && (
          <div className="my-2 rounded-2xl bg-emerald-500 text-white font-black text-xs sm:text-sm px-5 py-2 shadow-lg animate-pop-bounce flex items-center gap-2">
            <Sparkle className="h-4 w-4" />
            <span>มอบรางวัล +{awardedPointsToast} ดาวสำเร็จแล้ว!</span>
          </div>
        )}

        {/* ─── Teacher Action Controls (Tactile 3D Buttons) ─── */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 w-full">
          {winner && !isSpinning && onAddPoints && (
            <>
              <button
                type="button"
                onClick={() => handleAward(1)}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 px-5 py-3 text-sm font-black text-amber-950 shadow-md shadow-amber-500/25 transition-all hover:-translate-y-0.5 active:scale-95 btn-3d"
                title="กดเลข 1 บนแป้นพิมพ์ได้"
              >
                <Star className="h-4 w-4 fill-amber-950" />
                <span>+1 ดาว</span>
              </button>
              <button
                type="button"
                onClick={() => handleAward(2)}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 px-5 py-3 text-sm font-black text-white shadow-md shadow-emerald-600/25 transition-all hover:-translate-y-0.5 active:scale-95 btn-3d"
                title="กดเลข 2 บนแป้นพิมพ์ได้"
              >
                <Trophy className="h-4 w-4 stroke-[2.2]" />
                <span>+2 ดาว (ยอดเยี่ยม)</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={startSpin}
            disabled={isSpinning}
            className={`flex items-center gap-2.5 rounded-2xl px-7 py-3.5 text-sm sm:text-base font-black shadow-lg transition-all active:scale-95 btn-3d ${
              isSpinning
                ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                : "bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-600/30 hover:-translate-y-0.5 ring-2 ring-purple-300/50"
            }`}
          >
            <Dice5 className={`h-5 w-5 ${isSpinning ? "animate-spin" : ""}`} />
            <span>{isSpinning ? "กำลังสุ่ม..." : winner ? "🎲 สุ่มคนต่อไป (Spacebar)" : "🎲 เริ่มสุ่มผู้โชคดี"}</span>
          </button>
        </div>

        {/* ─── Bottom Status & Options Bar ─── */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 w-full border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
          {/* No Repeat Toggle */}
          <label className="flex items-center gap-2 cursor-pointer select-none hover:text-slate-800">
            <input
              type="checkbox"
              checked={noRepeat}
              onChange={(e) => setNoRepeat(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <span className="font-bold">ไม่สุ่มคนซ้ำในรอบนี้</span>
          </label>

          {/* Pool Count Status */}
          <div className="flex items-center gap-2">
            <span>
              สุ่มแล้ว{" "}
              <strong className="text-amber-800 font-mono tabular-nums font-black">
                {pickedIds.length}
              </strong>{" "}
              / {students.length} คน (เหลือ {remainingCount} คน)
            </span>
            {pickedIds.length > 0 && (
              <button
                type="button"
                onClick={handleResetPool}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700 transition"
                title="รีเซ็ตประวัติการสุ่ม เริ่มนับใหม่"
              >
                <RotateCcw className="h-3 w-3" />
                <span>เริ่มรอบใหม่</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
