"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Sparkles,
  Zap,
  Play,
  RotateCcw,
  CheckCircle2,
  Clock,
  BookOpen,
  ArrowRight,
  Flame,
  Check,
  Gamepad2,
  Save,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import type { QuizSet, QuizQuestion } from "@/lib/puffyquiz/quizSets";
import { useRouter } from "next/navigation";

interface QuickAIQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectQuizSet?: (set: QuizSet) => void;
  defaultGrade?: string;
}

const QUICK_TOPIC_PRESETS = [
  { label: "🧮 คณิต ป.4 เศษส่วน & บวกลบ", topic: "คณิตศาสตร์ ป.4 การบวกลบเศษส่วนและทศนิยม" },
  { label: "🇬🇧 อังกฤษ ป.5 Daily Vocab", topic: "ภาษาอังกฤษ ป.5 คำศัพท์เกี่ยวกับสัตว์ ผลไม้ และกิจกรรมประจำวัน" },
  { label: "🔬 วิทย์ ป.6 ห่วงโซ่อาหาร & พลังงาน", topic: "วิทยาศาสตร์ ป.6 สิ่งมีชีวิตและห่วงโซ่อาหาร พลังงานในระบบนิเวศ" },
  { label: "🇹🇭 ภาษาไทย ป.3 มาตราตัวสะกด", topic: "ภาษาไทย ป.3 มาตราตัวสะกด 8 มาตราและคำพ้องรูปพ้องเสียง" },
  { label: "🌌 ดาราศาสตร์ ระบบสุริยะ", topic: "วิทยาศาสตร์ ดาราศาสตร์และดาวเคราะห์ในระบบสุริยะ" },
  { label: "⚡ คิดเลขเร็ว Speed Math", topic: "คณิตศาสตร์ คิดเลขเร็ว บวกลบคูณหารระคน" },
];

