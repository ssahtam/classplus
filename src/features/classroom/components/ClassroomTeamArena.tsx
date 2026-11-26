"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Users2,
  Crown,
  Flame,
  Compass,
  Bird,
  Zap,
  Heart,
  Shield,
  Star,
  Shuffle,
  RotateCcw,
  Printer,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  ArrowRightLeft,
  Sparkles,
  Trophy,
  SlidersHorizontal,
  X,
  Pencil,
  Trash2,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { Student } from "../types";
import { STARS_ENABLED } from "@/lib/features";

export interface TeamArenaPreset {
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
  glowColor: string;
}

export const TEAM_ARENA_PRESETS: TeamArenaPreset[] = [
  {
    id: "team-a",
    name: "ทีม A",
    animal: "สิงโตปัญญา",
    icon: Crown,
    imgSrc: "/icons/3d-clay/lion-trans.png",
    headerGradient: "from-amber-500 via-orange-500 to-amber-600",
    borderColor: "border-amber-300",
    bgColor: "bg-amber-50/50",
    chipBg: "bg-amber-100/70 border-amber-300 text-amber-950",
    accentColor: "text-amber-800",
    glowColor: "rgba(245, 158, 11, 0.25)",
  },
  {
    id: "team-b",
    name: "ทีม B",
    animal: "เสือสายฟ้า",
    icon: Flame,
    headerGradient: "from-emerald-500 via-teal-500 to-emerald-600",
    borderColor: "border-emerald-300",
    bgColor: "bg-emerald-50/50",
    chipBg: "bg-emerald-100/70 border-emerald-300 text-emerald-950",
    accentColor: "text-emerald-800",
    glowColor: "rgba(16, 185, 129, 0.25)",
  },
  {
    id: "team-c",
    name: "ทีม C",
    animal: "โลมาแสนรู้",
    icon: Compass,
    headerGradient: "from-sky-500 via-blue-500 to-sky-600",
    borderColor: "border-sky-300",
    bgColor: "bg-sky-50/50",
    chipBg: "bg-sky-100/70 border-sky-300 text-sky-950",
    accentColor: "text-sky-800",
    glowColor: "rgba(14, 165, 233, 0.25)",
  },
  {
    id: "team-d",
    name: "ทีม D",
    animal: "พญาอินทรี",
    icon: Bird,
    headerGradient: "from-rose-500 via-pink-500 to-rose-600",
    borderColor: "border-rose-300",
    bgColor: "bg-rose-50/50",
    chipBg: "bg-rose-100/70 border-rose-300 text-rose-950",
    accentColor: "text-rose-800",
    glowColor: "rgba(244, 63, 94, 0.25)",
  },
  {
    id: "team-e",
    name: "ทีม E",
    animal: "จิ้งจอกว่องไว",
    icon: Zap,
    headerGradient: "from-purple-500 via-indigo-500 to-purple-600",
    borderColor: "border-purple-300",
    bgColor: "bg-purple-50/50",
    chipBg: "bg-purple-100/70 border-purple-300 text-purple-950",
    accentColor: "text-purple-800",
    glowColor: "rgba(168, 85, 247, 0.25)",
  },
  {
    id: "team-f",
    name: "ทีม F",
    animal: "แพนด้าจอมพลัง",
    icon: Heart,
    headerGradient: "from-orange-500 via-amber-500 to-orange-600",
    borderColor: "border-orange-300",
    bgColor: "bg-orange-50/50",
    chipBg: "bg-orange-100/70 border-orange-300 text-orange-950",
    accentColor: "text-orange-800",
    glowColor: "rgba(249, 115, 22, 0.25)",
  },
  {
    id: "team-g",
    name: "ทีม G",
    animal: "มังกรเกรียงไกร",
    icon: Shield,
    headerGradient: "from-teal-500 via-cyan-600 to-teal-700",
    borderColor: "border-teal-300",
    bgColor: "bg-teal-50/50",
    chipBg: "bg-teal-100/70 border-teal-300 text-teal-950",
    accentColor: "text-teal-800",
    glowColor: "rgba(20, 184, 166, 0.25)",
  },
  {
    id: "team-h",
    name: "ทีม H",
    animal: "นกฮูกเรืองปัญญา",
    icon: Star,
    headerGradient: "from-indigo-500 via-violet-600 to-indigo-700",
    borderColor: "border-indigo-300",
    bgColor: "bg-indigo-50/50",
    chipBg: "bg-indigo-100/70 border-indigo-300 text-indigo-950",
    accentColor: "text-indigo-800",
    glowColor: "rgba(99, 102, 241, 0.25)",
  },
];

