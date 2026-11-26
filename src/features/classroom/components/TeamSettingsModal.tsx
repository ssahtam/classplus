"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Shuffle,
  RotateCcw,
  Settings,
  Users,
  Sparkles,
  Star,
  Trophy,
  Copy,
  Printer,
  Check,
  Maximize2,
  Minimize2,
  ArrowRightLeft,
  Camera,
  Crown,
  Flame,
  Compass,
  Bird,
  Zap,
  Heart,
  Shield,
  type LucideIcon,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { Student } from "../types";
import { STARS_ENABLED } from "@/lib/features";

export interface TeamSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  onAwardTeamPoints?: (studentIds: string[], amount: number) => void | Promise<void>;
  classroomName?: string;
}

export interface TeamPreset {
  id: string;
  name: string;
  animal: string;
  icon: LucideIcon;
  imgSrc?: string;
  headerGradient: string;
  borderColor: string;
  bgColor: string;
  chipBg: string;
  accentColor: string;
}

export const TEAM_PRESETS: TeamPreset[] = [
  {
    id: "team-a",
    name: "ทีม A",
    animal: "สิงโตปัญญา",
    icon: Crown,
    imgSrc: "/icons/3d-clay/lion-trans.png",
    headerGradient: "from-amber-500 via-orange-500 to-amber-600",
    borderColor: "border-amber-300",
    bgColor: "bg-amber-50/40",
    chipBg: "bg-amber-100/70 border-amber-300 text-amber-950",
    accentColor: "text-amber-700",
  },
  {
    id: "team-b",
    name: "ทีม B",
    animal: "เสือสายฟ้า",
    icon: Flame,
    headerGradient: "from-emerald-500 via-teal-500 to-emerald-600",
    borderColor: "border-emerald-300",
    bgColor: "bg-emerald-50/40",
    chipBg: "bg-emerald-100/70 border-emerald-300 text-emerald-950",
    accentColor: "text-emerald-700",
  },
  {
    id: "team-c",
    name: "ทีม C",
    animal: "โลมาแสนรู้",
    icon: Compass,
    headerGradient: "from-sky-500 via-blue-500 to-sky-600",
    borderColor: "border-sky-300",
    bgColor: "bg-sky-50/40",
    chipBg: "bg-sky-100/70 border-sky-300 text-sky-950",
    accentColor: "text-sky-700",
  },
  {
    id: "team-d",
    name: "ทีม D",
    animal: "พญาอินทรี",
    icon: Bird,
    headerGradient: "from-rose-500 via-pink-500 to-rose-600",
    borderColor: "border-rose-300",
    bgColor: "bg-rose-50/40",
    chipBg: "bg-rose-100/70 border-rose-300 text-rose-950",
    accentColor: "text-rose-700",
  },
  {
    id: "team-e",
    name: "ทีม E",
    animal: "จิ้งจอกว่องไว",
    icon: Zap,
    headerGradient: "from-purple-500 via-indigo-500 to-purple-600",
    borderColor: "border-purple-300",
    bgColor: "bg-purple-50/40",
    chipBg: "bg-purple-100/70 border-purple-300 text-purple-950",
    accentColor: "text-purple-700",
  },
  {
    id: "team-f",
    name: "ทีม F",
    animal: "แพนด้าจอมพลัง",
    icon: Heart,
    headerGradient: "from-orange-500 via-amber-500 to-orange-600",
    borderColor: "border-orange-300",
    bgColor: "bg-orange-50/40",
    chipBg: "bg-orange-100/70 border-orange-300 text-orange-950",
    accentColor: "text-orange-700",
  },
  {
    id: "team-g",
    name: "ทีม G",
    animal: "มังกรเกรียงไกร",
    icon: Shield,
    headerGradient: "from-teal-500 via-cyan-600 to-teal-700",
    borderColor: "border-teal-300",
    bgColor: "bg-teal-50/40",
    chipBg: "bg-teal-100/70 border-teal-300 text-teal-950",
    accentColor: "text-teal-700",
  },
  {
    id: "team-h",
    name: "ทีม H",
    animal: "นกฮูกเรืองปัญญา",
    icon: Star,
    headerGradient: "from-indigo-500 via-violet-600 to-indigo-700",
    borderColor: "border-indigo-300",
    bgColor: "bg-indigo-50/40",
    chipBg: "bg-indigo-100/70 border-indigo-300 text-indigo-950",
    accentColor: "text-indigo-700",
  },
];

interface GeneratedTeam extends TeamPreset {
  members: Student[];
}

