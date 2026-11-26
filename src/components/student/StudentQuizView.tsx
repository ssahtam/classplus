"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  Sparkles,
  Flame,
  ArrowRight,
  RotateCcw,
  Award,
  Crown,
  Trophy,
  Volume2,
  VolumeX,
  Palette,
  Eye,
  LogOut,
} from "lucide-react";
import { studentSound } from "./student-sound";
import { StudentMascotModal } from "./StudentMascotModal";
import type { QuizQuestion, QuizOption, StudentSession } from "./student.types";
import { launchConfetti } from "@/lib/confetti";
import {
  subscribeToLiveQuiz,
  subscribeToQuizPhase,
  broadcastStudentAnswer,
  broadcastStudentJoinedLobby,
  type BroadcastQuizPayload,
  type BroadcastQuizPhase,
} from "@/lib/classroom-broadcast";
import {
  computeArenaSpeedScore,
  computeArenaStreakBonus,
} from "@/lib/live-quiz-store";

interface StudentQuizViewProps {
  onScoreAwarded: (pts: number) => void;
  onIncrementStreak: () => void;
  onResetStreak: () => void;
  currentStreak: number;
  session?: StudentSession;
  onLeaveClassroom?: () => void;
  onExitQuizMode?: () => void;
}

const SAMPLE_QUESTIONS: QuizQuestion[] = [
  {
    id: "q-1",
    title: "หุ่นยนต์ต้องการเดินไปข้างหน้า 4 ช่อง คำสั่งใดเขียนแบบวนซ้ำ (Loop) ได้ถูกต้องที่สุด?",
    category: "วิทยาการคำนวณ • การวนซ้ำ",
    timeLimit: 20,
    options: [
      { key: "A", text: "ทำซ้ำ 4 รอบ: เดินหน้า 1 ก้าว" },
      { key: "B", text: "เดินหน้า 1 ก้าว แล้วหยุด" },
      { key: "C", text: "หมุนซ้าย 4 รอบ" },
      { key: "D", text: "ทำซ้ำไม่มีที่สิ้นสุด: หยุดรอ" },
    ],
    correctKey: "A",
    explanation: "การใช้ Loop 'ทำซ้ำ 4 รอบ' ช่วยลดความยาวของโค้ดแทนการสั่งเดินหน้า 4 บรรทัดติดกัน!",
    pointsAwarded: 1000,
  },
  {
    id: "q-2",
    title: "สัญลักษณ์ผังงาน (Flowchart) รูป 'สี่เหลี่ยมขนมเปียกปูน' หมายถึงข้อใด?",
    category: "อัลกอริทึม • สัญลักษณ์ผังงาน",
    timeLimit: 20,
    options: [
      { key: "A", text: "จุดเริ่มต้นหรือสิ้นสุด (Start/End)" },
      { key: "B", text: "การตัดสินใจหรือเงื่อนไข (Decision)" },
      { key: "C", text: "การประมวลผลคำนวณ (Process)" },
      { key: "D", text: "การรับข้อมูลจากแป้นพิมพ์ (Input)" },
    ],
    correctKey: "B",
    explanation: "สัญลักษณ์รูปข้าวหลามตัดหรือขนมเปียกปูนใช้สำหรับการตรวจสอบเงื่อนไข เช่น ใช่หรือไม่ใช่!",
    pointsAwarded: 1000,
  },
];