export interface ArenaTeam extends TeamArenaPreset {
  members: Student[];
}

export interface ClassroomTeamArenaProps {
  students: Student[];
  classroomName?: string;
  onSelectStudent?: (student: Student) => void;
  onAwardTeamPoints: (studentIds: string[], amount: number) => void | Promise<void>;
  onClose?: () => void;
}

export function ClassroomTeamArena({
  students,
  classroomName = "ห้องเรียน",
  onSelectStudent,
  onAwardTeamPoints,
  onClose,
}: ClassroomTeamArenaProps) {
  // Config state
  const [teamCount, setTeamCount] = useState<number>(() => (students.length > 15 ? 4 : 2));
  const [poolSource, setPoolSource] = useState<"all" | "present">("all");
  const [balanceGender, setBalanceGender] = useState<boolean>(true);

  // Runtime state
  const [teams, setTeams] = useState<ArenaTeam[]>([]);
  const [isShuffling, setIsShuffling] = useState(false);
  const [selectedMoveStudentId, setSelectedMoveStudentId] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [teamAwardToast, setTeamAwardToast] = useState<{ text: string; teamId: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Edit Team state
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTeamName, setEditTeamName] = useState<string>("");
  const [editTeamAnimal, setEditTeamAnimal] = useState<string>("");

  const handleStartEditTeam = (team: ArenaTeam) => {
    setEditingTeamId(team.id);
    setEditTeamName(team.name);
    setEditTeamAnimal(team.animal);
    sound.playPop();
  };

  const handleSaveEditTeam = (teamId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              name: editTeamName.trim() || t.name,
              animal: editTeamAnimal.trim() || t.animal,
            }
          : t
      )
    );
    setEditingTeamId(null);
    sound.playWin();
  };

  const handleCancelEditTeam = () => {
    setEditingTeamId(null);
    sound.playPop();
  };

  const handleDeleteTeam = (teamId: string) => {
    if (teams.length <= 1) {
      setTeamAwardToast({
        text: "ไม่สามารถลบได้ ต้องมีอย่างน้อย 1 ทีมครับ",
        teamId: "",
      });
      setTimeout(() => setTeamAwardToast(null), 2500);
      return;
    }

    const teamToDelete = teams.find((t) => t.id === teamId);
    if (!teamToDelete) return;

    const remaining = teams.filter((t) => t.id !== teamId);
    const membersToMove = [...teamToDelete.members];

    membersToMove.forEach((m, idx) => {
      remaining[idx % remaining.length].members.push(m);
    });

    setTeams(remaining);
    setTeamCount(remaining.length);
    sound.playPop();
    setTeamAwardToast({
      text: `ลบ ${teamToDelete.name} และกระจายสมาชิกเข้าทีมอื่นเรียบร้อยแล้ว! 🗑️`,
      teamId: "",
    });
    setTimeout(() => setTeamAwardToast(null), 3000);
  };

  const handleAddTeam = () => {
    if (teams.length >= TEAM_ARENA_PRESETS.length) {
      setTeamAwardToast({
        text: `มีจำนวนทีมสูงสุด ${TEAM_ARENA_PRESETS.length} ทีมแล้วครับ`,
        teamId: "",
      });
      setTimeout(() => setTeamAwardToast(null), 2500);
      return;
    }

    const nextPreset = TEAM_ARENA_PRESETS[teams.length];
    const newTeam: ArenaTeam = {
      ...nextPreset,
      members: [],
    };

    setTeams((prev) => [...prev, newTeam]);
    setTeamCount(teams.length + 1);
    sound.playPop();
  };

  const containerRef = useRef<HTMLDivElement>(null);

  // Gender heuristic for Thai names/avatars
  const isFemale = (student: Student) => {
    const name = student.name || "";
    if (name.startsWith("ด.ญ.") || name.startsWith("นางสาว") || name.startsWith("น.ส.")) return true;
    if (name.startsWith("ด.ช.") || name.startsWith("นาย")) return false;
    return Boolean(student.avatar && student.avatar.includes("girl"));
  };

  // Student pool based on source
  const activePool = useMemo(() => {
    if (poolSource === "present") {
      const presentOnly = students.filter((s) => s.attendanceStatus === "present");
      return presentOnly.length > 0 ? presentOnly : students;
    }
    return students;
  }, [students, poolSource]);

  // Core Team Generator
  const generateTeams = (targetCount: number, sourceStudents: Student[], keepExistingScores = true) => {
    if (sourceStudents.length === 0) {
      setTeams([]);
      return;
    }

    const count = Math.min(Math.max(2, targetCount), TEAM_ARENA_PRESETS.length);
    const newTeams: ArenaTeam[] = Array.from({ length: count }).map((_, i) => ({
      ...TEAM_ARENA_PRESETS[i % TEAM_ARENA_PRESETS.length],
      members: [],
    }));

    if (balanceGender) {
      const girls = [...sourceStudents.filter(isFemale)].sort(() => Math.random() - 0.5);
      const boys = [...sourceStudents.filter((s) => !isFemale(s))].sort(() => Math.random() - 0.5);

      girls.forEach((student, index) => {
        newTeams[index % count].members.push(student);
      });
      boys.forEach((student, index) => {
        newTeams[(index + girls.length) % count].members.push(student);
      });
    } else {
      const shuffled = [...sourceStudents].sort(() => Math.random() - 0.5);
      shuffled.forEach((student, index) => {
        newTeams[index % count].members.push(student);
      });
    }

    setTeams(newTeams);
  };

  // Initial distribution or when student count drastically changes
  useEffect(() => {
    if (teams.length === 0 && activePool.length > 0) {
      generateTeams(teamCount, activePool);
    } else if (teams.length > 0) {
      // Sync updated points or photos from parent students array
      setTeams((prevTeams) =>
        prevTeams.map((team) => ({
          ...team,
          members: team.members.map((m) => {
            const updated = students.find((s) => s.id === m.id);
            return updated || m;
          }),
        }))
      );
    }
  }, [students, activePool]);

  // Handle manual Team Count switch
  const handleSetTeamCount = (count: number) => {
    setTeamCount(count);
    sound.playPop();
    setIsShuffling(true);
    setTimeout(() => {
      generateTeams(count, activePool);
      setIsShuffling(false);
      sound.playWin();
    }, 200);
  };

  // Reshuffle with animation and audio
  const handleReshuffle = () => {
    setIsShuffling(true);
    sound.playPop();

    // Play battle fight sound if present
    try {
      const audio = new Audio("/sounds/battle/fight.mp3");
      audio.volume = 0.5;
      audio.play().catch(() => {});
    } catch {
      // fallback
    }

    setTimeout(() => {
      generateTeams(teamCount, activePool);
      setIsShuffling(false);
      sound.playWin();
      launchConfetti();
    }, 450);
  };

  // Award Points to an entire team (+1, +2, +5)
  const handleAwardTeam = (team: ArenaTeam, amount: number) => {
    if (team.members.length === 0) return;
    const memberIds = team.members.map((m) => m.id);
    void onAwardTeamPoints(memberIds, amount);

    sound.playStarChime();
    launchConfetti();

    setTeamAwardToast({
      text: `+${amount} ดาวให้ทุกคนใน ${team.name} (${team.animal}) เรียบร้อย! 🌟`,
      teamId: team.id,
    });
    setTimeout(() => setTeamAwardToast(null), 3000);
  };

  // Move student to another team
  const handleMoveStudent = (studentId: string, fromTeamIdx: number, toTeamIdx: number) => {
    setTeams((prev) => {
      const next = [...prev];
      const targetStudent = next[fromTeamIdx].members.find((m) => m.id === studentId);
      if (!targetStudent) return prev;

      next[fromTeamIdx] = {
        ...next[fromTeamIdx],
        members: next[fromTeamIdx].members.filter((m) => m.id !== studentId),
      };
      next[toTeamIdx] = {
        ...next[toTeamIdx],
        members: [...next[toTeamIdx].members, targetStudent],
      };
      return next;
    });
    setSelectedMoveStudentId(null);
    sound.playPop();
  };

  // Copy teams list to clipboard
  const handleCopyTeams = () => {
    sound.playPop();
    const textLines: string[] = [`🚩 ผลการแบ่งกลุ่ม: ${classroomName}`, `═════════════════════════════`];

    teams.forEach((t) => {
      const totalStars = t.members.reduce((acc, s) => acc + s.points, 0);
      textLines.push(`\n🏆 ${t.name} • ${t.animal} (${t.members.length} คน)${STARS_ENABLED ? ` | รวม ${totalStars} ดาว` : ""}:`);
      t.members.forEach((m, idx) => {
        textLines.push(`  ${idx + 1}. [เลขที่ ${m.number}] ${m.name}${STARS_ENABLED ? ` (★${m.points})` : ""}`);
      });
    });

    navigator.clipboard.writeText(textLines.join("\n"));
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  // Print A4 Team Worksheets
  const handlePrint = () => {
    sound.playPop();
    window.print();
  };

  // Fullscreen Smartboard Toggle
  const toggleFullscreen = () => {
    sound.playPop();
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Keyboard shortcut: Spacebar to reshuffle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        handleReshuffle();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [teamCount, activePool, balanceGender]);

  const totalAssigned = teams.reduce((acc, t) => acc + t.members.length, 0);

  return (
    <div
      ref={containerRef}
      className={`space-y-5 rounded-3xl transition-all ${
        isFullscreen ? "fixed inset-0 z-50 overflow-y-auto bg-slate-900/95 p-6 backdrop-blur-xl text-white" : ""
      }`}
    >
      {/* ─── 1. TOP HERO COMMAND BAR (3D Gamified Control Deck) ─── */}
      <div className="relative overflow-hidden rounded-[2.2rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-4 sm:p-5 shadow-[5px_5px_0px_#18181B]">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {/* Title & Mascot Badge */}
          <div className="flex items-center gap-3.5">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl border-[2px] border-[#18181B] bg-[#FFE600] text-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <Trophy className="h-6 w-6 stroke-[2.2]" />
              <Sparkles className="absolute -top-1 -right-1 h-4 w-4 text-[#18181B] animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-[#18181B] tracking-tight flex items-center gap-2">
                  <span>โหมดทีม & แบ่งกลุ่มนักเรียน</span>
                </h2>
                <span className="rounded-full bg-[#FFE600] px-2.5 py-0.5 text-xs font-black text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]">
                  {teams.length} ทีม
                </span>
              </div>
              <p className="text-xs font-bold text-[#18181B]/70 mt-0.5">
                {classroomName} • สมาชิกในระบบ {totalAssigned} / {students.length} คน
              </p>
            </div>
          </div>

          {/* Quick Action Controls */}
          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end">
            {/* Reshuffle Button */}
            <button
              type="button"
              onClick={handleReshuffle}
              disabled={isShuffling}
              className="inline-flex items-center gap-2 rounded-xl border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FFD700] px-4 py-2.5 text-xs sm:text-sm font-black text-[#18181B] shadow-[2.5px_2.5px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer disabled:opacity-50"
              title="กด Spacebar เพื่อสุ่มใหม่ได้เช่นกัน"
            >
              <Shuffle className={`h-4 w-4 stroke-[2.5] ${isShuffling ? "animate-spin" : ""}`} />
              <span>🎲 สุ่มแบ่งกลุ่มใหม่</span>
            </button>

            {/* Copy Button */}
            <button
              type="button"
              onClick={handleCopyTeams}
              className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-[#FCEB95]/40 px-3 py-2.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
              title="คัดลอกรายชื่อกลุ่มลงคลิปบอร์ด"
            >
              {copiedNotice ? <Check className="h-4 w-4 text-[#18181B] stroke-[2.5]" /> : <Copy className="h-4 w-4 text-[#18181B] stroke-[2.2]" />}
              <span>{copiedNotice ? "คัดลอกแล้ว!" : "คัดลอก"}</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-[#FCEB95]/40 px-3 py-2.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
              title="พิมพ์ใบงานกลุ่ม A4 สำหรับแจกในห้อง"
            >
              <Printer className="h-4 w-4 text-[#18181B] stroke-[2.2]" />
              <span>พิมพ์ใบงาน</span>
            </button>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="grid h-10 w-10 place-items-center rounded-xl border-[2px] border-[#18181B] bg-white text-[#18181B] hover:bg-[#FFE600] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
              title={isFullscreen ? "ออกจากเต็มจอ" : "เต็มจอ Smartboard"}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4 stroke-[2.2]" /> : <Maximize2 className="h-4 w-4 stroke-[2.2]" />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="grid h-10 w-10 place-items-center rounded-xl border-[2px] border-[#18181B] bg-white text-[#18181B] hover:bg-[#FFE4E6] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
                title="ปิดโหมดทีม"
              >
                <X className="h-4 w-4 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>

        {/* ─── 2. CONFIGURATION FILTER DECK (Pills & Switches) ─── */}
        <div className="mt-4 pt-3.5 border-t-2 border-dashed border-[#18181B]/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Team Count Selector Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-[#18181B] flex items-center gap-1.5">
              <Users2 className="h-4 w-4 text-[#18181B] stroke-[2.2]" />
              <span>จำนวนทีม:</span>
            </span>
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]">
              {[2, 3, 4, 5, 6, 8].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleSetTeamCount(num)}
                  className={`rounded-lg px-3 py-1 font-black transition-all cursor-pointer ${
                    teamCount === num
                      ? "bg-[#FFE600] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]"
                      : "text-[#18181B]/70 hover:bg-[#FCEB95]/30 hover:text-[#18181B]"
                  }`}
                >
                  {num} ทีม
                </button>
              ))}
            </div>

            {/* Quick add team button */}
            <button
              type="button"
              onClick={handleAddTeam}
              className="flex items-center gap-1 rounded-xl border-[2px] border-[#18181B] bg-[#68CE9E] hover:bg-[#52B788] text-[#18181B] px-3.5 py-1.5 text-xs font-black shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
              title="เพิ่มทีมใหม่"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>+ เพิ่มทีม</span>
            </button>
          </div>

          {/* Source Filter: All vs Present Only */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-[#18181B]">ดึงจาก:</span>
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <button
                type="button"
                onClick={() => {
                  setPoolSource("all");
                  sound.playPop();
                  generateTeams(teamCount, students);
                }}
                className={`rounded-lg px-2.5 py-1 font-black transition-all cursor-pointer ${
                  poolSource === "all"
                    ? "bg-[#FFE600] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]"
                    : "text-[#18181B]/70 hover:bg-[#FCEB95]/30"
                }`}
              >
                ทั้งหมด ({students.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPoolSource("present");
                  sound.playPop();
                  const presentOnly = students.filter((s) => s.attendanceStatus === "present");
                  generateTeams(teamCount, presentOnly.length > 0 ? presentOnly : students);
                }}
                className={`rounded-lg px-2.5 py-1 font-black transition-all cursor-pointer ${
                  poolSource === "present"
                    ? "bg-[#68CE9E] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1px_1px_0px_#18181B]"
                    : "text-[#18181B]/70 hover:bg-[#68CE9E]/20"
                }`}
              >
                เฉพาะคนมาเรียน ({students.filter((s) => s.attendanceStatus === "present").length})
              </button>
            </div>

            {/* Gender balance toggle */}
            <label className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] cursor-pointer hover:bg-[#FCEB95]/30 transition">
              <input
                type="checkbox"
                checked={balanceGender}
                onChange={(e) => {
                  setBalanceGender(e.target.checked);
                  sound.playPop();
                }}
                className="rounded text-[#18181B] focus:ring-amber-500 h-3.5 w-3.5"
              />
              <span className="font-black text-[#18181B]">⚖️ คละเพศ ชาย-หญิง</span>
            </label>
          </div>
        </div>
      </div>

      {/* Global Team Award Notification Toast */}
      {teamAwardToast && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white font-black text-xs sm:text-sm px-5 py-3 shadow-lg shadow-amber-500/30 animate-pop-bounce flex items-center justify-center gap-2.5">
          <Star className="h-5 w-5 fill-white" />
          <span>{teamAwardToast.text}</span>
        </div>
      )}

      {/* ─── 3. GAMIFIED 3D TEAM BATTLE CARDS GRID ─── */}
      <div
        className={`grid gap-4 transition-all duration-300 ${
          isShuffling ? "opacity-50 scale-[0.98] pointer-events-none" : "opacity-100 scale-100"
        } ${
          teams.length === 2
            ? "grid-cols-1 md:grid-cols-2"
            : teams.length === 3
            ? "grid-cols-1 md:grid-cols-3"
            : teams.length <= 4
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        }`}
      >
        {teams.map((team, idx) => {
          const IconComponent = team.icon;
          const totalStars = team.members.reduce((acc, s) => acc + s.points, 0);

          return (
            <div
              key={team.id || idx}
              className="flex flex-col justify-between overflow-hidden rounded-[2rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] shadow-[4px_4px_0px_#18181B] transition-all hover:shadow-[5.5px_5.5px_0px_#18181B] hover:-translate-y-1"
            >
              {/* Card Top / Header Bar */}
              <div>
                <div
                  className={`flex items-center justify-between px-4 py-3 font-black text-white bg-gradient-to-r ${team.headerGradient} border-b-[2.5px] border-[#18181B] shadow-xs`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {team.imgSrc ? (
                      <img src={team.imgSrc} alt={team.name} className="h-6 w-6 shrink-0 object-contain drop-shadow-xs" />
                    ) : (
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-black/20 text-white">
                        <IconComponent className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                    )}

                    {editingTeamId === team.id ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={editTeamName}
                          onChange={(e) => setEditTeamName(e.target.value)}
                          placeholder="ชื่อทีม"
                          className="w-20 sm:w-24 rounded-lg bg-white px-2 py-0.5 text-xs font-black text-slate-900 border border-amber-300 focus:outline-none"
                          autoFocus
                        />
                        <input
                          type="text"
                          value={editTeamAnimal}
                          onChange={(e) => setEditTeamAnimal(e.target.value)}
                          placeholder="ฉายาทีม"
                          className="w-20 sm:w-24 rounded-lg bg-white px-2 py-0.5 text-xs font-black text-slate-900 border border-amber-300 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditTeam(team.id)}
                          className="rounded-lg bg-emerald-500 hover:bg-emerald-600 p-1 text-white shadow-xs transition cursor-pointer"
                          title="บันทึกชื่อทีม"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditTeam}
                          className="rounded-lg bg-black/30 hover:bg-black/50 p-1 text-white shadow-xs transition cursor-pointer"
                          title="ยกเลิก"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-sm font-black tracking-tight truncate text-white drop-shadow-xs">{team.name}</span>
                        <span className="rounded-lg bg-black/25 px-2 py-0.5 text-[10px] font-black text-white shrink-0">
                          {team.animal}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartEditTeam(team)}
                          title="แก้ไขชื่อทีมและฉายา"
                          className="rounded-md p-1 hover:bg-white/20 text-white/80 hover:text-white transition cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Actions & Total Stars */}
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {/* Delete Team Button */}
                    <button
                      type="button"
                      onClick={() => handleDeleteTeam(team.id)}
                      title="ลบทีมนี้ออก (กระจายสมาชิกเข้าทีมอื่น)"
                      className="rounded-md p-1 hover:bg-rose-500/50 text-white/80 hover:text-white transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    {/* Team Total Stars Badge */}
                    {STARS_ENABLED && (
                    <div className="flex items-center gap-1 rounded-xl border-[1.5px] border-[#18181B] bg-white px-2.5 py-1 text-xs font-black text-[#18181B] shadow-[1px_1px_0px_#18181B]">
                      <Trophy className="h-3.5 w-3.5 text-amber-500" />
                      <span>★ {totalStars}</span>
                    </div>
                    )}
                  </div>
                </div>

                {/* Subheader: Member count */}
                <div className="flex items-center justify-between px-4 py-2 border-b-[2px] border-dashed border-[#18181B]/20 bg-[#FAF7EE] text-[11px] font-bold text-[#18181B]">
                  <span>สมาชิกในกลุ่ม:</span>
                  <span className="rounded-full border-[1.5px] border-[#18181B] bg-white px-2.5 py-0.5 font-mono tabular-nums text-[#18181B] font-black shadow-[1px_1px_0px_#18181B]">
                    {team.members.length} คน
                  </span>
                </div>

                {/* Member Chips List */}
                <div className="p-3 space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {team.members.length > 0 ? (
                    team.members.map((member) => {
                      const model3D = getStudent3DModel({
                        number: member.number,
                        avatar: member.avatar,
                        name: member.name,
                      });

                      return (
                        <div
                          key={member.id}
                          className="group relative flex items-center justify-between gap-2 rounded-xl border-[1.5px] border-[#18181B] bg-white p-2 shadow-[1.5px_1.5px_0px_#18181B] transition-all hover:shadow-[2.5px_2.5px_0px_#18181B]"
                        >
                          {/* Student Info Trigger */}
                          <div
                            onClick={() => onSelectStudent && onSelectStudent(member)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                          >
                            {/* Avatar or Real Photo */}
                            <div className="relative h-8 w-8 rounded-full overflow-hidden border-[1.5px] border-[#18181B] bg-amber-50 shrink-0">
                              {member.photo ? (
                                <img
                                  src={member.photo}
                                  alt={member.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <img
                                  src={model3D.src}
                                  alt={member.name}
                                  className="h-full w-full object-contain"
                                  onError={(e) => {
                                    e.currentTarget.src = "/students/primary-boy-1.png";
                                  }}
                                />
                              )}
                            </div>

                            {/* Number Tag */}
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-lg bg-[#18181B] text-[10px] font-black text-white font-mono tabular-nums">
                              {member.number}
                            </span>

                            {/* Name & Nickname */}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-black text-[#18181B] leading-tight">
                                {member.name}
                              </p>
                              {(member as { nickname?: string }).nickname && (
                                <p className="text-[10px] font-bold text-[#18181B]/60 truncate leading-none mt-0.5">
                                  ({(member as { nickname?: string }).nickname})
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Member Stars & Quick Move */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {STARS_ENABLED && (
                            <span className="text-xs font-black text-amber-600 font-mono tabular-nums">
                              ★{member.points}
                            </span>
                            )}

                            {/* Move button */}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedMoveStudentId(
                                  selectedMoveStudentId === member.id ? null : member.id
                                )
                              }
                              className="p-1 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                              title="ย้ายไปทีมอื่น"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                            </button>
                          </div>

                          {/* Move Popover */}
                          {selectedMoveStudentId === member.id && (
                            <div className="absolute top-full right-2 mt-1 z-30 flex flex-col gap-1 rounded-xl border-[2px] border-[#18181B] bg-white p-2.5 shadow-[4px_4px_0px_#18181B] animate-pop-bounce">
                              <span className="text-[10px] font-black text-slate-400 px-1">ย้ายไปทีม:</span>
                              <div className="flex flex-wrap gap-1 max-w-[180px]">
                                {teams.map((targetTeam, tIdx) => {
                                  if (tIdx === idx) return null;
                                  return (
                                    <button
                                      key={tIdx}
                                      type="button"
                                      onClick={() => handleMoveStudent(member.id, idx, tIdx)}
                                      className="rounded-lg bg-slate-100 hover:bg-amber-100 px-2 py-1 text-[11px] font-black text-slate-800 transition cursor-pointer"
                                    >
                                      {targetTeam.name.replace("ทีม ", "")}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border-2 border-dashed border-[#18181B]/20 p-6 text-center text-xs font-bold text-[#18181B]/60">
                      ยังไม่มีสมาชิกในทีมนี้
                    </div>
                  )}
                </div>
              </div>

              {/* ─── Card Bottom / Reward Buttons Suite ─── */}
              {STARS_ENABLED && (
              <div className="p-3 border-t-[2.5px] border-[#18181B] bg-[#FAF7EE] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAwardTeam(team, 1)}
                  className="flex-1 rounded-xl border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FFD700] py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
                  title="มอบ 1 ดาวให้ทุกคนในทีมนี้"
                >
                  ★ +1 ดาว
                </button>
                <button
                  type="button"
                  onClick={() => handleAwardTeam(team, 2)}
                  className="rounded-xl border-[2px] border-[#18181B] bg-[#68CE9E] hover:bg-[#52B788] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
                  title="มอบ 2 ดาวให้ทุกคนในทีมนี้"
                >
                  ★★ +2
                </button>
                <button
                  type="button"
                  onClick={() => handleAwardTeam(team, 5)}
                  className="rounded-xl border-[2px] border-[#18181B] bg-[#38BDF8] hover:bg-[#0284C7] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
                  title="มอบ 5 ดาว โบนัสทีมชนะเลิศ!"
                >
                  👑 +5
                </button>
              </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ─── 4. PRINT ONLY VIEWPORT (A4 Worksheets) ─── */}
      <div className="hidden print:block font-sans p-4">
        <div className="text-center pb-4 border-b-2 border-black">
          <h1 className="text-2xl font-black">ใบงานกิจกรรมกลุ่ม - {classroomName}</h1>
          <p className="text-sm">แบ่งจำนวน {teams.length} ทีม • รวมนักเรียน {totalAssigned} คน</p>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4">
          {teams.map((t, i) => (
            <div key={i} className="border-2 border-black rounded-lg p-3">
              <h2 className="text-base font-black border-b border-black pb-1 mb-2">
                {t.name} ({t.animal}) - {t.members.length} คน
              </h2>
              <ol className="list-decimal pl-5 text-sm space-y-1">
                {t.members.map((m, mIdx) => (
                  <li key={mIdx}>
                    [เลขที่ {m.number}] {m.name}
                  </li>
                ))}
              </ol>
              <div className="mt-4 pt-2 border-t border-dashed border-gray-400 text-xs">
                คะแนนกลุ่ม: _____________________ ข้อคิดเห็น: _____________________
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
