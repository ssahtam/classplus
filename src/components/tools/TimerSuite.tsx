// 📌 หน้าที่: ระบบจับเวลาในชั้นเรียนครบวงจร (Classroom Timer & Challenge Suite)
// ยุบรวม:
// 1. นาฬิกาจับเวลามาตรฐาน 3 โหมด (กิจกรรม / แบบฝึกหัด / พักเบรก)
// 2. เกมระเบิดเวลาลุ้นระทึก (Time Bomb Challenge & Hot Potato)
"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useBackNav } from "@/hooks/useBackNav";
import { sound } from "@/lib/sound";
import { TimeBombModal } from "@/components/tools/activities";
import { arcadeBtn, arcadeSize, stageIconBtn } from "@/components/arcade/arcade";
import { useTrauma } from "@/components/arcade/useTrauma";
import { createClient } from "@/lib/supabase/client";
import { getStoredDemoStudents } from "@/lib/demo-classroom-data";
import {
  ArrowLeft,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Target,
  FileEdit,
  Coffee,
  Plus,
  Zap,
  Bomb,
} from "lucide-react";

type TimerMode = "activity" | "exercise" | "break";
export type TimerSuiteMode = "standard" | "bomb";

interface TimerSuiteProps {
  initialSuiteMode?: TimerSuiteMode;
}

