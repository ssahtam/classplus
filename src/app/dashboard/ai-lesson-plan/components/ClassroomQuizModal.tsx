"use client";

import React, { useState, useEffect } from "react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStoredDemoStudents } from "@/lib/demo-classroom-data";
import {
  Trophy,
  X,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Users,
  Award,
  ChevronRight,
  HelpCircle,
  Zap,
} from "lucide-react";
import type { TypedExamQuestion } from "./ExamTab";

interface ClassroomQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  questions: TypedExamQuestion[];
}

const CHOICE_COLORS = [
  { bg: "bg-rose-500 hover:bg-rose-600", text: "text-white", border: "border-rose-400", symbol: "▲", label: "ก." },
  { bg: "bg-blue-500 hover:bg-blue-600", text: "text-white", border: "border-blue-400", symbol: "◆", label: "ข." },
  { bg: "bg-amber-500 hover:bg-amber-600", text: "text-white", border: "border-amber-400", symbol: "●", label: "ค." },
  { bg: "bg-emerald-500 hover:bg-emerald-600", text: "text-white", border: "border-emerald-400", symbol: "■", label: "ง." },
];

export function ClassroomQuizModal({
  isOpen,
  onClose,
  title,
  questions,
}: ClassroomQuizModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [isAnswerRevealed, setIsAnswerRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);
  const [students, setStudents] = useState(() => getStoredDemoStudents());
  const [randomLuckyStudent, setRandomLuckyStudent] = useState<string | null>(null);
  const [isPickingStudent, setIsPickingStudent] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(30);
  const [isTimerRunning, setIsTimerRunning] = useState(true);

  const currentQ = questions[currentIndex] || questions[0];
  const choices = Array.isArray(currentQ?.choices) ? currentQ.choices : [];

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(0);
      setSelectedChoiceIdx(null);
      setIsAnswerRevealed(false);
      setScore(0);
      setIsGameOver(false);
      setRandomLuckyStudent(null);
      setTimerSeconds(30);
      setIsTimerRunning(true);
      setStudents(getStoredDemoStudents());
    }
  }, [isOpen]);

  // Countdown timer
  useEffect(() => {
    if (!isOpen || !isTimerRunning || isAnswerRevealed || isGameOver) return;
    if (timerSeconds <= 0) {
      sound.playPop();
      setIsAnswerRevealed(true);
      return;
    }

    const timer = setInterval(() => {
      setTimerSeconds((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, isTimerRunning, timerSeconds, isAnswerRevealed, isGameOver]);

  if (!isOpen || questions.length === 0) return null;

  // Handle choice select
  const handleSelectChoice = (cIdx: number) => {
    if (isAnswerRevealed) return;

    setSelectedChoiceIdx(cIdx);
    setIsAnswerRevealed(true);
    setIsTimerRunning(false);

    const letter = choices[cIdx]?.trim().slice(0, 1) || "";
    const isCorrect = currentQ.correctAnswer.includes(letter);

    if (isCorrect) {
      sound.playSuccess();
      launchConfetti();
      setScore((prev) => prev + 1);
    } else {
      sound.playPop();
    }
  };

  // Next question
  const handleNextQuestion = () => {
    sound.playPop();
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedChoiceIdx(null);
      setIsAnswerRevealed(false);
      setRandomLuckyStudent(null);
      setTimerSeconds(30);
      setIsTimerRunning(true);
    } else {
      sound.playSuccess();
      launchConfetti();
      setIsGameOver(true);
    }
  };

  // Pick lucky student
  const handlePickLuckyStudent = () => {
    if (students.length === 0) return;
    setIsPickingStudent(true);
    sound.playPop();

    let count = 0;
    const interval = setInterval(() => {
      const rand = students[Math.floor(Math.random() * students.length)];
      setRandomLuckyStudent(`${rand.name} (เลขที่ ${rand.number})`);
      count++;
      if (count > 15) {
        clearInterval(interval);
        setIsPickingStudent(false);
        sound.playSuccess();
      }
    }, 80);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-6 animate-in fade-in duration-200">
      <div className="flex h-full max-h-[92vh] w-full max-w-5xl flex-col rounded-3xl border-2 border-slate-700 bg-slate-900 text-white shadow-2xl overflow-hidden">
        {/* Top Game Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-tr from-amber-400 to-rose-500 text-white shadow-soft-sm">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 bg-rose-950/80 px-2 py-0.5 rounded-full border border-rose-800/80">
                  โหมดเกมห้องเรียนสด
                </span>
                <span className="text-xs font-black text-slate-300">
                  ข้อ {currentIndex + 1} จาก {questions.length}
                </span>
              </div>
              <h3 className="text-sm font-black text-white truncate max-w-sm sm:max-w-md">
                {title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Timer Badge */}
            <div
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black border ${
                timerSeconds <= 5
                  ? "border-rose-500 bg-rose-500/20 text-rose-300 animate-pulse"
                  : "border-slate-700 bg-slate-800 text-slate-200"
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>{timerSeconds}s</span>
            </div>

            {/* Score */}
            <div className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3.5 py-1 text-xs font-black text-amber-300">
              <Award className="h-3.5 w-3.5" />
              <span>คะแนน: {score}</span>
            </div>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Game Main Body */}
        {!isGameOver ? (
          <div className="flex flex-1 flex-col justify-between p-6 sm:p-10 overflow-y-auto">
            {/* Lucky Student Caller Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-800/60 p-3 px-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-purple-400" />
                <span className="text-xs font-bold text-slate-300">นักเรียนผู้โชคดีตอบข้อนี้:</span>
                <span className="text-xs font-black text-amber-300">
                  {randomLuckyStudent || "ยังไม่ได้สุ่ม"}
                </span>
              </div>
              <button
                type="button"
                disabled={isPickingStudent}
                onClick={handlePickLuckyStudent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-black text-white hover:bg-purple-500 active:scale-95 transition shadow-sm disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isPickingStudent ? "กำลังสุ่ม..." : "สุ่มนักเรียนตอบ"}</span>
              </button>
            </div>

            {/* Question Card */}
            <div className="my-auto py-6 text-center">
              <span className="inline-block rounded-full bg-slate-800 px-4 py-1 text-xs font-black text-slate-400 mb-3">
                คำถามข้อที่ {currentIndex + 1}
              </span>
              <h2 className="text-xl sm:text-3xl font-black text-white leading-relaxed max-w-3xl mx-auto drop-shadow-sm">
                {currentQ.questionText}
              </h2>
            </div>

            {/* 4 Choices Grid (Interactive Arena Style) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
              {choices.map((choice, cIdx) => {
                const color = CHOICE_COLORS[cIdx % CHOICE_COLORS.length];
                const letter = choice.trim().slice(0, 1);
                const isThisCorrect = currentQ.correctAnswer.includes(letter);
                const isSelected = selectedChoiceIdx === cIdx;

                let cardBg = color.bg;
                if (isAnswerRevealed) {
                  if (isThisCorrect) {
                    cardBg = "bg-emerald-600 ring-4 ring-emerald-300 scale-[1.02]";
                  } else if (isSelected && !isThisCorrect) {
                    cardBg = "bg-rose-900 opacity-60";
                  } else {
                    cardBg = "bg-slate-800 opacity-40";
                  }
                }

                return (
                  <button
                    key={cIdx}
                    type="button"
                    disabled={isAnswerRevealed}
                    onClick={() => handleSelectChoice(cIdx)}
                    className={`relative flex items-center gap-4 rounded-3xl p-5 text-left transition-all active:scale-[0.98] shadow-lg border-2 border-white/10 ${cardBg}`}
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-black/20 text-xl font-black text-white">
                      {color.symbol}
                    </span>
                    <span className="text-sm sm:text-base font-black text-white leading-snug">
                      {choice}
                    </span>

                    {isAnswerRevealed && isThisCorrect && (
                      <span className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white text-emerald-600 shrink-0 shadow-md">
                        <CheckCircle2 className="h-6 w-6 stroke-[3]" />
                      </span>
                    )}
                    {isAnswerRevealed && isSelected && !isThisCorrect && (
                      <span className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white text-rose-600 shrink-0 shadow-md">
                        <XCircle className="h-6 w-6 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Explanation & Next Bar */}
            {isAnswerRevealed && (
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-slate-700 bg-slate-800/90 p-4 animate-in slide-in-from-bottom-3 duration-200">
                <div className="text-xs text-slate-300">
                  <span className="font-black text-amber-300">💡 เฉลย: </span>
                  <span>{currentQ.explanation || `คำตอบที่ถูกต้องคือข้อ ${currentQ.correctAnswer}`}</span>
                </div>
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-2.5 text-xs font-black text-slate-950 shadow-md hover:brightness-110 active:scale-95 transition"
                >
                  <span>{currentIndex + 1 < questions.length ? "ข้อถัดไป" : "สรุปผลคะแนน"}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Game Over Podium */
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center animate-in zoom-in-95 duration-200">
            <span className="grid h-24 w-24 place-items-center rounded-3xl bg-gradient-to-tr from-amber-400 to-yellow-500 text-slate-950 shadow-xl mb-4 animate-bounce">
              <Trophy className="h-14 w-14" />
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-white">
              จบกิจกรรมตอบคำถามแล้ว! 🎉
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              คะแนนรวมของชั้นเรียน:{" "}
              <span className="font-black text-amber-400 text-lg">
                {score} / {questions.length} ข้อ
              </span>
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setCurrentIndex(0);
                  setSelectedChoiceIdx(null);
                  setIsAnswerRevealed(false);
                  setScore(0);
                  setIsGameOver(false);
                  setTimerSeconds(30);
                  setIsTimerRunning(true);
                  sound.playPop();
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-5 py-3 text-xs font-black text-white hover:bg-slate-700 transition"
              >
                <RotateCcw className="h-4 w-4" />
                <span>เล่นใหม่อีกครั้ง</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 text-xs font-black text-white shadow-md hover:brightness-105 transition"
              >
                <span>กลับสู่หน้าแผนการสอน</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