export function QuickAIQuizModal({
  isOpen,
  onClose,
  onSelectQuizSet,
  defaultGrade = "ป.4",
}: QuickAIQuizModalProps) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [isGenerating, setIsGenerating] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [generatedSet, setGeneratedSet] = useState<QuizSet | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isGenerating && countdown > 1) {
      timer = setTimeout(() => {
        setCountdown((prev) => prev - 1);
      }, 950);
    }
    return () => clearTimeout(timer);
  }, [isGenerating, countdown]);

  if (!isOpen) return null;

  const handleGenerate = async (customTopic?: string) => {
    const targetTopic = (customTopic || topic).trim();
    if (!targetTopic) {
      sound.playError();
      setErrorMessage("กรุณาพิมพ์หัวข้อหรือเลือกแท็กตัวอย่างด้านล่าง");
      return;
    }

    setErrorMessage(null);
    setIsGenerating(true);
    setCountdown(5);
    setGeneratedSet(null);
    setSaveSuccess(false);
    sound.playPop();

    try {
      const res = await fetch("/api/ai/quick-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: targetTopic,
          count: questionCount,
          gradeLevel: defaultGrade,
        }),
      });

      if (!res.ok) {
        throw new Error("ระบบ AI ขัดข้องชั่วคราว");
      }

      const data = await res.json();
      if (data?.quizSet) {
        setGeneratedSet(data.quizSet);
        sound.playWin();
        launchConfetti();

        // บันทึกลง LocalStorage อัตโนมัติเพื่อให้เกมทุกเกมในระบบเห็นโจทย์ชุดนี้ทันที
        try {
          const STORAGE_KEY = "puffy_custom_quiz_sets_v1";
          const saved = localStorage.getItem(STORAGE_KEY);
          const currentList: QuizSet[] = saved ? JSON.parse(saved) : [];
          const updated = [data.quizSet, ...currentList.filter((s) => s.id !== data.quizSet.id)];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          /* ignore storage quota */
        }
      } else {
        throw new Error("ไม่สามารถสร้างชุดข้อสอบได้ กรุณาลองใหม่");
      }
    } catch (err: any) {
      sound.playError();
      setErrorMessage(err?.message || "เกิดข้อผิดพลาดในการสร้างข้อสอบ");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartGame = (gameRoute: string) => {
    if (!generatedSet) return;
    sound.playStarChime();
    if (onSelectQuizSet) {
      onSelectQuizSet(generatedSet);
    }
    router.push(`${gameRoute}?quiz=${generatedSet.id}&mode=host`);
    onClose();
  };

  const handleSaveToBank = () => {
    if (!generatedSet) return;
    sound.playWin();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-md">
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl">
        {/* ─── Top Header ─── */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-6 py-4 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 text-amber-100">
              <Zap className="h-6 w-6 fill-amber-300 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-white/25 px-2 py-0.2 text-[9px] font-black tracking-wide text-white">
                  FAST AI GENERATOR
                </span>
                <span className="text-xs font-bold text-amber-100">
                  มาตรฐานหลักสูตร สพฐ.
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white mt-0.5">
                สร้างโจทย์ควิซด่วนด้วย AI ใน 5 วินาที
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-xl bg-black/20 text-white hover:bg-black/40 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ─── Body Content ─── */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
          {/* Input & Tag Section */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                พิมพ์วิชา หรือหัวข้อที่ต้องการสอน (ช่องเดียวจบ ไม่ต้องร่าง Prompt ยาว)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isGenerating) {
                      e.preventDefault();
                      handleGenerate();
                    }
                  }}
                  placeholder="เช่น 'คณิตศาสตร์ ป.4 บวกเศษส่วน' หรือ 'คำศัพท์ภาษาอังกฤษสัตว์ในฟาร์ม'..."
                  className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50/60 py-3.5 pl-4 pr-32 text-sm font-bold text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => handleGenerate()}
                  disabled={isGenerating || !topic.trim()}
                  className="absolute right-2 top-2 bottom-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-xs font-black text-white shadow-sm transition hover:from-amber-600 hover:to-orange-600 active:scale-95 disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isGenerating ? "กำลังสร้าง..." : "สร้างโจทย์"}</span>
                </button>
              </div>
            </div>

            {/* Quick 1-Tap Chips */}
            <div>
              <span className="text-[11px] font-extrabold text-slate-400 block mb-1.5">
                หรือแตะเลือกหัวข้อยอดนิยม (1-Tap Fast):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TOPIC_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTopic(p.topic);
                      handleGenerate(p.topic);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-amber-400 hover:bg-amber-50 active:scale-95 cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Question Count Selector */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-600">
                จำนวนข้อที่ต้องการ:
              </span>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                {[5, 10, 15].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setQuestionCount(count)}
                    className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                      questionCount === count
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {count} ข้อ {count === 10 && "(แนะนำ)"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-800">
              ⚠️ {errorMessage}
            </div>
          )}

          {/* ─── Loading State (5-Second Countdown) ─── */}
          {isGenerating && (
            <div className="rounded-3xl border-2 border-amber-200 bg-amber-50/70 p-6 text-center space-y-3 animate-pulse">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-400 text-amber-950 font-gag text-2xl font-black shadow-md">
                {countdown}
              </div>
              <h4 className="text-sm font-black text-slate-900">
                ⚡ AI กำลังสกัดโจทย์ 4 ตัวเลือกตามมาตรฐาน สพฐ... (เหลือ ~{countdown} วินาที)
              </h4>
              <p className="text-xs text-slate-500 font-medium">
                คัดกรองความถูกต้อง กระชับ เหมาะสมกับเวลาเล่นเกม 15 วินาทีต่อข้อ
              </p>
            </div>
          )}

          {/* ─── Generated Results Preview ─── */}
          {generatedSet && !isGenerating && (
            <div className="space-y-4 animate-in fade-in duration-300">
              {/* Set Meta Header */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                      สร้างสำเร็จ
                    </span>
                    <span className="text-xs font-bold text-emerald-800">
                      {generatedSet.category}
                    </span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 mt-1">
                    {generatedSet.title} ({generatedSet.questions.length} ข้อ)
                  </h4>
                </div>

                <button
                  type="button"
                  onClick={handleSaveToBank}
                  className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-black text-emerald-800 hover:bg-emerald-100 transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  {saveSuccess ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>บันทึกแล้ว!</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>เก็บลงคลัง</span>
                    </>
                  )}
                </button>
              </div>

              {/* Questions Preview List */}
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {generatedSet.questions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2 hover:border-slate-300 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-black text-slate-900">
                        {idx + 1}. {q.question}
                      </span>
                      <span className="shrink-0 text-[10px] font-mono font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                        ⏱️ {q.timeLimitSec}s
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        const colors = [
                          "border-rose-200 bg-rose-50/50 text-rose-950",
                          "border-sky-200 bg-sky-50/50 text-sky-950",
                          "border-amber-200 bg-amber-50/50 text-amber-950",
                          "border-emerald-200 bg-emerald-50/50 text-emerald-950",
                        ];
                        const symbols = ["▲", "◆", "●", "■"];
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-bold ${
                              isCorrect
                                ? "border-emerald-500 bg-emerald-100/80 font-black text-emerald-950 ring-1 ring-emerald-400"
                                : colors[optIdx % 4]
                            }`}
                          >
                            <span className="font-mono text-[10px] opacity-75">{symbols[optIdx % 4]}</span>
                            <span className="line-clamp-1">{opt}</span>
                            {isCorrect && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 ml-auto shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* ─── Fast Launch Center ─── */}
              <div className="pt-2 border-t border-slate-100">
                <span className="text-xs font-black text-slate-800 block mb-2">
                  🚀 เริ่มเล่นเกมสดด้วยโจทย์ชุดนี้ทันที:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleStartGame("/dashboard/tools/live-quiz")}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-xs border-2 border-amber-950 shadow-[2px_2px_0px_#18181B] active:translate-x-0.5 active:translate-y-0.5 transition cursor-pointer"
                  >
                    <Gamepad2 className="h-5 w-5 mb-1" />
                    <span>🎮 ควิซสด (Live Quiz)</span>
                    <span className="text-[10px] opacity-75 font-medium">สไตล์ Kahoot จอใหญ่</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartGame("/dashboard/tools/racing")}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-sky-400 hover:bg-sky-300 text-sky-950 font-black text-xs border-2 border-sky-950 shadow-[2px_2px_0px_#18181B] active:translate-x-0.5 active:translate-y-0.5 transition cursor-pointer"
                  >
                    <Flame className="h-5 w-5 mb-1" />
                    <span>🏎️ แข่งรถฮีโร่สายฟ้า</span>
                    <span className="text-[10px] opacity-75 font-medium">ตอบไวรถวิ่งเร็ว</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartGame("/dashboard/tools/tug-of-war")}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-black text-xs border-2 border-emerald-950 shadow-[2px_2px_0px_#18181B] active:translate-x-0.5 active:translate-y-0.5 transition cursor-pointer"
                  >
                    <RotateCcw className="h-5 w-5 mb-1" />
                    <span>🪢 ชักเย่อ 2 ทีม</span>
                    <span className="text-[10px] opacity-75 font-medium">แบ่ง 2 ทีมดึงเชือก</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ─── Footer ─── */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-3 shrink-0">
          <p className="text-[11px] text-slate-500 font-medium">
            💡 ข้อสอบถูกเก็บลงคลังโจทย์ สามารถนำกลับมาใช้สอนใหม่ได้ตลอดเวลา
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-black text-slate-600 hover:bg-slate-200 transition"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
