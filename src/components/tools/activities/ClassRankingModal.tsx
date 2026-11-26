"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy,
  Crown,
  Star,
  Award,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Sparkles,
  X,
  Volume2,
  VolumeX,
  Printer,
  Medal,
  Play,
  Layers,
  CheckCircle2,
  Calendar,
  BookOpen,
} from "lucide-react";
import { launchConfetti } from "@/lib/confetti";
import { sound } from "@/lib/sound";
import { getStudent3DModel } from "@/lib/student-3d-models";

export interface RankedStudent {
  id: string;
  name: string;
  number?: number;
  nickname?: string;
  points: number;
  avatar?: string;
  photo?: string;
  attendanceStatus?: string | null;
}

export interface ClassRankingModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: Array<{
    id: string;
    name: string;
    number?: number;
    nickname?: string;
    points?: number;
    avatar?: string;
    photo?: string;
    attendanceStatus?: string | null;
  }>;
  classroomName?: string;
  onAwardPoints?: (studentId: string, amount: number) => void;
}

const DEFAULT_MOCK_STUDENTS: RankedStudent[] = [
  { id: "1", name: "ด.ช. กิตติศักดิ์ เจริญสุข", number: 1, nickname: "กิต", points: 28 },
  { id: "2", name: "ด.ญ. ชลธิชา สิทธิผล", number: 2, nickname: "ฝน", points: 25 },
  { id: "3", name: "ด.ช. ธีรภัทร เมธากุล", number: 3, nickname: "พีท", points: 23 },
  { id: "4", name: "ด.ญ. นภัสสร แก้วมณี", number: 4, nickname: "มิ้นต์", points: 21 },
  { id: "5", name: "ด.ช. ปวริศ อัศวเรือง", number: 5, nickname: "บอส", points: 19 },
  { id: "6", name: "ด.ญ. พิมลดา ปัญญาวงศ์", number: 6, nickname: "พิม", points: 18 },
  { id: "7", name: "ด.ช. ธนพล วิเศษรัตน์", number: 7, nickname: "นนท์", points: 16 },
  { id: "8", name: "ด.ญ. รินรดา พงษ์เพชร", number: 8, nickname: "ริน", points: 15 },
  { id: "9", name: "ด.ช. ณภัทร ชาญวิทย์", number: 9, nickname: "ภัทร", points: 14 },
  { id: "10", name: "ด.ญ. อริศรา วงศ์ทอง", number: 10, nickname: "ไอซ์", points: 12 },
];

