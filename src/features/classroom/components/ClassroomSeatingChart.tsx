"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { Student, LeaveSubType } from "../types";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { Save, RefreshCw, X, Check, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { EmptyClassroomState } from "./seating/EmptyClassroomState";
import { SeatingChartToolbar } from "./seating/SeatingChartToolbar";
import { SeatingDeskCard } from "./seating/SeatingDeskCard";
import { EmptyDeskCard } from "./seating/EmptyDeskCard";
import { MascotSprite } from "@/components/classroom/MascotSprite";
import { useMascotGaze } from "@/hooks/useGlobalMouseGaze";
import {
  assignClassroomMascots,
  MASCOTS_DATA,
  MASCOT_CATALOG_OPTIONS,
  type MascotId,
  type MascotReaction,
} from "@/lib/classroom-mascots";

export interface ClassroomSeatingChartProps {
  students: Student[];
  classId?: string;
  roomName: string;
  subjectName: string;
  teacherDisplayName?: string;
  teacherMascotId?: "T01" | "T02";
  onSelectStudent: (student: Student) => void;
  onTeacherChange?: (newTeacher: "T01" | "T02") => void;
  onChangeStudentMascot?: (studentId: string, mascotId: MascotId) => void;
  bouncingStudentId?: string | null;
  leaveSubTypes?: Record<string, LeaveSubType>;
  onLoadDemoData?: () => void;
  getAttendanceStyle?: (status?: import("../types").AttendanceStatus, leaveSubType?: LeaveSubType) => unknown;
  PixarAvatarComponent?: React.ComponentType<{ studentNumber: number; avatar: string; className?: string }>;
}

const TEACHER_QUOTES = [
  "ยินดีต้อนรับสู่ห้องเรียนจ้า! วันนี้เด็กๆ ทุกคนพร้อมเรียนไหมเอ่ย? ✨",
  "ตั้งใจเรียน ทำความดี ครูภูมิใจในตัวทุกคนนะจ๊ะ! ⭐",
  "ใครสงสัยอะไร ยกมือถามครูได้ตลอดเวลาเลยนะ! 🙋",
  "ทำแบบฝึกหัดเสร็จแล้ว ตรวจทานให้เรียบร้อยด้วยน้า 📝",
  "เก่งมากทุกคน! พยายามเข้าไว้ ครูเป็นกำลังใจให้เสมอ! 💖",
];

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ClassroomSeatingChart (Orchestrator with Interactive Teacher & 9-Dir Gaze)
 * ─────────────────────────────────────────────────────────────────────────────
 * Features:
 * - Teacher Podium / Station standing at the front of the classroom with live mouse gaze
 * - Instant Teacher character switch (ครูเมย์ T01 ⇄ ครูบอส T02) with persistent storage
 * - 9-Direction smooth gaze tracking on all student desks
 * - Interactive Mascot Picker Dialog to switch student characters easily
 * - Drag-and-drop & click-to-swap seating arrangements
 */
function ClassroomSeatingChartInner(props: ClassroomSeatingChartProps) {
  // Defensive Empty State — แยก component เพื่อให้จำนวน hooks คงที่เมื่อรายชื่อเปลี่ยน 0 ⇄ มีนักเรียน
  if (!props.students || props.students.length === 0) {
    return <EmptyClassroomState onLoadDemoData={props.onLoadDemoData} />;
  }
  return <SeatingChartBody {...props} />;
}