export function TeamSettingsModal({
  isOpen,
  onClose,
  students,
  onAwardTeamPoints,
  classroomName = "ห้องเรียน",
}: TeamSettingsModalProps) {
  // Mode: "config" vs "results"
  const [viewState, setViewState] = useState<"config" | "results">("config");

  // Team options
  const [poolSource, setPoolSource] = useState<"all" | "present">("all");
  const [splitMode, setSplitMode] = useState<"by_team_count" | "by_member_count">("by_team_count");
  const [stepperValue, setStepperValue] = useState<number>(3);
  const [balanceGender, setBalanceGender] = useState<boolean>(true);

  const [teams, setTeams] = useState<GeneratedTeam[]>([]);
  const [selectedMoveStudentId, setSelectedMoveStudentId] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [teamAwardToast, setTeamAwardToast] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Helper: Gender detection for Thai students
  const isFemale = (student: Student) => {
    const name = student.name || "";
    if (name.startsWith("ด.ญ.") || name.startsWith("นางสาว") || name.startsWith("น.ส.")) return true;
    if (name.startsWith("ด.ช.") || name.startsWith("นาย")) return false;
    return Boolean(student.avatar && student.avatar.includes("girl"));
  };

  const handleGenerateTeams = () => {
    // 1. Filter student pool
    let pool = [...students];
    if (poolSource === "present") {
      pool = pool.filter((s) => s.attendanceStatus === "present");
      if (pool.length === 0) {
        pool = [...students]; // fallback
      }
    }

    if (pool.length === 0) return;

    // 2. Determine number of teams
    let numTeams = stepperValue;
    if (splitMode === "by_member_count") {
      numTeams = Math.max(1, Math.ceil(pool.length / Math.max(1, stepperValue)));
    }
    numTeams = Math.min(Math.max(1, numTeams), TEAM_PRESETS.length);

    // 3. Initialize teams
    const newTeams: GeneratedTeam[] = Array.from({ length: numTeams }).map((_, i) => ({
      ...TEAM_PRESETS[i % TEAM_PRESETS.length],
      members: [],
    }));

    // 4. Distribute members (with optional Gender Balancing)
    if (balanceGender) {
      const girls = pool.filter(isFemale).sort(() => Math.random() - 0.5);
      const boys = pool.filter((s) => !isFemale(s)).sort(() => Math.random() - 0.5);

      girls.forEach((student, index) => {
        newTeams[index % numTeams].members.push(student);
      });

      boys.forEach((student, index) => {
        newTeams[(index + girls.length) % numTeams].members.push(student);
      });
    } else {
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      shuffled.forEach((student, index) => {
        newTeams[index % numTeams].members.push(student);
      });
    }

    setTeams(newTeams);
    setViewState("results");
    sound.playWin();
    launchConfetti();
  };

  // Keyboard shortcut: Spacebar to reshuffle, Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.code === "Space") {
        e.preventDefault();
        handleGenerateTeams();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, viewState, poolSource, splitMode, stepperValue, balanceGender, students]);

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Move student between teams
  const handleMoveStudent = (studentId: string, fromTeamIdx: number, toTeamIdx: number) => {
    setTeams((prev) => {
      const next = prev.map((t) => ({ ...t, members: [...t.members] }));
      const studentIndex = next[fromTeamIdx].members.findIndex((s) => s.id === studentId);
      if (studentIndex !== -1) {
        const [moved] = next[fromTeamIdx].members.splice(studentIndex, 1);
        next[toTeamIdx].members.push(moved);
      }
      return next;
    });
    setSelectedMoveStudentId(null);
    sound.playPop();
  };

  // Award stars to whole team
  const handleAwardTeam = (team: GeneratedTeam) => {
    if (team.members.length === 0) return;
    sound.playStarChime();
    launchConfetti();

    if (onAwardTeamPoints) {
      const memberIds = team.members.map((m) => m.id);
      void onAwardTeamPoints(memberIds, 1);
    }

    setTeamAwardToast(`⭐ มอบ +1 ดาวให้ ${team.name} (${team.animal}) ทั้งทีมแล้ว!`);
    setTimeout(() => setTeamAwardToast(null), 2500);
  };

  // Copy team roster to clipboard (Markdown / Plain text for LINE)
  const handleCopyTeams = () => {
    if (teams.length === 0) return;
    const text = teams
      .map(
        (t) =>
          `📌 ${t.name} (${t.animal}) - ${t.members.length} คน:\n` +
          t.members.map((m) => `  • เลขที่ ${m.number} ${m.name}`).join("\n")
      )
      .join("\n\n");

    navigator.clipboard.writeText(`🏫 ผลการแบ่งกลุ่ม ${classroomName}\n\n${text}`);
    sound.playPop();
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2000);
  };

  // Print view
  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  const totalMembers = teams.reduce((acc, t) => acc + t.members.length, 0);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-md select-none overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-maker-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[2.5rem] sm:rounded-[3rem] border-4 border-amber-300/90 bg-gradient-to-b from-white via-[#FFFDF9] to-amber-50/50 p-5 sm:p-8 shadow-[0_25px_80px_rgba(245,158,11,0.3)]">
        {/* ══════════════════════════════════════════════════
             MODE 1: CONFIGURATION
        ══════════════════════════════════════════════════ */}
        {viewState === "config" && (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-amber-200/80 pb-4">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-soft-sm shadow-amber-500/25">
                  <Users className="h-6 w-6 stroke-[2.2]" />
                </span>
                <div>
                  <h2 id="group-maker-title" className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <span>ตั้งค่าการแบ่งกลุ่มนักเรียน</span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                      GROUP MAKER
                    </span>
                  </h2>
                  <p className="text-xs font-bold text-slate-500">
                    {classroomName} • ปรับเกณฑ์การแบ่งกลุ่มสไตล์ EdTech เกมโชว์
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition active:scale-95"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="space-y-6 pt-2">
              {/* Option 1: ดึงรายชื่อจาก */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
                  1. ดึงรายชื่อนักเรียนจาก (Student Source)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPoolSource("all");
                      sound.playPop();
                    }}
                    className={`flex items-center justify-between rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] ${
                      poolSource === "all"
                        ? "border-amber-500 bg-amber-50/80 shadow-md ring-2 ring-amber-300"
                        : "border-slate-200 bg-white hover:border-amber-200 hover:bg-amber-50/30"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-black text-slate-900">นักเรียนทั้งหมด</p>
                      <p className="text-xs text-slate-500 font-medium">รวมนักเรียนทุกคนในห้องเรียน</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-700 font-mono tabular-nums">
                      {students.length} คน
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPoolSource("present");
                      sound.playPop();
                    }}
                    className={`flex items-center justify-between rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] ${
                      poolSource === "present"
                        ? "border-emerald-500 bg-emerald-50/80 shadow-md ring-2 ring-emerald-300"
                        : "border-slate-200 bg-white hover:border-emerald-200 hover:bg-emerald-50/30"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-black text-slate-900">เฉพาะคนที่มาเรียน</p>
                      <p className="text-xs text-slate-500 font-medium">คัดกรองคนขาด/ลา ออกอัตโนมัติ</p>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-black text-emerald-800 font-mono tabular-nums">
                      {students.filter((s) => s.attendanceStatus === "present").length || students.length} คน
                    </span>
                  </button>
                </div>
              </div>

              {/* Option 2: รูปแบบการแบ่งกลุ่ม */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
                  2. รูปแบบการแบ่งกลุ่ม (Splitting Mode)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSplitMode("by_team_count");
                      sound.playPop();
                    }}
                    className={`rounded-2xl border-2 py-3 px-4 text-center font-black text-xs sm:text-sm transition active:scale-[0.98] ${
                      splitMode === "by_team_count"
                        ? "border-purple-500 bg-purple-50 text-purple-900 ring-2 ring-purple-300 shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    🔢 กำหนดตามจำนวนทีม
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSplitMode("by_member_count");
                      sound.playPop();
                    }}
                    className={`rounded-2xl border-2 py-3 px-4 text-center font-black text-xs sm:text-sm transition active:scale-[0.98] ${
                      splitMode === "by_member_count"
                        ? "border-purple-500 bg-purple-50 text-purple-900 ring-2 ring-purple-300 shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    👤 กำหนดตามคนต่อทีม
                  </button>
                </div>
              </div>

              {/* Stepper Input with Live Calculation */}
              <div className="rounded-3xl border-2 border-amber-200/80 bg-amber-50/50 p-5 flex flex-col items-center justify-center space-y-3">
                <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                  {splitMode === "by_team_count" ? "ต้องการแบ่งเป็นกี่ทีม?" : "ต้องการกี่คนต่อ 1 ทีม?"}
                </span>

                <div className="flex items-center gap-6">
                  <button
                    type="button"
                    onClick={() => {
                      setStepperValue((v) => Math.max(2, v - 1));
                      sound.playPop();
                    }}
                    className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-amber-300 bg-white text-2xl font-black text-amber-900 shadow-soft-sm transition hover:bg-amber-100/50 active:scale-95"
                  >
                    -
                  </button>
                  <div className="flex flex-col items-center">
                    <span className="w-20 text-center text-4xl sm:text-5xl font-black text-amber-950 font-mono tabular-nums">
                      {stepperValue}
                    </span>
                    <span className="text-xs font-bold text-amber-800">
                      {splitMode === "by_team_count" ? "ทีม" : "คน / ทีม"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStepperValue((v) => Math.min(8, v + 1));
                      sound.playPop();
                    }}
                    className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-amber-300 bg-white text-2xl font-black text-amber-900 shadow-soft-sm transition hover:bg-amber-100/50 active:scale-95"
                  >
                    +
                  </button>
                </div>

                <p className="text-xs font-bold text-amber-700 mt-1">
                  💡 คำนวณเบื้องต้น: จะได้ประมาณ{" "}
                  <strong>
                    {splitMode === "by_team_count"
                      ? `${stepperValue} ทีม`
                      : `${Math.ceil(students.length / stepperValue)} ทีม`}
                  </strong>{" "}
                  (เฉลี่ยทีมละ{" "}
                  {splitMode === "by_team_count"
                    ? Math.round(students.length / stepperValue)
                    : stepperValue}{" "}
                  คน)
                </p>
              </div>

              {/* Option 3: ตัวเลือกคละเพศอัจฉริยะ (Gender Balance) */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                    <span>⚖️ คละเพศ ชาย-หญิง ให้สมดุลกัน</span>
                  </p>
                  <p className="text-xs text-slate-500 font-medium">
                    ระบบจะกระจายจำนวนนักเรียนชายและหญิงให้เท่ากันในทุกกลุ่ม
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={balanceGender}
                    onChange={(e) => setBalanceGender(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
                </label>
              </div>

              {/* Main Action Submit Button */}
              <button
                type="button"
                onClick={handleGenerateTeams}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 py-4 text-base font-black text-white shadow-lg shadow-amber-500/30 transition hover:brightness-105 hover:-translate-y-0.5 active:scale-95 btn-3d"
              >
                <Shuffle className="h-5 w-5" />
                <span>🎲 เริ่มสุ่มแบ่งกลุ่มทันที</span>
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════
             MODE 2: RESULTS
        ══════════════════════════════════════════════════ */}
        {viewState === "results" && (
          <div className="space-y-5">
            {/* Header with Title and Quick Action Controls */}
            <div className="flex flex-wrap items-center justify-between border-b border-amber-200/80 pb-4 gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-soft-sm">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <span>ผลการแบ่งกลุ่ม</span>
                    <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-black text-teal-900 font-mono tabular-nums">
                      {teams.length} ทีม
                    </span>
                  </h2>
                  <p className="text-xs font-bold text-slate-500">
                    {classroomName} • รวมนักเรียนทั้งหมด {totalMembers} คน
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateTeams}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-black text-slate-700 shadow-2xs hover:bg-amber-50 hover:border-amber-300 transition active:scale-95 btn-3d"
                  title="กด Spacebar ได้เช่นกัน"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-500" />
                  <span>สุ่มใหม่ (Spacebar)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewState("config")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-black text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-95 btn-3d"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-500" />
                  <span>ตั้งค่า</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyTeams}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-95"
                  title="คัดลอกรายชื่อกลุ่มลงคลิปบอร์ด"
                >
                  {copiedNotice ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedNotice ? "คัดลอกแล้ว!" : "คัดลอก"}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-95"
                  title="พิมพ์ใบงานกลุ่ม"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>พิมพ์</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition active:scale-95"
                  title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ Smartboard"}
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition active:scale-95"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Team Star Award Notification Toast */}
            {teamAwardToast && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-xs sm:text-sm px-4 py-2.5 shadow-lg animate-pop-bounce flex items-center justify-center gap-2">
                <Star className="h-4 w-4 fill-white" />
                <span>{teamAwardToast}</span>
              </div>
            )}

            {/* ─── Team Cards List (สไตล์ 3D Clay Team Arena) ─── */}
            <div className={`grid gap-4 ${teams.length > 4 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"}`}>
              {teams.map((team, idx) => {
                const IconComponent = team.icon;
                return (
                  <div
                    key={team.id || idx}
                    className={`overflow-hidden rounded-3xl border-2 ${team.borderColor} ${team.bgColor} shadow-soft-sm transition-all hover:shadow-soft`}
                  >
                    {/* Team Header Bar */}
                    <div className={`flex items-center justify-between px-5 py-3 font-black text-white bg-gradient-to-r ${team.headerGradient}`}>
                      <div className="flex items-center gap-2.5">
                        {team.imgSrc ? (
                          <img src={team.imgSrc} alt={team.name} className="h-6 w-6 object-contain drop-shadow-xs" />
                        ) : (
                          <span className="grid h-7 w-7 place-items-center rounded-xl bg-white/20 backdrop-blur-xs text-white">
                            <IconComponent className="h-4 w-4 stroke-[2.2]" />
                          </span>
                        )}
                        <span className="text-sm sm:text-base font-black tracking-tight">{team.name}</span>
                        <span className="rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-black backdrop-blur-xs">
                          {team.animal}
                        </span>
                        <span className="text-xs font-bold opacity-90 font-mono tabular-nums">
                          ({team.members.length} คน)
                        </span>
                      </div>

                      {/* Quick Team Star Award Button */}
                      {STARS_ENABLED && (
                      <button
                        type="button"
                        onClick={() => handleAwardTeam(team)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-black text-amber-950 shadow-soft-sm transition hover:bg-white hover:scale-105 active:scale-95 btn-3d"
                        title="มอบดาว +1 ให้ทุกคนในทีมนี้พร้อมกัน"
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        <span>+1 ดาวทั้งทีม</span>
                      </button>
                      )}
                    </div>

                    {/* Member Chips Grid */}
                    <div className="flex flex-wrap gap-2.5 p-4">
                      {team.members.length > 0 ? (
                        team.members.map((member) => (
                          <div
                            key={member.id}
                            className="group relative flex items-center gap-2 rounded-2xl border border-slate-200/90 bg-white px-3 py-1.5 shadow-2xs transition-all hover:border-amber-300 hover:shadow-soft-sm"
                          >
                            {/* Student Thumbnail: Photo or 3D Avatar */}
                            <div className="relative h-7 w-7 rounded-full overflow-hidden border border-slate-200 bg-amber-50 shrink-0">
                              {member.photo ? (
                                <img
                                  src={member.photo}
                                  alt={member.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <img
                                  src={getStudent3DModel({ number: member.number, avatar: member.avatar, name: member.name }).src}
                                  alt={member.name}
                                  className="h-full w-full object-contain"
                                  onError={(e) => {
                                    e.currentTarget.src = "/students/primary-boy-1.png";
                                  }}
                                />
                              )}
                            </div>

                            {/* Number Badge */}
                            <span className="grid h-5 w-5 place-items-center rounded-lg bg-teal-50 text-[11px] font-black text-teal-800 font-mono tabular-nums border border-teal-200">
                              {member.number}
                            </span>

                            {/* Name */}
                            <span className="text-xs font-black text-slate-800 truncate max-w-[130px]">
                              {member.name}
                            </span>

                            {/* Move student dropdown trigger */}
                            <button
                              type="button"
                              onClick={() => setSelectedMoveStudentId(selectedMoveStudentId === member.id ? null : member.id)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                              title="ย้ายไปทีมอื่น"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                            </button>

                            {/* Move Popover */}
                            {selectedMoveStudentId === member.id && (
                              <div className="absolute top-full left-0 mt-1 z-30 flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl animate-pop-bounce">
                                <span className="text-[10px] font-bold text-slate-400 px-1">ย้ายไปทีม:</span>
                                <div className="flex gap-1">
                                  {teams.map((targetTeam, tIdx) => {
                                    if (tIdx === idx) return null;
                                    return (
                                      <button
                                        key={tIdx}
                                        type="button"
                                        onClick={() => handleMoveStudent(member.id, idx, tIdx)}
                                        className="rounded-lg bg-slate-100 hover:bg-amber-100 px-2 py-1 text-[11px] font-black text-slate-800 transition"
                                      >
                                        {targetTeam.name.replace("ทีม ", "")}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400 italic">ไม่มีสมาชิกในทีมนี้</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Summary Bar */}
            <div className="flex flex-wrap items-center justify-between border-t border-amber-200/80 pt-4 text-xs font-bold text-slate-500 gap-2">
              <span>
                💡 แตะไอคอนลูกศรบนชื่อนักเรียนเพื่อสลับหรือย้ายทีมได้ทันที
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-mono tabular-nums text-slate-600">
                เฉลี่ย {teams.length > 0 ? (totalMembers / teams.length).toFixed(1) : 0} คน / ทีม
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