export function TimerSuite({ initialSuiteMode = "standard" }: TimerSuiteProps) {
  const backNav = useBackNav();
  const searchParams = useSearchParams();
  const queryMode = (searchParams?.get("mode") as TimerSuiteMode) || initialSuiteMode;

  const [suiteMode, setSuiteMode] = useState<TimerSuiteMode>(queryMode);
  const [isBombOpen, setIsBombOpen] = useState(queryMode === "bomb");

  // Standard timer states
  const [mode, setMode] = useState<TimerMode>("activity");
  const [totalSeconds, setTotalSeconds] = useState(300); // 5 นาที default
  const [remainingSeconds, setRemainingSeconds] = useState(300);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  // หมดเวลา → สั่นการ์ดนาฬิกา (game feel, ปิดเองเมื่อ reduced-motion)
  const { ref: shakeRef, shake } = useTrauma<HTMLDivElement>({ maxOffset: 12, maxRoll: 1.6 });
  const wasRunning = useRef(false);

  // Student state for Time Bomb
  const [students, setStudents] = useState<Array<{ id: string; name: string; number?: number }>>(() => {
    const demo = getStoredDemoStudents();
    return demo.map((s, idx) => ({
      id: s.id,
      name: s.name,
      number: s.number ?? idx + 1,
    }));
  });

  useEffect(() => {
    if (queryMode === "bomb") {
      setSuiteMode("bomb");
      setIsBombOpen(true);
    } else {
      setSuiteMode("standard");
    }
  }, [queryMode]);

  // Load students for Time Bomb
  useEffect(() => {
    async function loadStudents() {
      try {
        const supabase = createClient();
        const { data: classrooms } = await supabase
          .from("classrooms")
          .select("id")
          .limit(1);

        if (classrooms && classrooms.length > 0) {
          const { data: dbStudents } = await supabase
            .from("students")
            .select("id, name, number")
            .eq("classroom_id", classrooms[0].id)
            .order("number", { ascending: true });

          if (dbStudents && dbStudents.length > 0) {
            setStudents(dbStudents);
            return;
          }
        }
      } catch {
        // fallback to server store
      }

      try {
        const res = await fetch("/api/classroom/students", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data) && json.data.length > 0) {
            setStudents(
              json.data.map((s: any, idx: number) => ({
                id: String(s.id),
                name: String(s.name),
                number: Number(s.number ?? idx + 1),
              }))
            );
          }
        }
      } catch {
        // fallback to demo
      }
    }
    loadStudents();
  }, []);

  // Standard Countdown logic
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (isRunning && remainingSeconds > 0) {
      interval = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            setIsRunning(false);
            if (soundEnabled) sound.playAlarm();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, remainingSeconds, soundEnabled]);

  const setTimerDuration = (seconds: number) => {
    setIsRunning(false);
    setTotalSeconds(seconds);
    setRemainingSeconds(seconds);
  };

  const addBonusTime = (seconds: number) => {
    setTotalSeconds((prev) => prev + seconds);
    setRemainingSeconds((prev) => prev + seconds);
    sound.playPointUp();
  };

  const penaltyReduceTime = () => {
    setRemainingSeconds((prev) => {
      const next = Math.max(0, prev - 10);
      if (next === 0 && isRunning) {
        setIsRunning(false);
        if (soundEnabled) sound.playAlarm();
      }
      return next;
    });
    sound.playWarning();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  useEffect(() => {
    if (wasRunning.current && !isRunning && remainingSeconds === 0) shake(0.9);
    wasRunning.current = isRunning;
  }, [isRunning, remainingSeconds, shake]);

  const RING = 2 * Math.PI * 39;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const timeFormatted = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const progressPercent = totalSeconds > 0 ? (remainingSeconds / totalSeconds) * 100 : 0;

  const getThemeStyles = () => {
    if (mode === "activity") {
      return {
        bg: "from-amber-500/10 via-[#FAF8F5] to-orange-500/10",
        badge: "bg-amber-100 text-amber-800",
        progressColor: "#F2A516",
        timeColor: remainingSeconds === 0 ? "text-rose-600 animate-pulse" : "text-amber-900",
      };
    }
    if (mode === "exercise") {
      const isUrgent = remainingSeconds < 60;
      return {
        bg: isUrgent ? "from-rose-500/15 via-[#FAF8F5] to-red-500/20" : "from-emerald-500/10 via-[#FAF8F5] to-teal-500/10",
        badge: "bg-emerald-100 text-emerald-800",
        progressColor: isUrgent ? "#D93348" : "#168A4A",
        timeColor: isUrgent ? "text-rose-600 animate-pulse" : "text-emerald-900",
      };
    }
    return {
      bg: "from-sky-500/10 via-[#FAF8F5] to-indigo-500/10",
      badge: "bg-sky-100 text-sky-800",
      progressColor: "#1B6FE0",
      timeColor: remainingSeconds === 0 ? "text-rose-600 animate-pulse" : "text-sky-900",
    };
  };

  const themeStyles = getThemeStyles();

  const handleSelectSuite = (next: TimerSuiteMode) => {
    sound?.playPop();
    setSuiteMode(next);
    if (next === "bomb") {
      setIsBombOpen(true);
    }
  };

  const MODE_TABS: Array<{ id: TimerMode; label: string; icon: typeof Target; tone: string; preset: number }> = [
    { id: "activity", label: "กิจกรรมกลุ่ม", icon: Target, tone: "bg-[#F2A516] text-[#2B2A33]", preset: 300 },
    { id: "exercise", label: "แบบฝึกหัด & สอบ", icon: FileEdit, tone: "bg-[#168A4A] text-white", preset: 600 },
    { id: "break", label: "พักเบรก", icon: Coffee, tone: "bg-[#1B6FE0] text-white", preset: 600 },
  ];
  const isDone = remainingSeconds === 0;
  const isUrgent = !isDone && remainingSeconds <= 10 && isRunning;

  return (
    <div
      ref={containerRef}
      data-timer-suite
      className="relative min-h-[100dvh] select-none overflow-x-hidden bg-[var(--wc-paper)] pb-12 text-[#2B2A33]"
    >
      {/* คราบสีน้ำ (ตกแต่ง) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wc-wash -left-[10vw] -top-[14vh] h-[55vh] w-[50vw]" style={{ background: "var(--wc-wash-butter)", opacity: 0.55, filter: "blur(40px)" }} />
        <div className="wc-wash -right-[12vw] top-[30vh] h-[60vh] w-[45vw]" style={{ background: "var(--wc-wash-peach)", opacity: 0.45, filter: "blur(44px)" }} />
        <div className="wc-wash -bottom-[20vh] left-[18vw] h-[45vh] w-[50vw]" style={{ background: "var(--wc-wash-blue)", opacity: 0.4, filter: "blur(44px)" }} />
      </div>

      {/* ─── แถบหัวอาร์เคด ─── */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#2B2A33] bg-white/95 px-3 py-2 backdrop-blur-md sm:px-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <Link href={backNav.href} title={backNav.label} className={`${stageIconBtn} no-underline`}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{backNav.label}</span>
          </Link>
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[3px] border-[#2B2A33] bg-[#FFD45A] shadow-[0_3px_0_#2B2A33]">
            {suiteMode === "bomb" ? <Bomb className="h-5 w-5" /> : <Timer className="h-5 w-5 stroke-[2.4]" />}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="m-0 truncate text-base font-extrabold leading-tight sm:text-lg font-[family-name:var(--font-prompt)]">จับเวลาห้องเรียน</h1>
            <p className="m-0 hidden truncate text-xs text-[var(--wc-text-secondary)] sm:block">
              {suiteMode === "bomb" ? "โหมดเกมระเบิดเวลาลุ้นระทึก" : "นาฬิกานับถอยหลังสำหรับฉายหน้าห้อง 3 แบบ"}
            </p>
          </div>

          <nav aria-label="โหมดจับเวลา" className="order-last flex w-full gap-1.5 md:order-none md:w-auto">
            {([
              { id: "standard", label: "นาฬิกา", icon: Timer, tone: "bg-[#1B6FE0] text-white" },
              { id: "bomb", label: "ระเบิดเวลา", icon: Bomb, tone: "bg-[#D93348] text-white" },
            ] as const).map((t) => {
              const Icon = t.icon;
              const active = suiteMode === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSuite(t.id)}
                  className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2A33] px-3.5 text-sm font-bold md:flex-none font-[family-name:var(--font-prompt)] ${
                    active ? `${t.tone} shadow-[0_3px_0_#2B2A33]` : "bg-white hover:bg-[#FFF8E6]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <button type="button" onClick={() => setSoundEnabled((s) => !s)} className={stageIconBtn} title={soundEnabled ? "ปิดเสียง" : "เปิดเสียง"} aria-label={soundEnabled ? "ปิดเสียง" : "เปิดเสียง"}>
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#D93348]" />}
          </button>
          <button type="button" onClick={toggleFullscreen} className={stageIconBtn} title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มหน้าจอ"} aria-label={isFullscreen ? "ออกจากเต็มจอ" : "เต็มหน้าจอ"}>
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* ─── เนื้อหา ─── */}
      {suiteMode === "bomb" ? (
        <div className="relative">
          <TimeBombModal
            isOpen={isBombOpen}
            onClose={() => {
              setIsBombOpen(false);
              setSuiteMode("standard");
            }}
            students={students}
          />
          {!isBombOpen && (
            <div className="relative z-10 mx-auto my-16 max-w-md space-y-4 rounded-[28px] border-[3px] border-[#2B2A33] bg-white p-8 text-center shadow-[0_8px_0_#2B2A33]">
              <div aria-hidden="true" className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-[#2B2A33] bg-[#FFD45A] text-3xl shadow-[0_4px_0_#2B2A33]">💣</div>
              <h2 className="m-0 text-xl font-extrabold font-[family-name:var(--font-prompt)]">เกมระเบิดเวลาถูกปิดอยู่</h2>
              <p className="m-0 text-sm text-[var(--wc-text-secondary)]">เริ่มเกมระเบิดเวลาลุ้นระทึก หรือกลับไปใช้นาฬิกา</p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button type="button" onClick={() => setIsBombOpen(true)} className={`${arcadeBtn.red} ${arcadeSize.md}`}>
                  เริ่มเกมระเบิดเวลา 💣
                </button>
                <button type="button" onClick={() => setSuiteMode("standard")} className={`${arcadeBtn.paper} ${arcadeSize.md}`}>
                  ใช้นาฬิกา
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <main className="relative z-10 mx-auto max-w-4xl px-4 py-6 sm:py-8">
          <div role="group" aria-label="แบบการจับเวลา" className="mb-6 flex flex-wrap justify-center gap-2">
            {MODE_TABS.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setMode(m.id);
                    setTimerDuration(m.preset);
                    sound.playPop();
                  }}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-[#2B2A33] px-4 text-sm font-bold transition-transform font-[family-name:var(--font-prompt)] ${
                    active ? `${m.tone} -translate-y-0.5 shadow-[0_4px_0_#2B2A33]` : "bg-white hover:bg-[#FFF8E6]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* การ์ดนาฬิกา */}
          <div
            ref={shakeRef}
            className={`relative overflow-hidden rounded-[32px] border-[3px] border-[#2B2A33] bg-white px-5 py-7 text-center shadow-[0_8px_0_#2B2A33] sm:px-8 ${
              isDone ? "bg-[#FFF1F1]" : ""
            }`}
          >
            <div className="relative mx-auto flex aspect-square w-[min(78vw,400px)] items-center justify-center">
              <svg aria-hidden="true" className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="46" fill="#FFFFFF" stroke="#2B2A33" strokeWidth="2.5" />
                <circle cx="50" cy="50" r="39" fill="transparent" stroke="#F1ECE3" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r="39"
                  stroke={isDone || isUrgent ? "#D93348" : themeStyles.progressColor}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={RING}
                  strokeDashoffset={RING - (RING * progressPercent) / 100}
                  fill="transparent"
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
                {Array.from({ length: 12 }).map((_, i) => (
                  <line key={i} x1="50" y1="4.5" x2="50" y2="8.5" stroke="#2B2A33" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${i * 30} 50 50)`} />
                ))}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  role="timer"
                  aria-live="off"
                  className={`text-[clamp(2.9rem,13vw,5rem)] font-extrabold leading-none tabular-nums font-[family-name:var(--font-prompt)] ${
                    isDone || isUrgent ? "text-[#D93348]" : "text-[#2B2A33]"
                  } ${isUrgent ? "motion-safe:animate-pulse" : ""}`}
                >
                  {timeFormatted}
                </span>
                <span
                  className={`mt-3 rounded-full border-2 border-[#2B2A33] px-3 py-1 text-sm font-bold ${
                    isDone ? "bg-[#D93348] text-white motion-safe:animate-bounce" : isRunning ? "bg-[#FFD45A]" : "bg-[var(--wc-paper)]"
                  }`}
                >
                  {isRunning ? "กำลังจับเวลา" : isDone ? "หมดเวลาแล้ว!" : "พร้อมเริ่ม"}
                </span>
              </div>
            </div>

            {mode === "exercise" && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">เพิ่มเวลาพิเศษ</span>
                {[
                  { label: "+1 นาที", sec: 60 },
                  { label: "+2 นาที", sec: 120 },
                  { label: "+5 นาที", sec: 300 },
                ].map((b) => (
                  <button key={b.sec} type="button" onClick={() => addBonusTime(b.sec)} className={stageIconBtn}>
                    <Plus className="h-3.5 w-3.5" />
                    {b.label}
                  </button>
                ))}
              </div>
            )}

            {mode === "break" && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <span className="text-sm font-semibold text-[var(--wc-text-secondary)]">ห้องเสียงดัง?</span>
                <button type="button" onClick={penaltyReduceTime} className={`${stageIconBtn} bg-[#FBE5E8] text-[#BE3048]`}>
                  <Zap className="h-4 w-4" />
                  ลดเวลา 10 วินาที
                </button>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => {
                  if (isDone) setRemainingSeconds(totalSeconds);
                  setIsRunning((r) => !r);
                }}
                className={`${isRunning ? arcadeBtn.yellow : arcadeBtn.green} ${arcadeSize.xl} min-w-[220px]`}
              >
                {isRunning ? (
                  <>
                    <Pause className="h-6 w-6 fill-current" />
                    หยุดชั่วคราว
                  </>
                ) : isDone ? (
                  <>
                    <RotateCcw className="h-6 w-6 stroke-[2.5]" />
                    เริ่มใหม่
                  </>
                ) : (
                  <>
                    <Play className="h-6 w-6 fill-current" />
                    เริ่มจับเวลา
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setRemainingSeconds(totalSeconds);
                }}
                className={`${arcadeBtn.paper} ${arcadeSize.lg}`}
              >
                <RotateCcw className="h-5 w-5" />
                รีเซ็ต
              </button>
            </div>

            <div className="mt-8 border-t-2 border-dashed border-[#2B2A33]/20 pt-5">
              <p className="m-0 mb-3 text-sm font-semibold text-[var(--wc-text-secondary)]">ตั้งเวลาเร็ว</p>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  { label: "30 วิ", sec: 30 },
                  { label: "1 นาที", sec: 60 },
                  { label: "2 นาที", sec: 120 },
                  { label: "3 นาที", sec: 180 },
                  { label: "5 นาที", sec: 300 },
                  { label: "10 นาที", sec: 600 },
                  { label: "15 นาที", sec: 900 },
                  { label: "20 นาที", sec: 1200 },
                ].map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    aria-pressed={totalSeconds === p.sec}
                    onClick={() => setTimerDuration(p.sec)}
                    className={`min-h-11 cursor-pointer rounded-xl border-2 border-[#2B2A33] px-3.5 text-sm font-bold tabular-nums transition active:translate-y-[2px] ${
                      totalSeconds === p.sec ? "bg-[#2B2A33] text-white" : "bg-white hover:bg-[#FFF8E6]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