export function ClassRankingModal({
  isOpen,
  onClose,
  students = [],
  classroomName = "ห้องเรียน",
  onAwardPoints,
}: ClassRankingModalProps) {
  // Mode: "podium" (Full 3D Podium & Leaderboard) vs "reveal" (Manual Teacher Step-by-Step Reveal)
  const [phase, setPhase] = useState<"podium" | "reveal">("podium");

  // Filter & Limit settings
  const [metric, setMetric] = useState<"points" | "attendance">("points");
  const [rankLimit, setRankLimit] = useState<3 | 5 | 10 | 999>(10);
  const [isMuted, setIsMuted] = useState(false);

  // Reveal state (strictly manual - teacher controlled, NO auto-slide timer!)
  const [activeRank, setActiveRank] = useState<number>(10);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [awardedToast, setAwardedToast] = useState<string | null>(null);

  // Build ranked students list
  const rankedStudents: RankedStudent[] = useMemo(() => {
    const pool = (students && students.length > 0 ? students : DEFAULT_MOCK_STUDENTS).map((s, idx) => ({
      id: s.id || `st_${idx}`,
      name: s.name || `นักเรียนคนที่ ${idx + 1}`,
      number: s.number ?? idx + 1,
      nickname: s.nickname,
      points: s.points ?? 0,
      avatar: s.avatar,
      photo: s.photo,
      attendanceStatus: s.attendanceStatus,
    }));

    // Sort descending by points
    pool.sort((a, b) => b.points - a.points);
    return pool;
  }, [students]);

  // Displayed items based on rank limit
  const displayedStudents = useMemo(() => {
    return rankedStudents.slice(0, rankLimit === 999 ? rankedStudents.length : rankLimit);
  }, [rankedStudents, rankLimit]);

  // Sound helper with mute check
  const playSoundEffect = (type: "reveal" | "win" | "chime" | "pop") => {
    if (isMuted) return;
    if (type === "reveal") {
      try {
        const audio = new Audio("/sounds/common/drumroll.mp3");
        audio.volume = 0.5;
        audio.play().catch(() => sound.playTick());
      } catch {
        sound.playTick();
      }
    } else if (type === "win") {
      try {
        const audio = new Audio("/sounds/common/fanfare.mp3");
        audio.volume = 0.6;
        audio.play().catch(() => sound.playWin());
      } catch {
        sound.playWin();
      }
    } else if (type === "chime") {
      sound.playStarChime();
    } else {
      sound.playPop();
    }
  };

  // Start manual reveal sequence (start from lowest rank down to No.1)
  const handleStartReveal = () => {
    const totalCount = displayedStudents.length;
    if (totalCount === 0) return;
    setActiveRank(totalCount);
    setIsRevealed(false);
    setPhase("reveal");
    playSoundEffect("pop");
  };

  // Teacher manually reveals current card
  const handleRevealCurrent = () => {
    setIsRevealed(true);
    if (activeRank === 1) {
      playSoundEffect("win");
      launchConfetti();
    } else {
      playSoundEffect("chime");
    }
  };

  // Teacher manually moves to next rank (counting down towards rank 1)
  const handleNextRank = () => {
    if (activeRank > 1) {
      setActiveRank((prev) => prev - 1);
      setIsRevealed(false);
      playSoundEffect("pop");
    } else {
      // Reached past rank 1 -> Return to grand podium!
      setPhase("podium");
      playSoundEffect("win");
      launchConfetti();
    }
  };

  // Teacher manually moves backward
  const handlePrevRank = () => {
    const maxRank = displayedStudents.length;
    if (activeRank < maxRank) {
      setActiveRank((prev) => prev + 1);
      setIsRevealed(true);
      playSoundEffect("pop");
    }
  };

  // Bonus Star Award handler
  const handleAwardStudent = (studentId: string, amount: number, studentName: string) => {
    if (onAwardPoints) {
      onAwardPoints(studentId, amount);
    }
    playSoundEffect("chime");
    launchConfetti();
    setAwardedToast(`+${amount} ดาวให้ ${studentName} เรียบร้อย! 🌟`);
    setTimeout(() => setAwardedToast(null), 2500);
  };

  // Keyboard controls for teacher convenience
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (phase === "reveal") {
        if (e.code === "Space" || e.key === "ArrowRight") {
          e.preventDefault();
          if (!isRevealed) {
            handleRevealCurrent();
          } else {
            handleNextRank();
          }
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          handlePrevRank();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, phase, activeRank, isRevealed, displayedStudents.length]);

  if (!isOpen) return null;

  // Podium Top 3 students
  const first = displayedStudents[0];
  const second = displayedStudents[1];
  const third = displayedStudents[2];

  // Current student being revealed in Reveal Mode
  const currentRevealStudent = displayedStudents[activeRank - 1];

  return (
    <div className="fixed inset-0 z-50 flex flex-col p-0 overflow-hidden font-thai bg-gradient-to-b from-[#0F172A] via-[#1E1B4B] to-[#0A0A14] text-white select-none">
      {/* ─── Top Stage Spotlight Glow ─── */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[500px] w-full max-w-5xl rounded-full bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.22),transparent_70%)] blur-3xl" />

      {/* ─── 1. TOP HEADER BAR ─── */}
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-8 py-3.5 border-b border-amber-500/20 bg-slate-950/60 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 text-slate-950 shadow-md shadow-amber-500/20">
            <Trophy className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                <span>หอเกียรติยศคนเก่ง & จัดอันดับห้องเรียน</span>
                <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-300 border border-amber-400/30">
                  {classroomName}
                </span>
              </h1>
            </div>
            <p className="text-[11px] font-bold text-slate-400">
              {phase === "reveal"
                ? `กำลังเฉลยอันดับที่ ${activeRank} จากทั้งหมด ${displayedStudents.length} อันดับ (ครูกดเพื่อเฉลยตามจังหวะ)`
                : `สรุปอันดับนักเรียนที่มีคะแนนสะสมสูงสุดในชั้นเรียน (${rankedStudents.length} คน)`}
            </p>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          {/* Mute toggle */}
          <button
            type="button"
            onClick={() => {
              setIsMuted((prev) => !prev);
              sound.playPop();
            }}
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition active:scale-95 cursor-pointer"
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>

          {/* Print A4 Leaderboard */}
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              window.print();
            }}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 transition active:scale-95 cursor-pointer"
            title="พิมพ์ตารางอันดับเกียรติยศ"
          >
            <Printer className="h-3.5 w-3.5 text-amber-300" />
            <span>พิมพ์</span>
          </button>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/30 transition active:scale-95 cursor-pointer"
            title="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </header>

      {/* Floating Award Toast */}
      {awardedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs sm:text-sm font-black text-white shadow-xl shadow-amber-500/30 animate-pop-bounce flex items-center gap-2">
          <Star className="h-4 w-4 fill-white" />
          <span>{awardedToast}</span>
        </div>
      )}

      {/* ─── 2. MAIN VIEW 1: GRAND 3D PODIUM & LEADERBOARD TABLE ─── */}
      {phase === "podium" && (
        <main className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6 max-w-5xl mx-auto w-full">
          {/* Controls Bar: Limit Pills, Start Reveal, Print */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-md">
            {/* Rank Limit Selector */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Medal className="h-3.5 w-3.5 text-amber-400" />
                <span>แสดงอันดับ:</span>
              </span>
              <div className="flex items-center gap-1 bg-black/30 p-1 rounded-xl border border-white/10">
                {[
                  { label: "Top 3 (โพเดียม)", val: 3 },
                  { label: "Top 5", val: 5 },
                  { label: "Top 10", val: 10 },
                  { label: "ทั้งห้อง", val: 999 },
                ].map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => {
                      setRankLimit(item.val as 3 | 5 | 10 | 999);
                      sound.playPop();
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                      rankLimit === item.val
                        ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-xs"
                        : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Launch Step-by-Step Reveal Button */}
            <button
              type="button"
              onClick={handleStartReveal}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md shadow-amber-500/25 hover:brightness-110 active:scale-95 transition cursor-pointer"
              title="เริ่มการประกาศผลและเฉลยอันดับทีละคน (ครูกดเฉลยเอง ไม่เลื่อนเอง)"
            >
              <Play className="h-3.5 w-3.5 fill-slate-950" />
              <span>🎲 เริ่มรอบเฉลยทีละคน (ครูกดเอง)</span>
            </button>
          </div>

          {/* ─── 3D STAGE PODIUM (อันดับ 2 - 1 - 3) ─── */}
          {first && (
            <div className="relative pt-6 pb-2">
              <div className="flex items-end justify-center gap-2 sm:gap-4 max-w-2xl mx-auto">
                {/* 🥈 2ND PLACE (SILVER - LEFT) */}
                {second && (
                  <div className="flex-1 flex flex-col items-center">
                    {/* Student Avatar / Photo */}
                    <motion.div
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.1 }}
                      className="relative flex flex-col items-center mb-2"
                    >
                      <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-full border-4 border-slate-300 bg-slate-800 shadow-lg shadow-slate-300/20 overflow-hidden">
                        {second.photo ? (
                          <img src={second.photo} alt={second.name} className="h-full w-full object-cover" />
                        ) : (
                          <img
                            src={getStudent3DModel({ number: second.number, avatar: second.avatar, name: second.name }).src}
                            alt={second.name}
                            className="h-full w-full object-contain"
                            onError={(e) => {
                              e.currentTarget.src = "/students/primary-boy-1.png";
                            }}
                          />
                        )}
                      </div>
                      <span className="absolute -bottom-2 rounded-full bg-slate-300 px-2 py-0.5 text-[10px] font-black text-slate-900 border border-white shadow-xs">
                        อันดับ 2
                      </span>
                    </motion.div>

                    <p className="text-xs sm:text-sm font-black text-white text-center truncate max-w-[130px] mt-1">
                      {second.name}
                    </p>
                    {second.nickname && (
                      <p className="text-[10px] font-bold text-slate-400">({second.nickname})</p>
                    )}
                    <span className="text-xs font-black text-amber-300 font-mono tabular-nums my-1">
                      ★ {second.points} ดาว
                    </span>

                    {/* Pedestal Box */}
                    <div className="w-full h-32 sm:h-36 rounded-t-2xl border-2 border-slate-300/80 bg-gradient-to-b from-slate-400/40 via-slate-600/30 to-slate-800/50 flex flex-col items-center justify-start p-3 shadow-lg">
                      <span className="text-3xl sm:text-4xl font-black text-slate-300 font-mono">2</span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-300/80">เหรียญเงิน</span>
                      {onAwardPoints && (
                        <button
                          type="button"
                          onClick={() => handleAwardStudent(second.id, 2, second.name)}
                          className="mt-auto rounded-lg bg-slate-200/90 hover:bg-white text-slate-900 px-2.5 py-1 text-[11px] font-black shadow-xs transition active:scale-95 cursor-pointer"
                        >
                          +2 ดาว
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 🥇 1ST PLACE (GOLD - CENTER, TALLEST) */}
                <div className="flex-1 flex flex-col items-center z-10">
                  {/* Crown on top */}
                  <motion.div
                    animate={{ y: [-4, 4, -4], rotate: [-2, 2, -2] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                    className="relative flex flex-col items-center mb-1"
                  >
                    <Crown className="h-8 w-8 text-amber-300 fill-amber-300 drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]" />

                    {/* Student Avatar / Photo */}
                    <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full border-4 border-amber-400 bg-amber-950 shadow-[0_0_30px_rgba(251,191,36,0.4)] overflow-hidden">
                      {first.photo ? (
                        <img src={first.photo} alt={first.name} className="h-full w-full object-cover" />
                      ) : (
                        <img
                          src={getStudent3DModel({ number: first.number, avatar: first.avatar, name: first.name }).src}
                          alt={first.name}
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            e.currentTarget.src = "/students/primary-boy-1.png";
                          }}
                        />
                      )}
                    </div>
                    <span className="absolute -bottom-2 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-0.5 text-[11px] font-black text-slate-950 border border-white shadow-md">
                      👑 ที่ 1 ของห้อง
                    </span>
                  </motion.div>

                  <p className="text-sm sm:text-base font-black text-amber-300 text-center truncate max-w-[150px] mt-2">
                    {first.name}
                  </p>
                  {first.nickname && (
                    <p className="text-[11px] font-bold text-amber-200/80">({first.nickname})</p>
                  )}
                  <span className="text-sm font-black text-yellow-300 font-mono tabular-nums my-1">
                    ★ {first.points} ดาว
                  </span>

                  {/* Tallest Pedestal Box */}
                  <div className="w-full h-44 sm:h-48 rounded-t-2xl border-2 border-amber-400 bg-gradient-to-b from-amber-500/50 via-yellow-600/30 to-amber-950/60 flex flex-col items-center justify-start p-3 shadow-[0_0_35px_rgba(251,191,36,0.25)]">
                    <span className="text-4xl sm:text-5xl font-black text-amber-300 font-mono">1</span>
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">ชนะเลิศ</span>
                    {onAwardPoints && (
                      <button
                        type="button"
                        onClick={() => handleAwardStudent(first.id, 3, first.name)}
                        className="mt-auto rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:brightness-110 text-slate-950 px-3 py-1.5 text-xs font-black shadow-md transition active:scale-95 cursor-pointer"
                      >
                        +3 ดาวชนะเลิศ 🌟
                      </button>
                    )}
                  </div>
                </div>

                {/* 🥉 3RD PLACE (BRONZE - RIGHT) */}
                {third && (
                  <div className="flex-1 flex flex-col items-center">
                    {/* Student Avatar / Photo */}
                    <motion.div
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.2 }}
                      className="relative flex flex-col items-center mb-2"
                    >
                      <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-full border-4 border-amber-600 bg-amber-950 shadow-lg shadow-amber-600/20 overflow-hidden">
                        {third.photo ? (
                          <img src={third.photo} alt={third.name} className="h-full w-full object-cover" />
                        ) : (
                          <img
                            src={getStudent3DModel({ number: third.number, avatar: third.avatar, name: third.name }).src}
                            alt={third.name}
                            className="h-full w-full object-contain"
                            onError={(e) => {
                              e.currentTarget.src = "/students/primary-boy-1.png";
                            }}
                          />
                        )}
                      </div>
                      <span className="absolute -bottom-2 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-black text-white border border-white shadow-xs">
                        อันดับ 3
                      </span>
                    </motion.div>

                    <p className="text-xs sm:text-sm font-black text-white text-center truncate max-w-[130px] mt-1">
                      {third.name}
                    </p>
                    {third.nickname && (
                      <p className="text-[10px] font-bold text-slate-400">({third.nickname})</p>
                    )}
                    <span className="text-xs font-black text-amber-300 font-mono tabular-nums my-1">
                      ★ {third.points} ดาว
                    </span>

                    {/* Pedestal Box */}
                    <div className="w-full h-24 sm:h-28 rounded-t-2xl border-2 border-amber-600/80 bg-gradient-to-b from-amber-700/40 via-amber-800/30 to-amber-950/50 flex flex-col items-center justify-start p-3 shadow-lg">
                      <span className="text-3xl sm:text-4xl font-black text-amber-500 font-mono">3</span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-500/90">เหรียญทองแดง</span>
                      {onAwardPoints && (
                        <button
                          type="button"
                          onClick={() => handleAwardStudent(third.id, 1, third.name)}
                          className="mt-auto rounded-lg bg-amber-600 hover:bg-amber-500 text-white px-2.5 py-1 text-[11px] font-black shadow-xs transition active:scale-95 cursor-pointer"
                        >
                          +1 ดาว
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── LEADERBOARD TABLE (Ranks 4+) ─── */}
          {displayedStudents.length > 3 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1">
                อันดับที่ 4 - {displayedStudents.length}
              </h3>
              <div className="grid gap-2">
                {displayedStudents.slice(3).map((st, idx) => {
                  const rankNumber = idx + 4;
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 hover:bg-white/10 transition backdrop-blur-md"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Rank Badge */}
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-white/10 text-xs font-black text-slate-300 font-mono">
                          {rankNumber}
                        </span>

                        {/* Avatar */}
                        <div className="relative h-9 w-9 rounded-full overflow-hidden border border-white/20 bg-slate-800 shrink-0">
                          {st.photo ? (
                            <img src={st.photo} alt={st.name} className="h-full w-full object-cover" />
                          ) : (
                            <img
                              src={getStudent3DModel({ number: st.number, avatar: st.avatar, name: st.name }).src}
                              alt={st.name}
                              className="h-full w-full object-contain"
                              onError={(e) => {
                                e.currentTarget.src = "/students/primary-boy-1.png";
                              }}
                            />
                          )}
                        </div>

                        {/* Student Name */}
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-black text-white">
                            [เลขที่ {st.number}] {st.name}
                          </p>
                          {st.nickname && (
                            <p className="text-[10px] font-bold text-slate-400">
                              ชื่อเล่น: {st.nickname}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Stars & Quick Award */}
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs sm:text-sm font-black text-amber-300 font-mono tabular-nums">
                          ★ {st.points}
                        </span>
                        {onAwardPoints && (
                          <button
                            type="button"
                            onClick={() => handleAwardStudent(st.id, 1, st.name)}
                            className="rounded-lg border border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/25 px-2 py-1 text-[11px] font-bold text-amber-300 transition active:scale-95 cursor-pointer"
                            title="มอบ +1 ดาว"
                          >
                            +1 ดาว
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      )}

      {/* ─── 3. MAIN VIEW 2: TEACHER-CONTROLLED STEP-BY-STEP REVEAL (NO AUTO SLIDE!) ─── */}
      {phase === "reveal" && currentRevealStudent && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeRank}
              initial={{ scale: 0.85, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.85, opacity: 0, y: -30 }}
              transition={{ type: "spring", stiffness: 280, damping: 22 }}
              className={`relative w-full max-w-md rounded-[36px] border-4 p-6 sm:p-8 text-center shadow-2xl backdrop-blur-xl ${
                activeRank === 1
                  ? "border-amber-400 bg-gradient-to-b from-amber-500/20 via-slate-900 to-slate-950 shadow-[0_0_80px_rgba(251,191,36,0.35)]"
                  : activeRank === 2
                  ? "border-slate-300 bg-gradient-to-b from-slate-300/20 via-slate-900 to-slate-950 shadow-[0_0_60px_rgba(203,213,225,0.25)]"
                  : activeRank === 3
                  ? "border-amber-600 bg-gradient-to-b from-amber-600/20 via-slate-900 to-slate-950 shadow-[0_0_60px_rgba(217,119,6,0.25)]"
                  : "border-indigo-500/40 bg-gradient-to-b from-indigo-500/15 via-slate-900 to-slate-950 shadow-xl"
              }`}
            >
              {/* Rank Header Tag */}
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 border border-white/20 mb-4">
                <Trophy className="h-4 w-4 text-amber-300" />
                <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
                  {activeRank === 1
                    ? "👑 อันดับ 1 ชนะเลิศประจำห้องเรียน"
                    : activeRank === 2
                    ? "🥈 อันดับ 2 ยอดเยี่ยม"
                    : activeRank === 3
                    ? "🥉 อันดับ 3 ยอดเยี่ยม"
                    : `อันดับที่ ${activeRank}`}
                </span>
              </div>

              {/* CARD CONTENT: UNREVEALED VS REVEALED */}
              {!isRevealed ? (
                /* ─── MYSTERY UNREVEALED CARD ─── */
                <div className="py-8 space-y-4">
                  <motion.div
                    animate={{ scale: [1, 1.08, 1], rotate: [-2, 2, -2] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    className="grid h-28 w-28 sm:h-32 sm:w-32 place-items-center rounded-full bg-gradient-to-br from-amber-400/20 via-white/5 to-transparent border-2 border-dashed border-amber-300/60 mx-auto text-5xl shadow-inner cursor-pointer"
                    onClick={handleRevealCurrent}
                  >
                    ❓
                  </motion.div>

                  <h2 className="text-xl sm:text-2xl font-black text-white">
                    ใครจะได้อันดับที่ {activeRank}?
                  </h2>
                  <p className="text-xs font-bold text-slate-400 max-w-xs mx-auto">
                    แตะที่ปุ่มด้านล่างเพื่อเปิดเผยโฉมหน้าคนเก่ง
                  </p>

                  <button
                    type="button"
                    onClick={handleRevealCurrent}
                    className="mt-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 px-8 py-3 text-sm sm:text-base font-black text-slate-950 shadow-lg shadow-amber-500/30 hover:scale-105 active:scale-95 transition cursor-pointer"
                  >
                    ✨ เปิดเผยเฉลยอันดับที่ {activeRank}
                  </button>
                </div>
              ) : (
                /* ─── REVEALED STUDENT CARD ─── */
                <motion.div
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  className="py-3 space-y-3"
                >
                  {/* Photo or 3D Avatar */}
                  <div className="relative mx-auto h-28 w-28 sm:h-32 sm:w-32 rounded-full overflow-hidden border-4 border-amber-400 shadow-[0_0_40px_rgba(251,191,36,0.5)] bg-slate-800">
                    {currentRevealStudent.photo ? (
                      <img
                        src={currentRevealStudent.photo}
                        alt={currentRevealStudent.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={getStudent3DModel({
                          number: currentRevealStudent.number,
                          avatar: currentRevealStudent.avatar,
                          name: currentRevealStudent.name,
                        }).src}
                        alt={currentRevealStudent.name}
                        className="h-full w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.src = "/students/primary-boy-1.png";
                        }}
                      />
                    )}
                  </div>

                  {/* Student Number & Name */}
                  <div>
                    <span className="rounded-full bg-slate-800 px-3 py-0.5 text-xs font-black text-amber-300 border border-slate-700 font-mono">
                      เลขที่ {currentRevealStudent.number}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black text-white mt-1.5">
                      {currentRevealStudent.name}
                    </h2>
                    {currentRevealStudent.nickname && (
                      <p className="text-xs font-bold text-amber-200/80">
                        (น้อง{currentRevealStudent.nickname})
                      </p>
                    )}
                  </div>

                  {/* Star Points Box */}
                  <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 flex items-center justify-center gap-2">
                    <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                    <span className="text-2xl sm:text-3xl font-black text-amber-300 font-mono tabular-nums">
                      {currentRevealStudent.points} ดาว
                    </span>
                  </div>

                  {/* Quick Bonus Star button */}
                  {onAwardPoints && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAwardStudent(
                          currentRevealStudent.id,
                          activeRank === 1 ? 3 : 1,
                          currentRevealStudent.name
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2 text-xs font-black shadow-md transition active:scale-95 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>มอบโบนัส +{activeRank === 1 ? 3 : 1} ดาว</span>
                    </button>
                  )}
                </motion.div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* ─── TEACHER MANUAL NAVIGATION CONTROLS (NO AUTO SLIDE!) ─── */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 z-30">
            {/* Backward button */}
            <button
              type="button"
              onClick={handlePrevRank}
              disabled={activeRank >= displayedStudents.length}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>อันดับก่อนหน้า</span>
            </button>

            {/* Advance button (Teacher controls the exact pacing!) */}
            <button
              type="button"
              onClick={() => {
                if (!isRevealed) {
                  handleRevealCurrent();
                } else {
                  handleNextRank();
                }
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-6 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              <span>
                {!isRevealed
                  ? `✨ เฉลยอันดับที่ ${activeRank}`
                  : activeRank === 1
                  ? "🏆 ดูสรุปโพเดียมเกียรติยศ ➔"
                  : `อันดับถัดไป (อันดับที่ ${activeRank - 1}) ➔`}
              </span>
            </button>

            {/* Jump straight to Podium */}
            <button
              type="button"
              onClick={() => {
                setPhase("podium");
                sound.playPop();
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span>ดูกระดานสรุป</span>
            </button>
          </div>
        </main>
      )}

      {/* ─── 4. PRINT VIEW (A4 Printable Format) ─── */}
      <div className="hidden print:block font-sans text-black p-6 bg-white">
        <div className="text-center pb-4 border-b-2 border-black">
          <h1 className="text-2xl font-black">หอเกียรติยศคนเก่ง - {classroomName}</h1>
          <p className="text-sm">สรุปอันดับคะแนนดาวความดีและผลการเรียนสะสมในชั้นเรียน</p>
        </div>
        <table className="w-full mt-4 border-collapse border border-black text-sm">
          <thead>
            <tr className="bg-gray-100 border-b border-black">
              <th className="border border-black p-2 text-center w-16">อันดับ</th>
              <th className="border border-black p-2 text-center w-16">เลขที่</th>
              <th className="border border-black p-2 text-left">ชื่อ - นามสกุล</th>
              <th className="border border-black p-2 text-center w-24">ชื่อเล่น</th>
              <th className="border border-black p-2 text-center w-28">คะแนนดาวสะสม</th>
            </tr>
          </thead>
          <tbody>
            {displayedStudents.map((st, i) => (
              <tr key={i} className="border-b border-gray-300">
                <td className="border border-black p-2 text-center font-bold">
                  {i === 0 ? "🥇 1" : i === 1 ? "🥈 2" : i === 2 ? "🥉 3" : i + 1}
                </td>
                <td className="border border-black p-2 text-center">{st.number}</td>
                <td className="border border-black p-2 font-bold">{st.name}</td>
                <td className="border border-black p-2 text-center">{st.nickname || "-"}</td>
                <td className="border border-black p-2 text-center font-bold">★ {st.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