export const StudentQuizView: React.FC<StudentQuizViewProps> = ({
  onScoreAwarded,
  onIncrementStreak,
  onResetStreak,
  currentStreak,
  session,
  onLeaveClassroom,
  onExitQuizMode,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedKey, setSelectedKey] = useState<"A" | "B" | "C" | "D" | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [timeLeft, setTimeLeft] = useState(20);
  const [isTimeOut, setIsTimeOut] = useState(false);
  const [isOfflineStarted, setIsOfflineStarted] = useState(false);
  const [liveQuiz, setLiveQuiz] = useState<BroadcastQuizPayload | null>(null);
  const [syncedPhase, setSyncedPhase] = useState<BroadcastQuizPhase | null>(null);
  const [lastSubmittedAnswer, setLastSubmittedAnswer] = useState<"A" | "B" | "C" | "D" | null>(null);
  const [isMascotModalOpen, setIsMascotModalOpen] = useState(false);
  const [earnedScoreInfo, setEarnedScoreInfo] = useState<{
    speedScore: number;
    streakBonus: number;
    totalEarned: number;
    responseTimeSec: string;
  } | null>(null);

  const questionStartTimeRef = useRef<number>(Date.now());
  const isJoinedWithPin = Boolean(session?.roomPin);
  const isHostQuestionActive =
    syncedPhase?.phase === "question" || Boolean(liveQuiz);

  // Send lobby join notification & listen to broadcast
  useEffect(() => {
    if (session?.roomPin && session.studentName) {
      broadcastStudentJoinedLobby(
        {
          studentId: session.studentId,
          studentName: session.studentName,
          studentNumber: session.studentNumber,
          avatar: session.studentAvatar,
          timestamp: Date.now(),
          roomPin: session.roomPin,
        },
        session.roomPin
      );
    }

    const unsubQuiz = subscribeToLiveQuiz((payload: BroadcastQuizPayload) => {
      setLiveQuiz(payload);
      setSelectedKey(null);
      setHasAnswered(false);
      setIsTimeOut(false);
      setLastSubmittedAnswer(null);
      setTimeLeft(payload.timeLimitSeconds);
      questionStartTimeRef.current = Date.now();
      studentSound.playAlarm();
    }, session?.roomPin);

    const unsubPhase = subscribeToQuizPhase((phaseData: BroadcastQuizPhase) => {
      setSyncedPhase(phaseData);
      if (phaseData.phase === "question") {
        setSelectedKey(null);
        setHasAnswered(false);
        setIsTimeOut(false);
        setLastSubmittedAnswer(null);
        setEarnedScoreInfo(null);
        if (phaseData.timeLimit) {
          setTimeLeft(phaseData.timeLimit);
        }
        questionStartTimeRef.current = Date.now();
        studentSound.playAlarm();
      } else if (phaseData.phase === "reveal") {
        setHasAnswered(true);
      } else if (phaseData.phase === "podium") {
        launchConfetti();
        studentSound.playMilestoneUnlock();
      }
    }, session?.roomPin);

    return () => {
      unsubQuiz();
      unsubPhase();
    };
  }, [
    session?.roomPin,
    session?.studentId,
    session?.studentName,
    session?.studentNumber,
    session?.studentAvatar,
  ]);

  // Compute active question
  const activeQuestion: QuizQuestion = liveQuiz
    ? {
        id: liveQuiz.questionId,
        title: liveQuiz.questionText,
        category: liveQuiz.category || "⚡ คำถามสดจากครู (LIVE)",
        timeLimit: liveQuiz.timeLimitSeconds,
        options: liveQuiz.options,
        correctKey: liveQuiz.correctKey,
        explanation: `คำตอบที่ถูกต้องคือข้อ ${liveQuiz.correctKey}!`,
        pointsAwarded: liveQuiz.points,
      }
    : SAMPLE_QUESTIONS[currentIdx];

  // Countdown timer
  useEffect(() => {
    if (isJoinedWithPin && !isHostQuestionActive) return;
    if (!isJoinedWithPin && !isOfflineStarted) return;
    if (hasAnswered || isTimeOut) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [hasAnswered, isTimeOut, activeQuestion.id, isJoinedWithPin, isHostQuestionActive, isOfflineStarted]);

  // Handle timeout
  useEffect(() => {
    if (isJoinedWithPin && !isHostQuestionActive) return;
    if (!isJoinedWithPin && !isOfflineStarted) return;
    if (timeLeft === 0 && !hasAnswered && !isTimeOut) {
      setIsTimeOut(true);
      setHasAnswered(true);
      studentSound.playAlarm();
      onResetStreak();
    }
  }, [timeLeft, hasAnswered, isTimeOut, onResetStreak, isJoinedWithPin, isHostQuestionActive, isOfflineStarted]);

  // Handle Option Click
  const handleSelectOption = (key: "A" | "B" | "C" | "D") => {
    if (hasAnswered) return;

    // Mobile tactile vibration
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate([40, 30, 40]);
      } catch {}
    }

    const responseTimeMs = Math.max(150, Date.now() - questionStartTimeRef.current);
    setSelectedKey(key);
    setLastSubmittedAnswer(key);
    setHasAnswered(true);

    const isCorrect = key === activeQuestion.correctKey;
    const responseTimeSec = (responseTimeMs / 1000).toFixed(1);

    // Speed Score Calculation
    const timeLimitSec = activeQuestion.timeLimit || 20;
    const maxPts = activeQuestion.pointsAwarded || 1000;
    const speedScore = isCorrect
      ? computeArenaSpeedScore(responseTimeMs, timeLimitSec, maxPts)
      : 0;
    const nextStreak = isCorrect ? currentStreak + 1 : 0;
    const streakBonus = isCorrect ? computeArenaStreakBonus(nextStreak) : 0;
    const totalEarned = isCorrect ? speedScore + streakBonus : 0;

    setEarnedScoreInfo({
      speedScore,
      streakBonus,
      totalEarned,
      responseTimeSec,
    });

    // Broadcast answer to teacher dashboard
    if (session) {
      broadcastStudentAnswer(
        {
          studentId: session.studentId,
          studentName: session.studentName,
          studentNumber: session.studentNumber,
          answerKey: key,
          isCorrect,
          responseTimeMs,
          timestamp: Date.now(),
          roomPin: session.roomPin,
        },
        session.roomPin
      );
    }

    if (isCorrect) {
      studentSound.playCorrect();
      launchConfetti();
      onScoreAwarded(totalEarned);
      onIncrementStreak();
    } else {
      studentSound.playWrong();
      onResetStreak();
    }
  };

  const myPlayerEntry = useMemo(() => {
    if (!syncedPhase?.leaderboard || !session) return null;
    return (
      syncedPhase.leaderboard.find((p) => p.studentId === session.studentId) || null
    );
  }, [syncedPhase, session]);

  const isCurrentCorrect = selectedKey === activeQuestion.correctKey;

  // Visual helper for 2 tiles vs 4 tiles
  const getChoiceVisual = (opt: { key: string; text?: string }, totalOptions: number) => {
    if (totalOptions === 2) {
      const isTrue =
        opt.text?.includes("จริง") ||
        opt.text?.toLowerCase().includes("true") ||
        opt.key === "A";

      if (isTrue) {
        return {
          shape: "◆",
          label: "จริง (True)",
          bgGradient: "bg-gradient-to-b from-blue-500 via-blue-600 to-blue-700",
          border: "border-b-8 border-blue-900 active:border-b-2",
          shadow: "shadow-[0_8px_0_0_#1e3a8a,0_12px_24px_rgba(59,130,246,0.4)]",
          color: "blue",
        };
      }
      return {
        shape: "▲",
        label: "เท็จ (False)",
        bgGradient: "bg-gradient-to-b from-red-500 via-red-600 to-red-700",
        border: "border-b-8 border-red-950 active:border-b-2",
        shadow: "shadow-[0_8px_0_0_#450a0a,0_12px_24px_rgba(239,68,68,0.4)]",
        color: "red",
      };
    }

    switch (opt.key) {
      case "A":
        return {
          shape: "▲",
          label: opt.text || "A",
          bgGradient: "bg-gradient-to-b from-red-500 via-red-600 to-red-700",
          border: "border-b-8 border-red-950 active:border-b-2",
          shadow: "shadow-[0_8px_0_0_#450a0a,0_12px_24px_rgba(239,68,68,0.4)]",
          color: "red",
        };
      case "B":
        return {
          shape: "◆",
          label: opt.text || "B",
          bgGradient: "bg-gradient-to-b from-blue-500 via-blue-600 to-blue-700",
          border: "border-b-8 border-blue-950 active:border-b-2",
          shadow: "shadow-[0_8px_0_0_#172554,0_12px_24px_rgba(59,130,246,0.4)]",
          color: "blue",
        };
      case "C":
        return {
          shape: "●",
          label: opt.text || "C",
          bgGradient: "bg-gradient-to-b from-amber-400 via-amber-500 to-amber-600",
          border: "border-b-8 border-amber-900 active:border-b-2",
          shadow: "shadow-[0_8px_0_0_#78350f,0_12px_24px_rgba(245,158,11,0.4)]",
          color: "yellow",
        };
      case "D":
      default:
        return {
          shape: "■",
          label: opt.text || "D",
          bgGradient: "bg-gradient-to-b from-emerald-500 via-emerald-600 to-emerald-700",
          border: "border-b-8 border-emerald-950 active:border-b-2",
          shadow: "shadow-[0_8px_0_0_#064e3b,0_12px_24px_rgba(16,185,129,0.4)]",
          color: "green",
        };
    }
  };

  // ═════════════════════════════════════════════════════════════════════
  // TOP MINIMAL LIVE STATUS BAR (IMMERSIVE HUD)
  // ═════════════════════════════════════════════════════════════════════
  const renderLiveHud = () => (
    <header className="w-full px-3 sm:px-6 py-2.5 bg-[#18073b]/90 border-b border-purple-500/20 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
      {/* Student Profile Pill */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setIsMascotModalOpen(true)}
          className="group relative w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-white/10 hover:bg-white/20 p-1 border-2 border-amber-400 shadow-md transition cursor-pointer overflow-hidden grid place-items-center"
          title="แตะเพื่อเปลี่ยนมาสคอตคู่หู"
        >
          <img
            src={session?.studentAvatar || "/mascots/clay-robot.jpg"}
            alt="Mascot"
            className="w-full h-full object-contain rounded-xl group-hover:scale-110 transition-transform"
          />
        </button>

        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-xs sm:text-sm font-black text-white">
              {session?.studentName || "ผู้เล่น"}
            </span>
            <span className="text-[10px] font-bold text-amber-300">
              #{session?.studentNumber || 1}
            </span>
          </div>
          <span className="text-[10px] text-purple-300 font-mono">
            PIN: {session?.roomPin || "5829"}
          </span>
        </div>
      </div>

      {/* Center Streak or Status */}
      <div className="flex items-center gap-2">
        {currentStreak > 1 && (
          <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/30 border border-rose-400 text-rose-300 text-xs font-black animate-pulse">
            <Flame className="w-3.5 h-3.5 fill-rose-500" />
            <span>x{currentStreak} คอมโบไฟ!</span>
          </div>
        )}
      </div>

      {/* Right Score & Actions */}
      <div className="flex items-center gap-2">
        <div className="px-3 py-1 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-black font-mono">
          🏆 {myPlayerEntry?.score.toLocaleString() || 0} แต้ม
        </div>

        {onLeaveClassroom ? (
          <button
            type="button"
            onClick={onLeaveClassroom}
            className="px-2.5 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 hover:text-white text-xs font-bold transition cursor-pointer border border-rose-400/30"
            title="ออกจากห้องแข่งขัน"
          >
            ออก
          </button>
        ) : onExitQuizMode ? (
          <button
            type="button"
            onClick={onExitQuizMode}
            className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white text-xs font-bold transition cursor-pointer border border-white/10"
            title="กลับไปหน้าหลัก"
          >
            ออก
          </button>
        ) : null}
      </div>
    </header>
  );

  // ═════════════════════════════════════════════════════════════════════
  // 1. LIVE LOBBY SCREEN (FULL VIEWPORT IMMERSION)
  // ═════════════════════════════════════════════════════════════════════
  if (isJoinedWithPin) {
    const isSpecialHostPhase =
      syncedPhase?.phase === "countdown" ||
      syncedPhase?.phase === "question" ||
      syncedPhase?.phase === "reveal" ||
      syncedPhase?.phase === "leaderboard" ||
      syncedPhase?.phase === "podium" ||
      Boolean(liveQuiz);

    if (!isSpecialHostPhase || syncedPhase?.phase === "lobby") {
      return (
        <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-gradient-to-b from-[#180738] via-[#12052b] to-[#090217] text-white flex flex-col justify-between overflow-hidden select-none">
          {renderLiveHud()}

          {/* Ambient Lighting Glows */}
          <div className="pointer-events-none absolute inset-0 z-0">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-purple-600/20 blur-3xl animate-pulse" />
            <div className="absolute bottom-10 left-10 w-72 h-72 rounded-full bg-amber-400/15 blur-3xl" />
            <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-pink-500/15 blur-3xl" />
          </div>

          {/* Center Mascot & Lobby Greeting Canvas */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6 text-center max-w-xl mx-auto w-full space-y-5">
            {/* 3D Mascot Character Stage */}
            <div className="relative">
              <motion.div
                initial={{ scale: 0.8, y: 15 }}
                animate={{ scale: [1, 1.05, 1], y: [0, -6, 0] }}
                transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl bg-gradient-to-tr from-white/10 to-white/5 border-4 border-amber-400/90 shadow-[0_15px_45px_rgba(251,191,36,0.4)] p-3 backdrop-blur-md relative overflow-hidden grid place-items-center"
              >
                <img
                  src={session?.studentAvatar || "/mascots/clay-robot.jpg"}
                  alt="Student Mascot"
                  className="w-full h-full object-contain drop-shadow-xl rounded-2xl"
                />
              </motion.div>

              {/* Floating Geometric Symbols */}
              <span className="absolute -top-3 -left-3 text-2xl text-red-400 animate-bounce">▲</span>
              <span className="absolute -top-3 -right-3 text-2xl text-blue-400 animate-bounce delay-100">◆</span>
              <span className="absolute -bottom-3 -left-3 text-2xl text-amber-400 animate-bounce delay-200">●</span>
              <span className="absolute -bottom-3 -right-3 text-2xl text-emerald-400 animate-bounce delay-300">■</span>
            </div>

            {/* In Room Badge & Name */}
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-emerald-500/30 border border-emerald-400 px-3.5 py-1 text-xs font-black text-emerald-300 shadow-sm">
                ✓ คุณอยู่ในห้องแล้ว! (YOU&apos;RE IN!)
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight pt-1">
                {session?.studentName}
              </h2>
              <p className="text-xs text-amber-300 font-bold">
                เลขที่ #{session?.studentNumber || 1} • รหัสห้อง PIN: <strong className="font-mono text-white text-base tracking-widest">{session?.roomPin}</strong>
              </p>
            </div>

            {/* Mascot Customizer Button */}
            <button
              type="button"
              onClick={() => {
              studentSound.playTap();
              setIsMascotModalOpen(true);
            }}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:brightness-110 active:scale-95 text-white font-black text-xs shadow-lg transition cursor-pointer flex items-center gap-2 border border-purple-400/50"
            >
              <Palette className="w-4 h-4 text-amber-300" />
              <span>แต่งตัว / เปลี่ยนมาสคอตคู่หู 🎨</span>
            </button>

            {/* Instructions Prompt */}
            <div className="rounded-2xl bg-white/10 border border-white/15 p-4 text-xs font-bold text-slate-200 space-y-1.5 backdrop-blur-md w-full max-w-md">
              <p className="text-amber-300 font-black text-sm flex items-center justify-center gap-1.5 animate-pulse">
                <Eye className="w-4 h-4" />
                <span>มองที่จอใหญ่โปรเจกเตอร์ของคุณครู</span>
              </p>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                เห็นชื่อของคุณขึ้นบนจอโปรเจกเตอร์แล้วใช่ไหม? เมื่อคุณครูกดเริ่มเกม ปุ่มคำตอบ 4 สีจะปรากฏขึ้นบนจอนี้ทันที!
              </p>
            </div>
          </main>

          {/* Footer Bar */}
          <footer className="p-3 text-center text-[11px] text-white/50 border-t border-white/10">
            ระบบเกมแข่งขันตอบสด Class+ Live Arena • รองรับทุกอุปกรณ์ 100%
          </footer>

          <StudentMascotModal
            isOpen={isMascotModalOpen}
            currentAvatar={session?.studentAvatar || "/mascots/clay-robot.jpg"}
            onSelectMascot={(newAvatar) => {
              if (session) {
                session.studentAvatar = newAvatar;
                // Re-announce with updated avatar
                broadcastStudentJoinedLobby(
                  {
                    studentId: session.studentId,
                    studentName: session.studentName,
                    studentNumber: session.studentNumber,
                    avatar: newAvatar,
                    timestamp: Date.now(),
                    roomPin: session.roomPin,
                  },
                  session.roomPin
                );
              }
            }}
            onClose={() => setIsMascotModalOpen(false)}
          />
        </div>
      );
    }
  }

  // ═════════════════════════════════════════════════════════════════════
  // 2. COUNTDOWN PHASE (TENSION BUILDER)
  // ═════════════════════════════════════════════════════════════════════
  if (syncedPhase?.phase === "countdown") {
    return (
      <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-gradient-to-b from-[#1a0538] via-[#100325] to-[#080114] text-white flex flex-col justify-between overflow-hidden select-none">
        {renderLiveHud()}

        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-5">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: [1, 1.2, 1], opacity: 1 }}
            transition={{ repeat: Infinity, duration: 1 }}
            className="w-28 h-28 rounded-full bg-gradient-to-tr from-amber-400 to-rose-500 grid place-items-center text-6xl shadow-[0_0_50px_rgba(244,63,94,0.8)]"
          >
            ⚡
          </motion.div>

          <div className="space-y-1.5">
            <h3 className="text-3xl font-black text-white">เตรียมตัวตอบคำถาม!</h3>
            <p className="text-base font-black text-amber-300">
              ข้อที่ {(syncedPhase.questionIndex || 0) + 1} จาก {syncedPhase.totalQuestions || 5}
            </p>
            <p className="text-xs text-purple-300 font-bold animate-pulse">
              📺 มองโจทย์ที่จอใหญ่ของครู...
            </p>
          </div>
        </main>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // 3. REVEAL / SCORE FEEDBACK PHASE
  // ═════════════════════════════════════════════════════════════════════
  if (syncedPhase?.phase === "reveal" && hasAnswered) {
    return (
      <div
        className={`fixed inset-0 z-50 w-full h-[100dvh] flex flex-col justify-between overflow-hidden select-none transition-colors duration-500 ${
          isCurrentCorrect
            ? "bg-gradient-to-b from-emerald-950 via-[#064e3b] to-[#022c22]"
            : "bg-gradient-to-b from-rose-950 via-[#4c0519] to-[#1c0209]"
        }`}
      >
        {renderLiveHud()}

        <main className="flex-1 flex flex-col items-center justify-center p-5 sm:p-8 text-center max-w-md mx-auto w-full space-y-5">
          <motion.div
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl grid place-items-center text-6xl shadow-2xl border-4 ${
              isCurrentCorrect
                ? "bg-emerald-500 border-emerald-300 shadow-emerald-500/50"
                : "bg-rose-600 border-rose-400 shadow-rose-600/50"
            }`}
          >
            {isCurrentCorrect ? "🎉" : "💪"}
          </motion.div>

          <div className="space-y-1">
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {isCurrentCorrect ? "ถูกต้อง! ยอดเยี่ยมมาก" : "ยังไม่ถูกนะ สู้ใหม่!"}
            </h2>
            <p className="text-xs text-white/80 font-bold">
              {isCurrentCorrect
                ? "คุณตอบคำถามได้ถูกต้อง รวดเร็วและแม่นยำ"
                : "ไม่เป็นไร! ข้อถัดไปแตะให้ไวและตั้งสติใหม่"}
            </p>
          </div>

          {/* Points Breakdown Card */}
          {isCurrentCorrect && earnedScoreInfo && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full rounded-2xl bg-white/15 border border-white/25 p-4 backdrop-blur-md space-y-2 text-white"
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-white/80">⚡ ความเร็วในการตอบ ({earnedScoreInfo.responseTimeSec}s):</span>
                <span className="font-mono font-black text-emerald-300">
                  +{earnedScoreInfo.speedScore} แต้ม
                </span>
              </div>

              {earnedScoreInfo.streakBonus > 0 && (
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-amber-300 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 fill-amber-300" />
                    <span>คอมโบโบนัส x{currentStreak}:</span>
                  </span>
                  <span className="font-mono font-black text-amber-300">
                    +{earnedScoreInfo.streakBonus} แต้ม
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-white/20 flex items-center justify-between font-black text-base">
                <span>คะแนนที่ได้รับข้อนี้:</span>
                <span className="font-mono text-xl text-amber-400">
                  +{earnedScoreInfo.totalEarned} แต้ม
                </span>
              </div>
            </motion.div>
          )}

          <p className="text-xs text-white/60 font-bold animate-pulse">
            รอคุณครูสรุปคะแนนและเปิดกระดานผู้นำ... 📺
          </p>
        </main>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // 4. LEADERBOARD RANKING PHASE
  // ═════════════════════════════════════════════════════════════════════
  if (syncedPhase?.phase === "leaderboard") {
    const myRank = myPlayerEntry?.rank || 1;
    const rankGain = myPlayerEntry?.rankChange || 0;

    return (
      <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-gradient-to-b from-[#1b083d] via-[#110427] to-[#080214] text-white flex flex-col justify-between overflow-hidden select-none">
        {renderLiveHud()}

        <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 text-center max-w-md mx-auto w-full space-y-4">
          <div className="w-20 h-20 rounded-3xl bg-amber-400 text-slate-950 grid place-items-center text-4xl shadow-xl ring-4 ring-amber-300/40">
            {myRank === 1 ? "👑" : myRank === 2 ? "🥈" : myRank === 3 ? "🥉" : "🎯"}
          </div>

          <div className="space-y-1">
            <span className="rounded-full bg-amber-400/20 border border-amber-400/40 px-3.5 py-1 text-xs font-black text-amber-300">
              อันดับของคุณในห้องเรียน
            </span>
            <h2 className="text-3xl font-black text-white pt-1">
              อันดับที่ <span className="text-amber-400 font-mono text-4xl">#{myRank}</span>
            </h2>
            <p className="text-xs text-white/70">
              จากผู้เล่นทั้งหมด {syncedPhase.leaderboard?.length || 1} คน
            </p>
          </div>

          {rankGain > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 border border-emerald-400 text-emerald-300 text-xs font-black">
              <span>🚀 ไต่อันดับขึ้นมา +{rankGain} ตำแหน่ง!</span>
            </div>
          )}

          <div className="w-full rounded-2xl bg-white/10 border border-white/20 p-4 backdrop-blur-md text-xs space-y-1.5">
            <p className="text-white/70">คะแนนรวมสะสมขณะนี้:</p>
            <p className="text-2xl font-black text-amber-400 font-mono">
              {myPlayerEntry?.score.toLocaleString() || 0} แต้ม
            </p>
          </div>

          <p className="text-xs text-white/50 font-bold animate-pulse">
            รอคุณครูปล่อยคำถามข้อถัดไป... 📺
          </p>
        </main>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // 5. PODIUM FINAL CELEBRATION
  // ═════════════════════════════════════════════════════════════════════
  if (syncedPhase?.phase === "podium") {
    const myRank = myPlayerEntry?.rank || 1;
    const isTop3 = myRank <= 3;

    return (
      <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-gradient-to-b from-[#25084a] via-[#15042c] to-[#0a0217] text-white flex flex-col justify-between overflow-hidden select-none">
        {renderLiveHud()}

        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto w-full space-y-5">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="w-28 h-28 rounded-3xl bg-gradient-to-tr from-amber-400 to-rose-500 grid place-items-center text-6xl shadow-[0_0_50px_rgba(251,191,36,0.7)]"
          >
            {myRank === 1 ? "👑" : myRank === 2 ? "🥈" : myRank === 3 ? "🥉" : "🎉"}
          </motion.div>

          <div className="space-y-1">
            <span className="rounded-full bg-amber-400/20 border border-amber-400 px-3.5 py-1 text-xs font-black text-amber-300">
              การแข่งขันสิ้นสุดลงแล้ว!
            </span>
            <h2 className="text-3xl font-black text-white pt-1">
              {isTop3 ? "🎉 ยินดีด้วย คุณติดโพเดียม!" : "เก่งมาก ยอดเยี่ยมที่สุด!"}
            </h2>
            <p className="text-sm font-black text-amber-300 font-mono">
              คุณจบในอันดับที่ #{myRank} ของห้องเรียน
            </p>
          </div>

          <div className="w-full rounded-2xl bg-white/10 border border-white/20 p-5 text-center space-y-1 backdrop-blur-md">
            <p className="text-xs text-white/70">คะแนนรวมทั้งหมด:</p>
            <p className="text-3xl font-black text-amber-400 font-mono">
              {myPlayerEntry?.score.toLocaleString() || 0} แต้ม
            </p>
            <p className="text-[11px] text-emerald-300 pt-1 font-bold">
              ✓ บันทึกคะแนนเข้าสมุด ปพ.5 เรียบร้อยแล้ว
            </p>
          </div>
        </main>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // 6. QUESTION ACTIVE PHASE: ONLY 4 GIANT COLOR TILES (OR 2 TILES)
  // ═════════════════════════════════════════════════════════════════════
  const totalOptions = activeQuestion.options.length;

  return (
    <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-[#120427] text-white flex flex-col justify-between overflow-hidden select-none">
      {renderLiveHud()}

      {/* Answer Status Sub-bar */}
      <div className="px-3 sm:px-6 py-2 bg-[#1b083b] border-b border-white/10 flex items-center justify-between text-xs shrink-0 z-10">
        {!hasAnswered ? (
          <div className="flex items-center gap-2">
            <span className="text-base animate-pulse">👀</span>
            <span className="font-black text-amber-300">
              มองโจทย์บนจอครู แล้วแตะสีที่ถูกต้อง!
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-emerald-300 font-black">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>คำตอบถูกส่งแล้ว: ตัวเลือก {lastSubmittedAnswer || selectedKey}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 font-mono font-black bg-white/10 px-2.5 py-0.5 rounded-lg text-white">
          <Clock className="w-3.5 h-3.5 text-amber-300" />
          <span>{timeLeft}s</span>
        </div>
      </div>

      {/* Main Touch Controller: 4 Huge Tiles (or 2 Huge Tiles) Filling Viewport */}
      <main className="flex-1 w-full p-2 sm:p-4 grid gap-2.5 sm:gap-4 overflow-hidden">
        {/* If Answered: Show Full Screen Waiting Glow instead of active buttons */}
        {hasAnswered && !syncedPhase?.phase ? (
          <div className="flex-1 rounded-3xl bg-white/10 border-2 border-white/20 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-24 h-24 rounded-3xl bg-amber-400/20 border-2 border-amber-400 grid place-items-center text-5xl shadow-xl animate-bounce-subtle">
              ⏳
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black text-white">คำตอบถูกบันทึกแล้ว!</h3>
              <p className="text-xs text-amber-300 font-bold">
                ตัวเลือก {lastSubmittedAnswer || selectedKey} • กำลังรอเพื่อนๆ ตอบและรอคุณครูเฉลย...
              </p>
            </div>
          </div>
        ) : (
          <div
            className={`w-full h-full grid ${
              totalOptions === 2
                ? "grid-cols-1 grid-rows-2"
                : "grid-cols-2 grid-rows-2"
            } gap-2.5 sm:gap-4 flex-1`}
          >
            {activeQuestion.options.map((opt) => {
              const visual = getChoiceVisual(opt, totalOptions);
              const isSelected = (lastSubmittedAnswer || selectedKey) === opt.key;

              return (
                <motion.button
                  key={opt.key}
                  type="button"
                  disabled={hasAnswered}
                  whileTap={!hasAnswered ? { scale: 0.94 } : {}}
                  onClick={() => handleSelectOption(opt.key)}
                  className={`relative w-full h-full rounded-2xl sm:rounded-3xl p-4 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                    visual.bgGradient
                  } ${visual.border} ${visual.shadow} ${
                    isSelected
                      ? "ring-4 ring-white shadow-2xl scale-[1.01]"
                      : hasAnswered
                      ? "opacity-40"
                      : "hover:brightness-105 active:scale-95"
                  }`}
                >
                  {/* Giant Central Geometric Shape */}
                  <span
                    className={`${
                      totalOptions === 2
                        ? "text-7xl sm:text-8xl"
                        : "text-6xl sm:text-7xl md:text-8xl"
                    } font-black drop-shadow-md text-white`}
                  >
                    {visual.shape}
                  </span>

                  {/* Label (True/False text for 2 options, or letter badge for 4 options) */}
                  {totalOptions === 2 ? (
                    <span className="text-2xl sm:text-3xl font-black tracking-wide text-white drop-shadow-sm">
                      {visual.label}
                    </span>
                  ) : (
                    <span className="text-xs sm:text-sm font-black bg-black/30 px-3 py-1 rounded-full uppercase tracking-wider text-white">
                      {opt.key}
                    </span>
                  )}

                  {/* Selected checkmark badge */}
                  {isSelected && (
                    <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white text-slate-950 grid place-items-center shadow-lg font-black text-sm">
                      ✓
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