function SeatingChartBody({
  students,
  roomName,
  subjectName,
  teacherDisplayName,
  teacherMascotId = "T01",
  onSelectStudent,
  onTeacherChange,
  onChangeStudentMascot,
  bouncingStudentId = null,
  leaveSubTypes = {},
}: ClassroomSeatingChartProps) {
  const safeStudents = useMemo(() => students ?? [], [students]);

  // Storage key per classroom
  const storageKey = `seating_chart_order_${roomName}_${subjectName}`;

  // ─── Seating Layout State: { rows, cols } ───
  const defaultLayout = useMemo(() => {
    const count = safeStudents.length;
    if (count <= 12) return { rows: 3, cols: 4 };
    if (count <= 20) return { rows: 4, cols: 5 };
    if (count <= 24) return { rows: 4, cols: 6 };
    if (count <= 30) return { rows: 5, cols: 6 };
    if (count <= 35) return { rows: 5, cols: 7 };
    if (count <= 36) return { rows: 6, cols: 6 };
    return { rows: 6, cols: 7 };
  }, [safeStudents.length]);

  const [seatingLayout, setSeatingLayout] = useState<{ rows: number; cols: number }>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`classroom_seating_layout_${roomName}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed?.rows && parsed?.cols) return parsed;
        }
      } catch {}
    }
    return defaultLayout;
  });

  const handleLayoutChange = (newLayout: { rows: number; cols: number }) => {
    setSeatingLayout(newLayout);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`classroom_seating_layout_${roomName}`, JSON.stringify(newLayout));
      } catch {}
    }
    sound.playPop();
  };

  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [firstSelectedId, setFirstSelectedId] = useState<string | null>(null);
  const [draggedStudentId, setDraggedStudentId] = useState<string | null>(null);
  const [isOperating, setIsOperating] = useState<boolean>(false);

  // ─── 1. Teacher State ───
  const [selectedTeacherMascot, setSelectedTeacherMascot] = useState<"T01" | "T02">(() => {
    if (typeof window !== "undefined") {
      const saved = (localStorage.getItem("teacher_selected_mascot_character") ?? localStorage.getItem("teacher_selected_shinchan_character"));
      if (saved === "T01" || saved === "T02") return saved;
    }
    return teacherMascotId || "T01";
  });

  const [teacherSpeech, setTeacherSpeech] = useState<string | null>(null);
  const [teacherReaction, setTeacherReaction] = useState<MascotReaction | null>(null);

  // Sync teacher from external events or prop changes
  useEffect(() => {
    const handleSync = (e: CustomEvent<string>) => {
      if (e.detail === "T01" || e.detail === "T02") {
        setSelectedTeacherMascot(e.detail);
      }
    };
    window.addEventListener("teacher-mascot-changed", handleSync as EventListener);
    return () => window.removeEventListener("teacher-mascot-changed", handleSync as EventListener);
  }, []);

  const handleTeacherClick = () => {
    sound.playWin();
    launchConfetti();
    const randomQuote = TEACHER_QUOTES[Math.floor(Math.random() * TEACHER_QUOTES.length)];
    setTeacherSpeech(randomQuote);
    setTeacherReaction("heart");
    setTimeout(() => setTeacherReaction(null), 1800);
    setTimeout(() => setTeacherSpeech(null), 4000);
  };

  const handleSwitchTeacher = () => {
    sound.playPop();
    setSelectedTeacherMascot((prev) => {
      const next = prev === "T01" ? "T02" : "T01";
      if (typeof window !== "undefined") {
        localStorage.setItem("teacher_selected_mascot_character", next);
        window.dispatchEvent(new CustomEvent("teacher-mascot-changed", { detail: next }));
      }
      onTeacherChange?.(next);
      return next;
    });
  };

  // ─── 2. Student Mascot Assignment & Picker ───
  const [mascotOverrides, setMascotOverrides] = useState<Record<string, MascotId>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved1 = localStorage.getItem(`classroom_mascot_overrides_${roomName}`);
      const saved2 = localStorage.getItem(`teacher_hub_mascot_overrides_${roomName}`);
      const o1 = saved1 ? JSON.parse(saved1) : {};
      const o2 = saved2 ? JSON.parse(saved2) : {};
      return { ...o2, ...o1 };
    } catch {
      return {};
    }
  });

  const mascotMap = useMemo(() => {
    return assignClassroomMascots(roomName, safeStudents, mascotOverrides);
  }, [roomName, safeStudents, mascotOverrides]);

  const [targetStudentForMascot, setTargetStudentForMascot] = useState<Student | null>(null);
  const [mascotFilterTab, setMascotFilterTab] = useState<"all" | "boy" | "girl" | "teacher">("all");

  const handleSelectMascotForStudent = (studentId: string, newMascot: MascotId) => {
    setMascotOverrides((prev) => {
      const next = { ...prev, [studentId]: newMascot };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(`classroom_mascot_overrides_${roomName}`, JSON.stringify(next));
          localStorage.setItem(`teacher_hub_mascot_overrides_${roomName}`, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
    onChangeStudentMascot?.(studentId, newMascot);
    sound.playWin();
    launchConfetti();
    setTargetStudentForMascot(null);
  };

  // Timer ref for operation lock cleanup
  const opTimerRef = useRef<NodeJS.Timeout | number | null>(null);

  useEffect(() => {
    return () => {
      if (opTimerRef.current !== null) {
        clearTimeout(opTimerRef.current);
      }
    };
  }, []);

  // ─── 3. Dynamic Seat Slots Calculations ───
  const cols = seatingLayout.cols;
  const effectiveRows = Math.max(seatingLayout.rows, Math.ceil(safeStudents.length / cols));
  const totalSlots = effectiveRows * cols;
  const leftCols = Math.ceil(cols / 2);
  const rightCols = Math.floor(cols / 2);

  // Ordered slot array: each element is studentId (string) or null (empty desk)
  const [orderedSlots, setOrderedSlots] = useState<(string | null)[]>(() => {
    const currentIds = safeStudents.map((s) => s.id);
    const currentSet = new Set(currentIds);
    const capacity = Math.max(totalSlots, safeStudents.length);
    let savedSlots: (string | null)[] | null = null;
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            savedSlots = parsed;
          }
        }
      } catch {}
    }

    const initial: (string | null)[] = Array(capacity).fill(null);
    const placed = new Set<string>();

    if (savedSlots) {
      savedSlots.forEach((id, idx) => {
        if (idx < capacity && id && currentSet.has(id)) {
          initial[idx] = id;
          placed.add(id);
        }
      });
    }

    // Place remaining unassigned students
    const remaining = currentIds.filter((id) => !placed.has(id));
    let remIdx = 0;
    for (let i = 0; i < capacity && remIdx < remaining.length; i++) {
      if (!initial[i]) {
        initial[i] = remaining[remIdx++];
      }
    }
    while (remIdx < remaining.length) {
      initial.push(remaining[remIdx++]);
    }

    return initial;
  });

  // Sync if students or totalSlots change
  useEffect(() => {
    setOrderedSlots((prev) => {
      const currentIds = safeStudents.map((s) => s.id);
      const currentSet = new Set(currentIds);
      const capacity = Math.max(totalSlots, currentIds.length);
      const next: (string | null)[] = Array(capacity).fill(null);
      const placed = new Set<string>();

      prev.forEach((id, idx) => {
        if (idx < capacity && id && currentSet.has(id)) {
          next[idx] = id;
          placed.add(id);
        }
      });

      const remaining = currentIds.filter((id) => !placed.has(id));
      let remIdx = 0;
      for (let i = 0; i < capacity && remIdx < remaining.length; i++) {
        if (!next[i]) {
          next[i] = remaining[remIdx++];
        }
      }
      while (remIdx < remaining.length) {
        next.push(remaining[remIdx++]);
      }

      return next;
    });
  }, [safeStudents, totalSlots]);

  // Auto-save slots
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(storageKey, JSON.stringify(orderedSlots));
      } catch {}
    }
  }, [orderedSlots, storageKey]);

  // Memoized Student Map for O(1) lookups
  const studentMap = useMemo(
    () => new Map(safeStudents.map((s) => [s.id, s])),
    [safeStudents]
  );

  const selectedFirstStudent = firstSelectedId ? studentMap.get(firstSelectedId) : null;

  // Swap handler between two students
  const handleSwap = useCallback(
    (id1: string, id2: string) => {
      if (id1 === id2) {
        setFirstSelectedId(null);
        return;
      }
      setOrderedSlots((prev) => {
        const idx1 = prev.indexOf(id1);
        const idx2 = prev.indexOf(id2);
        if (idx1 === -1 || idx2 === -1) return prev;
        const copy = [...prev];
        copy[idx1] = id2;
        copy[idx2] = id1;
        return copy;
      });
      setFirstSelectedId(null);
      sound.playWin();
      launchConfetti();
    },
    []
  );

  // Move student to empty desk slot
  const handleMoveToEmptySlot = useCallback(
    (studentId: string, targetSlotIdx: number) => {
      setOrderedSlots((prev) => {
        const currentIdx = prev.indexOf(studentId);
        if (currentIdx === -1) return prev;
        const copy = [...prev];
        copy[currentIdx] = null;
        copy[targetSlotIdx] = studentId;
        return copy;
      });
      setFirstSelectedId(null);
      sound.playWin();
      launchConfetti();
    },
    []
  );

  // Click handler on desk
  const handleDeskClick = useCallback(
    (student: Student) => {
      if (isEditMode) {
        if (!firstSelectedId) {
          setFirstSelectedId(student.id);
          sound.playTick();
        } else {
          handleSwap(firstSelectedId, student.id);
        }
      } else {
        onSelectStudent(student);
      }
    },
    [isEditMode, firstSelectedId, handleSwap, onSelectStudent]
  );

  // Shuffle seating
  const handleShuffleSeating = () => {
    if (isOperating) return;
    setIsOperating(true);
    setOrderedSlots((prev) => {
      const occupiedIndices: number[] = [];
      const studentsToShuffle: string[] = [];
      prev.forEach((id, idx) => {
        if (id) {
          occupiedIndices.push(idx);
          studentsToShuffle.push(id);
        }
      });
      const shuffledStudents = [...studentsToShuffle].sort(() => Math.random() - 0.5);
      const copy = [...prev];
      occupiedIndices.forEach((slotIdx, i) => {
        copy[slotIdx] = shuffledStudents[i];
      });
      return copy;
    });
    sound.playWin();
    launchConfetti();
    opTimerRef.current = setTimeout(() => setIsOperating(false), 450);
  };

  // Reset to student number order
  const handleResetToNumberOrder = () => {
    if (isOperating) return;
    setIsOperating(true);
    const sorted = [...safeStudents].sort((a, b) => (a?.number ?? 0) - (b?.number ?? 0)).map((s) => s.id);
    setOrderedSlots((prev) => {
      const copy: (string | null)[] = Array(prev.length).fill(null);
      sorted.forEach((id, idx) => {
        if (idx < copy.length) copy[idx] = id;
      });
      return copy;
    });
    sound.playPop();
    opTimerRef.current = setTimeout(() => setIsOperating(false), 300);
  };

  // Sort by star points (desc)
  const handleSortByPoints = () => {
    if (isOperating) return;
    setIsOperating(true);
    const sorted = [...safeStudents].sort((a, b) => (b?.points ?? 0) - (a?.points ?? 0)).map((s) => s.id);
    setOrderedSlots((prev) => {
      const copy: (string | null)[] = Array(prev.length).fill(null);
      sorted.forEach((id, idx) => {
        if (idx < copy.length) copy[idx] = id;
      });
      return copy;
    });
    sound.playWin();
    launchConfetti();
    opTimerRef.current = setTimeout(() => setIsOperating(false), 300);
  };

  // Memoized Grid Data Calculation
  const gridData = useMemo(() => {
    const rowsList: Array<{
      rowIndex: number;
      leftDesks: Array<{ slotIndex: number; student: Student | null }>;
      rightDesks: Array<{ slotIndex: number; student: Student | null }>;
    }> = [];

    for (let r = 0; r < effectiveRows; r++) {
      const rowStart = r * cols;
      const leftDesks: Array<{ slotIndex: number; student: Student | null }> = [];
      for (let c = 0; c < leftCols; c++) {
        const slotIndex = rowStart + c;
        const studentId = orderedSlots[slotIndex];
        const student = studentId ? studentMap.get(studentId) ?? null : null;
        leftDesks.push({ slotIndex, student });
      }

      const rightDesks: Array<{ slotIndex: number; student: Student | null }> = [];
      for (let c = 0; c < rightCols; c++) {
        const slotIndex = rowStart + leftCols + c;
        const studentId = orderedSlots[slotIndex];
        const student = studentId ? studentMap.get(studentId) ?? null : null;
        rightDesks.push({ slotIndex, student });
      }

      rowsList.push({ rowIndex: r, leftDesks, rightDesks });
    }

    return {
      rowsList,
      leftCols,
      rightCols,
      cols,
    };
  }, [effectiveRows, cols, leftCols, rightCols, orderedSlots, studentMap]);
  return (
    <section className="space-y-4 rounded-[20px] border border-[var(--wc-border)] bg-white p-4 sm:p-6 shadow-[0_2px_8px_rgba(91,74,50,.08)]">
      {/* ─── Modular Toolbar ─── */}
      <SeatingChartToolbar
        layout={seatingLayout}
        onLayoutChange={handleLayoutChange}
        isEditMode={isEditMode}
        onToggleEditMode={() => {
          setIsEditMode((prev) => !prev);
          setFirstSelectedId(null);
          sound.playPop();
        }}
        onShuffle={handleShuffleSeating}
        onResetToNumber={handleResetToNumberOrder}
        onSortByPoints={handleSortByPoints}
        isOperating={isOperating}
      />

      {/* Edit Mode Instruction Banner */}
      {isEditMode && (
        <div className="rounded-[1.6rem] border border-[var(--wc-border)] bg-[var(--wc-wash-butter)] p-3 text-center text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] animate-pulse">
          {firstSelectedId && selectedFirstStudent ? (
            <span>
              🎯 เลือกโต๊ะของ <strong>{selectedFirstStudent.name} (#{selectedFirstStudent.number})</strong> แล้ว!
              👉 คลิกโต๊ะนักเรียนอีกคนเพื่อสลับที่นั่งกันได้ทันที หรือคลิกซ้ำเพื่อยกเลิก
            </span>
          ) : (
            <span>
              💡 โหมดสลับโต๊ะ: คลิกโต๊ะนักเรียนคนที่ 1 แล้วคลิกโต๊ะคนที่ 2 เพื่อสลับที่นั่ง (หรือลากปล่อยโต๊ะได้เลย)
            </span>
          )}
        </div>
      )}

      {/* ─── Front-of-Classroom Section: Blackboard & Interactive Teacher Station ─── */}
      <div className="mx-auto flex flex-col md:flex-row items-center justify-center gap-4 sm:gap-6 max-w-4xl pt-2 pb-2">
        {/* Left/Center: 3D Classroom Chalkboard (กระดานดำหน้าชั้นเรียน) */}
        <div className="flex-1 flex flex-col items-center justify-center rounded-[20px] border border-[var(--wc-border)] bg-[#0E3D30] px-6 py-4 text-center shadow-[0_2px_8px_rgba(91,74,50,.08)] relative overflow-hidden min-h-[110px] w-full">
          {/* Subtle chalkboard texture sheen */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-4 bg-white/10 blur-xs" />
          
          <div className="flex items-center gap-2.5 text-sm sm:text-base font-semibold tracking-wide text-emerald-100">
            <span className="text-lg">📋</span>
            <span>
              กระดานดำหน้าชั้นเรียน ({roomName} · {subjectName})
            </span>
            <span className="text-xs text-emerald-300 font-normal">✏️</span>
          </div>
          <p className="text-[11px] sm:text-xs text-emerald-200/90 font-bold mt-1">
            ยินดีต้อนรับนักเรียนทุกคน · บรรยากาศการเรียนรู้แสนสนุก
          </p>

          {/* Chalk tray & chalk stick */}
          <div className="mt-2.5 flex items-center justify-center gap-2 w-40 h-2.5 rounded-full border border-[var(--wc-border)] bg-[#C89D7C] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            <div className="w-6 h-1.5 rounded-full bg-white border border-[var(--wc-border)]" />
            <div className="w-5 h-1.5 rounded-full bg-[var(--wc-wash-butter)] border border-[var(--wc-border)]" />
            <div className="w-4 h-1.5 rounded-full bg-[#38BDF8] border border-[var(--wc-border)]" />
          </div>
        </div>

        {/* Right: Teacher Station / Podium with Live 9-Direction Gaze Mascot */}
        <div
          
          className="relative flex flex-col items-center justify-end select-none group/teacher cursor-pointer shrink-0"
          onClick={handleTeacherClick}
        >
          {/* Interactive Speech Toast Bubble */}
          <AnimatePresence>
            {teacherSpeech && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.9 }}
                className="absolute -top-14 z-50 flex items-center gap-1.5 rounded-[1.2rem] bg-white px-4 py-2 shadow-[0_2px_8px_rgba(91,74,50,.08)] border border-[var(--wc-border)] text-xs font-semibold text-[var(--wc-text-primary)] whitespace-nowrap"
              >
                <span>💬</span>
                <span>{teacherSpeech}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Teacher Mascot */}
          <div className="relative flex items-end justify-center h-28 sm:h-32 -mb-4 z-10">
            <MascotSprite
              id={selectedTeacherMascot}
              size={145}
              direction={4}
              reaction={teacherReaction}
              className="drop-shadow-[0_10px_20px_rgba(0,0,0,0.22)] transition-transform group-hover/teacher:scale-105"
            />
          </div>

          {/* Teacher Wooden Podium (แท่นสอนคุณครู) */}
          <div className="relative z-20 flex flex-col items-center rounded-[1.6rem] border border-[var(--wc-border)] bg-white px-4 py-2.5 text-center shadow-[0_2px_8px_rgba(91,74,50,.08)] text-[var(--wc-text-primary)] min-w-[180px]">
            {/* Lectern mic & paper */}
            <div className="flex items-center justify-between w-full text-[10px] text-[var(--wc-text-primary)]/70 mb-0.5 px-1 font-bold">
              <span>🎙️ แท่นสอน</span>
              <span>📖</span>
            </div>

            {/* Teacher Name Badge */}
            <span className="text-sm font-semibold text-[var(--wc-text-primary)] flex items-center gap-1">
              <span>🧑‍🏫</span>
              <span>
                {teacherDisplayName
                  ? (teacherDisplayName.startsWith("ครู") || teacherDisplayName.startsWith("คุณครู")
                      ? teacherDisplayName
                      : `คุณครู${teacherDisplayName}`)
                  : (selectedTeacherMascot === "T01" ? "คุณครูเมย์" : "คุณครูบอส")}
              </span>
            </span>
            <span className="text-[10px] text-[var(--wc-text-primary)]/70 font-bold truncate max-w-[160px]">
              ครูประจำชั้น
            </span>

            {/* Quick Switch Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSwitchTeacher();
              }}
              title="สลับครูผู้หญิง ⇄ ครูผู้ชาย"
              className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] font-semibold px-3 py-1 text-[10px] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)]  transition-all cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5 stroke-[2.5]" />
              <span>สลับตัวละคร ({selectedTeacherMascot === "T01" ? "ครูชาย" : "ครูหญิง"})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ─── Grid ผังโต๊ะเรียน ─── */}
      <div className="min-w-[780px] space-y-6 sm:space-y-8 pt-6 sm:pt-8 overflow-x-auto pb-6 px-2">
        {gridData.rowsList.map(({ rowIndex, leftDesks, rightDesks }) => {
          return (
            <div
              key={`desk-row-${rowIndex}`}
              className="grid items-end gap-3 sm:gap-4 relative"
              style={{
                zIndex: 10 + (gridData.rowsList.length - rowIndex),
                gridTemplateColumns: `repeat(${gridData.leftCols}, minmax(0, 1fr)) 3.5rem repeat(${gridData.rightCols}, minmax(0, 1fr))`,
              }}
            >
              {/* Left group of desks */}
              {leftDesks.map(({ slotIndex, student }, colIdx) =>
                student ? (
                  <SeatingDeskCard
                    key={student.id}
                    student={student}
                    gridColumn={colIdx + 1}
                    isEditMode={isEditMode}
                    isSelected={firstSelectedId === student.id}
                    isBouncing={bouncingStudentId === student.id}
                    mascotId={mascotMap[student.id]}
                    leaveSubType={leaveSubTypes?.[student.id]}
                    onDragStart={(id) => setDraggedStudentId(id)}
                    onDrop={(targetId) => {
                      if (draggedStudentId) {
                        handleSwap(draggedStudentId, targetId);
                        setDraggedStudentId(null);
                      }
                    }}
                    onClick={handleDeskClick}
                    onChangeMascotClick={(s) => setTargetStudentForMascot(s)}
                  />
                ) : (
                  <EmptyDeskCard
                    key={`empty-desk-${slotIndex}`}
                    gridColumn={colIdx + 1}
                    seatNumber={slotIndex + 1}
                    isEditMode={isEditMode}
                    onDrop={() => {
                      if (draggedStudentId) {
                        handleMoveToEmptySlot(draggedStudentId, slotIndex);
                        setDraggedStudentId(null);
                      }
                    }}
                    onClick={() => {
                      if (isEditMode && firstSelectedId) {
                        handleMoveToEmptySlot(firstSelectedId, slotIndex);
                      }
                    }}
                  />
                )
              )}

              {/* Central Aisle (ทางเดินกลางห้องเรียน) */}
              <div
                aria-hidden="true"
                className="flex flex-col items-center justify-center self-stretch rounded-[1.4rem] border-[2px] border-dashed border-[var(--wc-border)] bg-[var(--wc-paper-grain)] text-[11px] font-semibold text-[var(--wc-text-primary)]/80 py-4 px-1 relative select-none"
                style={{ gridColumn: gridData.leftCols + 1 }}
              >
                <span className="text-xs mb-1">🚶‍♂️</span>
                <span className="text-[10px] [writing-mode:vertical-rl] tracking-widest font-semibold">
                  ทางเดิน
                </span>
                <span className="text-[10px] text-[var(--wc-text-primary)]/60 mt-1">↕</span>
              </div>

              {/* Right group of desks */}
              {rightDesks.map(({ slotIndex, student }, colIdx) =>
                student ? (
                  <SeatingDeskCard
                    key={student.id}
                    student={student}
                    gridColumn={gridData.leftCols + 2 + colIdx}
                    isEditMode={isEditMode}
                    isSelected={firstSelectedId === student.id}
                    isBouncing={bouncingStudentId === student.id}
                    mascotId={mascotMap[student.id]}
                    leaveSubType={leaveSubTypes?.[student.id]}
                    onDragStart={(id) => setDraggedStudentId(id)}
                    onDrop={(targetId) => {
                      if (draggedStudentId) {
                        handleSwap(draggedStudentId, targetId);
                        setDraggedStudentId(null);
                      }
                    }}
                    onClick={handleDeskClick}
                    onChangeMascotClick={(s) => setTargetStudentForMascot(s)}
                  />
                ) : (
                  <EmptyDeskCard
                    key={`empty-desk-${slotIndex}`}
                    gridColumn={gridData.leftCols + 2 + colIdx}
                    seatNumber={slotIndex + 1}
                    isEditMode={isEditMode}
                    onDrop={() => {
                      if (draggedStudentId) {
                        handleMoveToEmptySlot(draggedStudentId, slotIndex);
                        setDraggedStudentId(null);
                      }
                    }}
                    onClick={() => {
                      if (isEditMode && firstSelectedId) {
                        handleMoveToEmptySlot(firstSelectedId, slotIndex);
                      }
                    }}
                  />
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Footer info */}
      <div className="flex items-center justify-between text-xs font-bold text-amber-950/80 pt-2 border-t border-amber-950/15">
        <span>
          ผังโต๊ะเรียนแบบมีทางเดินกลางห้อง ({seatingLayout.rows} แถว x {seatingLayout.cols} โต๊ะ · รวม {seatingLayout.rows * seatingLayout.cols} ที่นั่ง)
        </span>
        <span className="inline-flex items-center gap-1">
          <Save className="h-3 w-3" strokeWidth={1.75} />
          <span>บันทึกผังที่นั่งอัตโนมัติ</span>
        </span>
      </div>

      {/* ─── Mascot Character Selector Dialog (เปลี่ยนตัวละคร) ─── */}
      <AnimatePresence>
        {targetStudentForMascot && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl border-4 border-amber-300 p-6 flex flex-col max-h-[90vh] overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-amber-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-100 text-xl text-indigo-800">
                    🎭
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-800">
                      เปลี่ยนตัวละครมาสคอต: {targetStudentForMascot.name} (#{targetStudentForMascot.number})
                    </h3>
                    <p className="text-xs font-bold text-slate-500">
                      เลือกลายเส้นมาสคอตที่คุณครูหรือนักเรียนชื่นชอบ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTargetStudentForMascot(null)}
                  className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs Filter */}
              <div className="flex items-center gap-2 mt-4 px-1">
                {(
                  [
                    { id: "all", label: "🌟 ทั้งหมด (8 ตัวละคร)" },
                    { id: "boy", label: "👦 นักเรียนชาย" },
                    { id: "girl", label: "👧 นักเรียนหญิง" },
                    { id: "teacher", label: "🧑‍🏫 คุณครู" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMascotFilterTab(tab.id);
                      sound.playPop();
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      mascotFilterTab === tab.id
                        ? "bg-amber-400 text-amber-950 shadow-xs ring-2 ring-amber-300"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Mascot Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 overflow-y-auto p-1 max-h-[52vh]">
                {MASCOT_CATALOG_OPTIONS.filter(
                  (m) => mascotFilterTab === "all" || m.group === mascotFilterTab
                ).map((opt) => {
                  const currentMascotId = mascotMap[targetStudentForMascot.id] || "B01";
                  const isSelected = currentMascotId === opt.id;

                  return (
                    <motion.button
                      key={opt.id}
                      type="button"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleSelectMascotForStudent(targetStudentForMascot.id, opt.id)}
                      className={`flex flex-col items-center rounded-2xl p-3 border-2 transition cursor-pointer text-center relative ${
                        isSelected
                          ? "bg-amber-50 border-amber-500 shadow-md ring-3 ring-amber-300/80"
                          : "bg-white border-slate-200 hover:border-amber-300 hover:bg-amber-50/50"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-2 right-2 rounded-full bg-emerald-600 text-white p-0.5 shadow-xs">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                      <div className="h-24 w-24 flex items-center justify-center">
                        <MascotSprite id={opt.id} size={90} direction={4} />
                      </div>
                      <span className="mt-2 text-sm font-semibold text-slate-800">{opt.name}</span>
                      <span className="text-[11px] font-bold text-slate-500">{opt.personality}</span>
                      <span className={`mt-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${opt.badgeBg}`}>
                        {opt.group === "teacher" ? "คุณครู" : opt.group === "boy" ? "นักเรียนชาย" : "นักเรียนหญิง"}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * Export wrapped with ErrorBoundary for bulletproof stability.
 */
export const ClassroomSeatingChart = (props: ClassroomSeatingChartProps) => {
  return (
    <ErrorBoundary featureName="ผังที่นั่งห้องเรียน 3D">
      <ClassroomSeatingChartInner {...props} />
    </ErrorBoundary>
  );
};
