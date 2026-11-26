"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  X,
  MapPin,
  Check,
  AlertCircle,
  Home,
  BookOpen,
  Edit3,
  Printer,
  LayoutGrid,
  CalendarDays,
  ExternalLink,
  RotateCcw,
  Sparkles,
  ChevronRight,
  ClipboardCheck,
  ArrowRight,
} from "lucide-react";
import {
  type TimetableSlot,
  type DayOfWeek,
  type DemoClassroomItem,
  getStoredDemoTimetableSlots,
  saveStoredDemoTimetableSlots,
  getStoredDemoClassrooms,
  INITIAL_DEMO_TIMETABLE_SLOTS,
} from "@/lib/demo-classroom-data";
import { sound } from "@/lib/sound";

interface WeeklyTimetableModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSlotsUpdated?: () => void;
}

// ─── DAY METADATA (ตามสีประจำวันของไทย) ───
export interface DayMeta {
  dayNum: DayOfWeek;
  name: string;
  shortName: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  accentBg: string;
  dotColor: string;
}

export const THAI_DAYS: Record<DayOfWeek, DayMeta> = {
  1: {
    dayNum: 1,
    name: "วันจันทร์",
    shortName: "จ.",
    badgeBg: "bg-amber-100/90",
    badgeText: "text-amber-900",
    borderColor: "border-amber-200",
    accentBg: "bg-amber-500",
    dotColor: "bg-amber-400",
  },
  2: {
    dayNum: 2,
    name: "วันอังคาร",
    shortName: "อ.",
    badgeBg: "bg-pink-100/90",
    badgeText: "text-pink-900",
    borderColor: "border-pink-200",
    accentBg: "bg-pink-500",
    dotColor: "bg-pink-400",
  },
  3: {
    dayNum: 3,
    name: "วันพุธ",
    shortName: "พ.",
    badgeBg: "bg-emerald-100/90",
    badgeText: "text-emerald-900",
    borderColor: "border-emerald-200",
    accentBg: "bg-emerald-500",
    dotColor: "bg-emerald-400",
  },
  4: {
    dayNum: 4,
    name: "วันพฤหัสบดี",
    shortName: "พฤ.",
    badgeBg: "bg-orange-100/90",
    badgeText: "text-orange-900",
    borderColor: "border-orange-200",
    accentBg: "bg-orange-500",
    dotColor: "bg-orange-400",
  },
  5: {
    dayNum: 5,
    name: "วันศุกร์",
    shortName: "ศ.",
    badgeBg: "bg-sky-100/90",
    badgeText: "text-sky-900",
    borderColor: "border-sky-200",
    accentBg: "bg-sky-500",
    dotColor: "bg-sky-400",
  },
  6: {
    dayNum: 6,
    name: "วันเสาร์",
    shortName: "ส.",
    badgeBg: "bg-purple-100/90",
    badgeText: "text-purple-900",
    borderColor: "border-purple-200",
    accentBg: "bg-purple-500",
    dotColor: "bg-purple-400",
  },
  7: {
    dayNum: 7,
    name: "วันอาทิตย์",
    shortName: "อา.",
    badgeBg: "bg-rose-100/90",
    badgeText: "text-rose-900",
    borderColor: "border-rose-200",
    accentBg: "bg-rose-500",
    dotColor: "bg-rose-400",
  },
};

// ─── STANDARD PERIOD PRESETS ───
export interface StandardPeriodPreset {
  periodNumber: number;
  label: string;
  shortLabel: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
}

export const STANDARD_PERIOD_PRESETS: StandardPeriodPreset[] = [
  { periodNumber: 1, label: "คาบที่ 1 (08:30 - 09:20)", shortLabel: "คาบ 1", startTime: "08:30", endTime: "09:20" },
  { periodNumber: 2, label: "คาบที่ 2 (09:20 - 10:10)", shortLabel: "คาบ 2", startTime: "09:20", endTime: "10:10" },
  { periodNumber: 3, label: "คาบที่ 3 (10:20 - 11:10)", shortLabel: "คาบ 3", startTime: "10:20", endTime: "11:10" },
  { periodNumber: 4, label: "คาบที่ 4 (11:10 - 12:00)", shortLabel: "คาบ 4", startTime: "11:10", endTime: "12:00" },
  { periodNumber: 5, label: "คาบที่ 5 (13:00 - 13:50)", shortLabel: "คาบ 5", startTime: "13:00", endTime: "13:50" },
  { periodNumber: 6, label: "คาบที่ 6 (13:50 - 14:40)", shortLabel: "คาบ 6", startTime: "13:50", endTime: "14:40" },
  { periodNumber: 7, label: "คาบที่ 7 (14:40 - 15:30)", shortLabel: "คาบ 7", startTime: "14:40", endTime: "15:30" },
];

// Helper: แปลงเวลา HH:mm เป็นนาที
function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(":").map((v) => parseInt(v, 10) || 0);
  return h * 60 + m;
}

// Helper: เพิ่มนาทีให้กับเวลา HH:mm
function addMinutesToTime(timeStr: string, minutes: number): string {
  const [h, m] = timeStr.split(":").map((v) => parseInt(v, 10) || 0);
  const total = h * 60 + m + minutes;
  const newH = Math.floor(total / 60) % 24;
  const newM = total % 60;
  return `${String(newH).padStart(2, "0")}:${String(newM).padStart(2, "0")}`;
}

// Helper: ดึงวันปัจจุบัน (1 = จันทร์ .. 7 = อาทิตย์)
function getCurrentDayOfWeek(): DayOfWeek {
  const d = new Date().getDay();
  return (d === 0 ? 7 : d) as DayOfWeek;
}

export const WeeklyTimetableModal: React.FC<WeeklyTimetableModalProps> = ({
  isOpen,
  onClose,
  onSlotsUpdated,
}) => {
  // Data State
  const [slots, setSlots] = useState<TimetableSlot[]>(() => getStoredDemoTimetableSlots());
  const [classrooms, setClassrooms] = useState<DemoClassroomItem[]>(() => getStoredDemoClassrooms());

  // UI View Modes
  const [viewMode, setViewMode] = useState<"grid" | "day">("grid");
  const [activeDayTab, setActiveDayTab] = useState<DayOfWeek>(() => {
    const today = getCurrentDayOfWeek();
    return today >= 1 && today <= 5 ? today : 1;
  });

  // Modal / Form state for Add / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);

  // Form Fields
  const [formClassId, setFormClassId] = useState<string>("demo-room-1");
  const [formCustomSubject, setFormCustomSubject] = useState("");
  const [formCustomRoom, setFormCustomRoom] = useState("");
  const [formDay, setFormDay] = useState<DayOfWeek>(1);
  const [formPeriodNum, setFormPeriodNum] = useState<number>(1);
  const [formStartTime, setFormStartTime] = useState("08:30");
  const [formEndTime, setFormEndTime] = useState("09:20");
  const [formBuildingRoom, setFormBuildingRoom] = useState("");
  const [formColorTag, setFormColorTag] = useState<string>("amber");
  const [formIsHomeroom, setFormIsHomeroom] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  // Current live clock for highlight
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (isOpen) {
      setSlots(getStoredDemoTimetableSlots());
      const freshClassrooms = getStoredDemoClassrooms();
      setClassrooms(freshClassrooms);
      if (freshClassrooms.length > 0 && !freshClassrooms.some((c) => c.id === formClassId)) {
        setFormClassId(freshClassrooms[0].id);
      }
      setNow(new Date());
    }
  }, [isOpen, formClassId]);

  // Periodic clock update
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Real-time conflict checking
  useEffect(() => {
    if (!isFormOpen) {
      setConflictWarning(null);
      return;
    }
    const startMin = timeToMinutes(formStartTime);
    const endMin = timeToMinutes(formEndTime);

    const conflict = slots.find((s) => {
      if (s.id === editingSlotId) return false;
      if (s.dayOfWeek !== formDay) return false;
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      // Check overlap
      const hasTimeOverlap = Math.max(startMin, sStart) < Math.min(endMin, sEnd);
      const hasPeriodOverlap = s.periodNumber === formPeriodNum;
      return hasTimeOverlap || hasPeriodOverlap;
    });

    if (conflict) {
      setConflictWarning(
        `เวลาหรือคาบนี้ตรงกับ: ห้อง ${conflict.roomName} (${conflict.subjectName}) เวลา ${conflict.startTime} - ${conflict.endTime} น.`
      );
    } else {
      setConflictWarning(null);
    }
  }, [formDay, formStartTime, formEndTime, formPeriodNum, editingSlotId, slots, isFormOpen]);


  const openAddSlot = (defaultDay?: DayOfWeek, defaultPeriod?: number, defaultStartTime?: string, defaultEndTime?: string) => {
    setEditingSlotId(null);
    const targetDay = defaultDay || (activeDayTab >= 1 && activeDayTab <= 5 ? activeDayTab : 1);
    setFormDay(targetDay);
    const targetPeriod = defaultPeriod || 1;
    setFormPeriodNum(targetPeriod);

    const preset = STANDARD_PERIOD_PRESETS.find((p) => p.periodNumber === targetPeriod);
    setFormStartTime(defaultStartTime || preset?.startTime || "08:30");
    setFormEndTime(defaultEndTime || preset?.endTime || "09:20");

    const defaultClass = classrooms[0];
    if (defaultClass) {
      setFormClassId(defaultClass.id);
      setFormCustomSubject(defaultClass.subjectName);
      setFormCustomRoom(defaultClass.roomName);
      setFormBuildingRoom(defaultClass.buildingRoom || "");
      setFormColorTag(defaultClass.colorTag || "amber");
      setFormIsHomeroom(defaultClass.isHomeroom || false);
    } else {
      setFormClassId("custom");
      setFormCustomSubject("");
      setFormCustomRoom("");
      setFormBuildingRoom("");
      setFormColorTag("amber");
      setFormIsHomeroom(false);
    }

    setIsFormOpen(true);
    sound?.playPop?.();
  };

  const openEditSlot = (slot: TimetableSlot) => {
    setEditingSlotId(slot.id);
    setFormClassId(slot.classId || "custom");
    setFormCustomRoom(slot.roomName);
    setFormCustomSubject(slot.subjectName);
    setFormDay(slot.dayOfWeek);
    setFormPeriodNum(slot.periodNumber);
    setFormStartTime(slot.startTime);
    setFormEndTime(slot.endTime);
    setFormBuildingRoom(slot.buildingRoom || "");
    setFormColorTag(slot.colorTag || "amber");
    setFormIsHomeroom(slot.isHomeroomPeriod || false);
    setIsFormOpen(true);
    sound?.playPop?.();
  };

  const handleClassSelect = (classId: string) => {
    setFormClassId(classId);
    if (classId === "custom") {
      setFormCustomSubject("");
      setFormCustomRoom("");
    } else {
      const cls = classrooms.find((c) => c.id === classId);
      if (cls) {
        setFormCustomSubject(cls.subjectName);
        setFormCustomRoom(cls.roomName);
        if (cls.buildingRoom) setFormBuildingRoom(cls.buildingRoom);
        if (cls.colorTag) setFormColorTag(cls.colorTag);
        if (cls.isHomeroom) setFormIsHomeroom(true);
      }
    }
  };

  const applyPeriodPreset = (preset: StandardPeriodPreset) => {
    setFormPeriodNum(preset.periodNumber);
    setFormStartTime(preset.startTime);
    setFormEndTime(preset.endTime);
    sound?.playTick?.();
  };

  const handleAddDuration = (minutes: number) => {
    const newEnd = addMinutesToTime(formStartTime, minutes);
    setFormEndTime(newEnd);
    sound?.playTick?.();
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = formClassId === "custom";
    const selectedClass = classrooms.find((c) => c.id === formClassId);

    const roomName = isCustom
      ? formCustomRoom.trim() || "กิจกรรม"
      : selectedClass?.roomName || formCustomRoom || "ห้องเรียน";
    const subjectName = isCustom
      ? formCustomSubject.trim() || "คาบกิจกรรม/พัฒนาผู้เรียน"
      : selectedClass?.subjectName || formCustomSubject || "วิชาเรียน";

    if (editingSlotId) {
      // Update existing
      const updated = slots.map((s) => {
        if (s.id !== editingSlotId) return s;
        return {
          ...s,
          classId: formClassId,
          roomName,
          subjectName,
          dayOfWeek: formDay,
          periodNumber: formPeriodNum,
          startTime: formStartTime,
          endTime: formEndTime,
          buildingRoom: formBuildingRoom.trim(),
          colorTag: formColorTag,
          isHomeroomPeriod: formIsHomeroom,
        };
      });
      setSlots(updated);
      saveStoredDemoTimetableSlots(updated);
    } else {
      // Add new
      const newSlot: TimetableSlot = {
        id: `slot-${Date.now()}`,
        classId: formClassId,
        roomName,
        subjectName,
        dayOfWeek: formDay,
        periodNumber: formPeriodNum,
        startTime: formStartTime,
        endTime: formEndTime,
        buildingRoom: formBuildingRoom.trim(),
        colorTag: formColorTag,
        isHomeroomPeriod: formIsHomeroom,
      };
      const updated = [...slots, newSlot];
      setSlots(updated);
      saveStoredDemoTimetableSlots(updated);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("timetable_slots_updated"));
    }
    setIsFormOpen(false);
    setEditingSlotId(null);
    sound?.playWin?.();
    onSlotsUpdated?.();
  };

  const handleDeleteSlot = (slotId: string) => {
    if (!window.confirm("คุณครูต้องการลบคาบสอนนี้ออกจากตารางใช่หรือไม่?")) return;
    const updated = slots.filter((s) => s.id !== slotId);
    setSlots(updated);
    saveStoredDemoTimetableSlots(updated);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("timetable_slots_updated"));
    }
    if (editingSlotId === slotId) {
      setIsFormOpen(false);
      setEditingSlotId(null);
    }
    sound?.playPop?.();
    onSlotsUpdated?.();
  };

  const handleResetToDefault = () => {
    if (
      !window.confirm(
        "ต้องการคืนค่าตารางสอนเป็นค่าเริ่มต้นมาตรฐานหรือไม่? การเปลี่ยนแปลงล่าสุดจะถูกแทนที่ด้วยข้อมูลตัวอย่างเริ่มต้น"
      )
    )
      return;
    setSlots(INITIAL_DEMO_TIMETABLE_SLOTS);
    saveStoredDemoTimetableSlots(INITIAL_DEMO_TIMETABLE_SLOTS);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("timetable_slots_updated"));
    }
    sound?.playWin?.();
    onSlotsUpdated?.();
  };

  const handleNavigateClassroom = (classId: string, action?: "attendance" | "view") => {
    const targetUrl = `/dashboard/classroom?room=${encodeURIComponent(classId)}${
      action === "attendance" ? "&tool=attendance" : ""
    }`;
    window.location.href = targetUrl;
    onClose();
  };

  const handlePrint = () => {
    window.print();
  };

  // ─── DERIVED METRICS ───
  const currentDayNum = getCurrentDayOfWeek();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Check if a slot is currently teaching live right now
  const isSlotLiveNow = (slot: TimetableSlot) => {
    if (slot.dayOfWeek !== currentDayNum) return false;
    const sStart = timeToMinutes(slot.startTime);
    const sEnd = timeToMinutes(slot.endTime);
    return currentMinutes >= sStart && currentMinutes <= sEnd;
  };

  const todaySlots = useMemo(() => {
    return slots
      .filter((s) => s.dayOfWeek === currentDayNum)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [slots, currentDayNum]);

  const activeLiveSlot = useMemo(() => {
    return todaySlots.find(isSlotLiveNow) || null;
  }, [todaySlots, currentMinutes]);

  const uniqueRoomsCount = useMemo(() => {
    const set = new Set(slots.map((s) => s.roomName));
    return set.size;
  }, [slots]);

  // Color tag styling helper
  const getColorStyles = (tag?: string) => {
    switch (tag) {
      case "emerald":
        return "bg-emerald-50/95 border-emerald-300 text-emerald-950 hover:border-emerald-400";
      case "indigo":
        return "bg-indigo-50/95 border-indigo-300 text-indigo-950 hover:border-indigo-400";
      case "sky":
        return "bg-sky-50/95 border-sky-300 text-sky-950 hover:border-sky-400";
      case "purple":
        return "bg-purple-50/95 border-purple-300 text-purple-950 hover:border-purple-400";
      case "rose":
        return "bg-rose-50/95 border-rose-300 text-rose-950 hover:border-rose-400";
      case "amber":
      default:
        return "bg-amber-50/95 border-amber-300 text-amber-950 hover:border-amber-400";
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in select-none">
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 12 }}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
        className="relative w-full max-w-6xl rounded-3xl bg-white shadow-2xl border border-slate-200/90 flex flex-col max-h-[94vh] overflow-hidden"
      >
        {/* ═══════════════════════════════════════════════════
            1. TOP HEADER (MODERN & AIRY)
            ═══════════════════════════════════════════════════ */}
        <div className="flex flex-wrap items-center justify-between border-b border-slate-100 bg-gradient-to-r from-amber-50/70 via-white to-sky-50/50 px-4 sm:px-6 py-3.5 gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-400/90 text-amber-950 shadow-xs text-xl font-bold">
              📅
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  ตารางสอนคุณครู (Teacher Timetable)
                </h2>
                {activeLiveSlot && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 text-white px-2.5 py-0.5 text-[10px] font-black animate-pulse shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    กำลังสอน: {activeLiveSlot.roomName}
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-slate-500">
                กำหนดเวลาเรียนอิสระ ดูตารางรวมสัปดาห์ พร้อมระบบเตือนและพิมพ์ตารางสอน A4
              </p>
            </div>
          </div>

          {/* Action Header Buttons */}
          <div className="flex items-center gap-2">
            {/* View Switcher Toggle */}
            <div className="flex items-center rounded-2xl bg-slate-100/90 p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setViewMode("grid");
                  sound?.playTick?.();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>ตารางรวม 5 วัน</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("day");
                  sound?.playTick?.();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                  viewMode === "day"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>กำหนดการรายวัน</span>
              </button>
            </div>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition active:scale-95 cursor-pointer"
              title="พิมพ์ตารางสอนขนาด A4 แนวนอน"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">พิมพ์ตาราง</span>
            </button>

            {/* Add Slot Button (No duplicate +) */}
            <button
              type="button"
              onClick={() => openAddSlot()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-black text-white shadow-xs transition active:scale-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>ลงคาบสอน</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer ml-1"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════
            2. QUICK SUMMARY BAR (ไม่รกตา แต่ได้ข้อมูลครบ)
            ═══════════════════════════════════════════════════ */}
        <div className="flex flex-wrap items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 sm:px-6 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-bold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>รวม {slots.length} คาบสอน/สัปดาห์</span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-amber-500" />
              <span>สอนทั้งหมด {uniqueRoomsCount} ห้องเรียน</span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-500" />
              <span>วันนี้มี {todaySlots.length} คาบสอน</span>
            </span>
          </div>

          <div className="flex items-center gap-2 mt-1 sm:mt-0">
            <button
              type="button"
              onClick={handleResetToDefault}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition cursor-pointer"
              title="กู้คืนตารางสอนเป็นค่าเริ่มต้น"
            >
              <RotateCcw className="h-3 w-3" />
              <span>คืนค่าเริ่มต้น</span>
            </button>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════
            3. MAIN CONTENT: DUAL VIEW (GRID OR DAY TIMELINE)
            ═══════════════════════════════════════════════════ */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {viewMode === "grid" ? (
            /* ─────────────────────────────────────────────────
               MODE A: WEEKLY MATRIX GRID (ตารางรวม 5 วัน)
               ───────────────────────────────────────────────── */
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse min-w-[850px] text-xs">
                    {/* Header Columns: Periods & Times */}
                    <thead>
                      <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700">
                        <th className="p-2.5 text-center font-black w-24 border-r border-slate-200 bg-slate-200/50">
                          วัน / คาบ
                        </th>
                        {STANDARD_PERIOD_PRESETS.slice(0, 4).map((p) => (
                          <th
                            key={p.periodNumber}
                            className="p-2 text-center font-bold border-r border-slate-200 min-w-[105px]"
                          >
                            <div className="font-black text-slate-800">{p.shortLabel}</div>
                            <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                              {p.startTime} - {p.endTime}
                            </div>
                          </th>
                        ))}

                        {/* Lunch Break Column */}
                        <th className="p-1.5 text-center font-black w-14 border-r border-slate-200 bg-amber-50/80 text-amber-900">
                          <div className="text-[11px]">🍱</div>
                          <div className="text-[9px] font-bold mt-0.5 tracking-tighter">
                            พักกลางวัน
                          </div>
                          <div className="text-[8px] text-amber-700/80">12:00-13:00</div>
                        </th>

                        {/* Afternoon Periods */}
                        {STANDARD_PERIOD_PRESETS.slice(4).map((p) => (
                          <th
                            key={p.periodNumber}
                            className="p-2 text-center font-bold border-r border-slate-200 min-w-[105px]"
                          >
                            <div className="font-black text-slate-800">{p.shortLabel}</div>
                            <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                              {p.startTime} - {p.endTime}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>

                    {/* Body: Monday to Friday Rows */}
                    <tbody className="divide-y divide-slate-100">
                      {([1, 2, 3, 4, 5] as DayOfWeek[]).map((dayNum) => {
                        const dayMeta = THAI_DAYS[dayNum];
                        const isToday = currentDayNum === dayNum;

                        return (
                          <tr
                            key={dayNum}
                            className={`transition hover:bg-slate-50/50 ${
                              isToday ? "bg-amber-50/20" : ""
                            }`}
                          >
                            {/* Day Header Cell */}
                            <td className="p-2.5 text-center border-r border-slate-200 bg-slate-50/60 align-middle">
                              <div
                                className={`inline-flex flex-col items-center justify-center rounded-xl px-2 py-1.5 border shadow-2xs w-full ${dayMeta.badgeBg} ${dayMeta.borderColor} ${dayMeta.badgeText}`}
                              >
                                <span className="font-black text-xs leading-none">
                                  {dayMeta.name}
                                </span>
                                {isToday && (
                                  <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-amber-500 text-white px-1.5 py-0.2 text-[9px] font-black">
                                    ⭐ วันนี้
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Morning Periods 1-4 */}
                            {STANDARD_PERIOD_PRESETS.slice(0, 4).map((period) => {
                              // Find matching slot for this day and period
                              const slot = slots.find(
                                (s) =>
                                  s.dayOfWeek === dayNum &&
                                  (s.periodNumber === period.periodNumber ||
                                    s.startTime === period.startTime)
                              );
                              const isLive = slot ? isSlotLiveNow(slot) : false;

                              return (
                                <td
                                  key={period.periodNumber}
                                  className="p-1.5 border-r border-slate-200 align-top h-20 min-w-[105px]"
                                >
                                  {slot ? (
                                    <div
                                      onClick={() => openEditSlot(slot)}
                                      className={`group relative flex flex-col justify-between h-full rounded-xl border p-2 text-left cursor-pointer transition shadow-2xs hover:shadow-xs active:scale-[0.98] ${getColorStyles(
                                        slot.colorTag
                                      )} ${
                                        isLive
                                          ? "ring-2 ring-rose-500 ring-offset-1 border-rose-400 bg-rose-50/90"
                                          : ""
                                      }`}
                                    >
                                      {/* Top Row: Room & Homeroom */}
                                      <div className="flex items-start justify-between gap-1">
                                        <span className="font-black text-xs text-slate-900 leading-tight">
                                          {slot.roomName}
                                        </span>
                                        {isLive ? (
                                          <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping shrink-0" />
                                        ) : slot.isHomeroomPeriod ? (
                                          <span
                                            title="คาบโฮมรูม"
                                            className="text-[10px] text-amber-600 shrink-0"
                                          >
                                            🏠
                                          </span>
                                        ) : null}
                                      </div>

                                      {/* Subject */}
                                      <div className="text-[11px] font-bold text-slate-700 line-clamp-1 mt-0.5">
                                        {slot.subjectName}
                                      </div>

                                      {/* Bottom: Custom Time & Room */}
                                      <div className="mt-1 pt-1 border-t border-slate-200/60 flex items-center justify-between text-[9px] text-slate-500 font-semibold gap-1">
                                        <span className="shrink-0 font-mono">
                                          {slot.startTime}-{slot.endTime}
                                        </span>
                                        {slot.buildingRoom && (
                                          <span className="truncate max-w-[42px] text-slate-400 font-normal text-[8.5px]" title={slot.buildingRoom}>
                                            {slot.buildingRoom}
                                          </span>
                                        )}
                                      </div>

                                      {/* Hover Action quick edit prompt */}
                                      <div className="absolute inset-0 bg-slate-900/10 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                        <span className="rounded-lg bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-slate-800 shadow-2xs">
                                          แก้ไข
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    /* Empty Cell: Click to add directly */
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openAddSlot(
                                          dayNum,
                                          period.periodNumber,
                                          period.startTime,
                                          period.endTime
                                        )
                                      }
                                      className="group/empty w-full h-full min-h-[64px] rounded-xl border border-dashed border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 flex flex-col items-center justify-center text-slate-300 hover:text-emerald-700 transition cursor-pointer p-1"
                                      title={`เพิ่มคาบเรียน ${dayMeta.name} ${period.shortLabel}`}
                                    >
                                      <Plus className="h-3.5 w-3.5 opacity-40 group-hover/empty:opacity-100 group-hover/empty:scale-110 transition" />
                                      <span className="text-[9px] font-semibold opacity-0 group-hover/empty:opacity-100 transition mt-0.5">
                                        ลงคาบ
                                      </span>
                                    </button>
                                  )}
                                </td>
                              );
                            })}

                            {/* Lunch Break Strip */}
                            <td className="p-1 border-r border-slate-200 bg-amber-50/40 text-center align-middle">
                              <div className="h-full min-h-[64px] rounded-lg border border-dashed border-amber-200/70 flex flex-col items-center justify-center text-amber-700/60 text-[9px] font-bold">
                                <span>พัก</span>
                              </div>
                            </td>

                            {/* Afternoon Periods 5-7 */}
                            {STANDARD_PERIOD_PRESETS.slice(4).map((period) => {
                              const slot = slots.find(
                                (s) =>
                                  s.dayOfWeek === dayNum &&
                                  (s.periodNumber === period.periodNumber ||
                                    s.startTime === period.startTime)
                              );
                              const isLive = slot ? isSlotLiveNow(slot) : false;

                              return (
                                <td
                                  key={period.periodNumber}
                                  className="p-1.5 border-r border-slate-200 align-top h-20 min-w-[105px]"
                                >
                                  {slot ? (
                                    <div
                                      onClick={() => openEditSlot(slot)}
                                      className={`group relative flex flex-col justify-between h-full rounded-xl border p-2 text-left cursor-pointer transition shadow-2xs hover:shadow-xs active:scale-[0.98] ${getColorStyles(
                                        slot.colorTag
                                      )} ${
                                        isLive
                                          ? "ring-2 ring-rose-500 ring-offset-1 border-rose-400 bg-rose-50/90"
                                          : ""
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-1">
                                        <span className="font-black text-xs text-slate-900 leading-tight">
                                          {slot.roomName}
                                        </span>
                                        {isLive ? (
                                          <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping shrink-0" />
                                        ) : slot.isHomeroomPeriod ? (
                                          <span
                                            title="คาบโฮมรูม"
                                            className="text-[10px] text-amber-600 shrink-0"
                                          >
                                            🏠
                                          </span>
                                        ) : null}
                                      </div>

                                      <div className="text-[11px] font-bold text-slate-700 line-clamp-1 mt-0.5">
                                        {slot.subjectName}
                                      </div>

                                      <div className="mt-1 pt-1 border-t border-slate-200/60 flex items-center justify-between text-[9px] text-slate-500 font-semibold gap-1">
                                        <span className="shrink-0 font-mono">
                                          {slot.startTime}-{slot.endTime}
                                        </span>
                                        {slot.buildingRoom && (
                                          <span className="truncate max-w-[42px] text-slate-400 font-normal text-[8.5px]" title={slot.buildingRoom}>
                                            {slot.buildingRoom}
                                          </span>
                                        )}
                                      </div>

                                      <div className="absolute inset-0 bg-slate-900/10 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                        <span className="rounded-lg bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-slate-800 shadow-2xs">
                                          แก้ไข
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openAddSlot(
                                          dayNum,
                                          period.periodNumber,
                                          period.startTime,
                                          period.endTime
                                        )
                                      }
                                      className="group/empty w-full h-full min-h-[64px] rounded-xl border border-dashed border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 flex flex-col items-center justify-center text-slate-300 hover:text-emerald-700 transition cursor-pointer p-1"
                                      title={`เพิ่มคาบเรียน ${dayMeta.name} ${period.shortLabel}`}
                                    >
                                      <Plus className="h-3.5 w-3.5 opacity-40 group-hover/empty:opacity-100 group-hover/empty:scale-110 transition" />
                                      <span className="text-[9px] font-semibold opacity-0 group-hover/empty:opacity-100 transition mt-0.5">
                                        ลงคาบ
                                      </span>
                                    </button>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Grid footer note */}
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>
                    คลิกที่ช่องว่างใด ๆ เพื่อลงคาบสอน หรือคลิกที่คาบสอนเพื่อแก้ไขเวลาและรายละเอียด
                  </span>
                </span>
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  รองรับเวลาเรียนทุกรูปแบบ ไม่จำกัดเฉพาะคาบมาตรฐาน
                </span>
              </div>
            </div>
          ) : (
            /* ─────────────────────────────────────────────────
               MODE B: DAY TIMELINE VIEW (กำหนดการรายวัน)
               ───────────────────────────────────────────────── */
            <div className="space-y-4">
              {/* Day Selector Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {([1, 2, 3, 4, 5] as DayOfWeek[]).map((d) => {
                  const meta = THAI_DAYS[d];
                  const isSelected = activeDayTab === d;
                  const daySlotsCount = slots.filter((s) => s.dayOfWeek === d).length;
                  const isToday = currentDayNum === d;

                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setActiveDayTab(d);
                        sound?.playTick?.();
                      }}
                      className={`relative flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-black transition cursor-pointer border ${
                        isSelected
                          ? `${meta.badgeBg} ${meta.borderColor} ${meta.badgeText} shadow-xs ring-1 ring-amber-300`
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.accentBg}`} />
                      <span>{meta.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          isSelected ? "bg-white/80 text-slate-900" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {daySlotsCount}
                      </span>
                      {isToday && (
                        <span className="rounded-full bg-amber-400 text-amber-950 text-[9px] px-1 py-0.2">
                          วันนี้
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Day Cards List */}
              {(() => {
                const daySlots = slots
                  .filter((s) => s.dayOfWeek === activeDayTab)
                  .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

                if (daySlots.length === 0) {
                  return (
                    <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center space-y-3">
                      <div className="text-3xl">☕</div>
                      <h4 className="text-sm font-black text-slate-700">
                        ไม่มีคาบสอนใน{THAI_DAYS[activeDayTab].name}
                      </h4>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        คุณครูยังไม่ได้ลงคาบสอนในวันนี้ สามารถกดปุ่มด้านล่างเพื่อเพิ่มคาบเรียนได้ทันที
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddSlot(activeDayTab)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-black text-white shadow-xs transition cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        <span>เพิ่มคาบสอน{THAI_DAYS[activeDayTab].name}</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {daySlots.map((slot) => {
                      const isLive = isSlotLiveNow(slot);
                      const isPast =
                        slot.dayOfWeek === currentDayNum &&
                        currentMinutes > timeToMinutes(slot.endTime);
                      const isUpcoming =
                        slot.dayOfWeek === currentDayNum &&
                        currentMinutes < timeToMinutes(slot.startTime);

                      return (
                        <div
                          key={slot.id}
                          className={`rounded-2xl border p-4 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                            isLive
                              ? "bg-rose-50/90 border-rose-300 ring-2 ring-rose-400 ring-offset-1"
                              : isPast
                              ? "bg-slate-50/60 border-slate-200 opacity-80"
                              : "bg-white border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          {/* Time & Period Column */}
                          <div className="flex items-start sm:items-center gap-3">
                            <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-900 text-white px-3 py-2 min-w-[76px] text-center shadow-xs">
                              <span className="text-[10px] font-bold text-slate-300 uppercase">
                                คาบที่
                              </span>
                              <span className="text-base font-black leading-none">
                                {slot.periodNumber}
                              </span>
                            </div>

                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                                  <Clock className="h-3 w-3 text-slate-400" />
                                  <span>
                                    {slot.startTime} - {slot.endTime} น.
                                  </span>
                                </span>

                                {isLive && (
                                  <span className="rounded-full bg-rose-500 text-white px-2 py-0.2 text-[10px] font-black uppercase tracking-wider animate-pulse">
                                    🔴 กำลังสอนขณะนี้
                                  </span>
                                )}
                                {isUpcoming && (
                                  <span className="rounded-full bg-sky-100 text-sky-800 px-2 py-0.2 text-[10px] font-bold">
                                    ⏳ คาบถัดไป
                                  </span>
                                )}
                                {isPast && (
                                  <span className="rounded-full bg-slate-200 text-slate-600 px-2 py-0.2 text-[10px] font-semibold">
                                    ✓ ผ่านไปแล้ว
                                  </span>
                                )}
                                {slot.isHomeroomPeriod && (
                                  <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.2 text-[10px] font-bold">
                                    🏠 คาบโฮมรูม
                                  </span>
                                )}
                              </div>

                              <h4 className="mt-1 text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                                <span>ห้อง {slot.roomName}</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-700">{slot.subjectName}</span>
                              </h4>

                              {slot.buildingRoom && (
                                <p className="mt-0.5 text-xs text-slate-500 flex items-center gap-1 font-medium">
                                  <MapPin className="h-3 w-3 text-slate-400" />
                                  <span>{slot.buildingRoom}</span>
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Quick Action Buttons */}
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            {/* Go to Classroom */}
                            <button
                              type="button"
                              onClick={() => handleNavigateClassroom(slot.classId, "view")}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-black shadow-xs transition active:scale-95 cursor-pointer"
                              title="เปิดหน้าจัดการห้องเรียนนี้"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                              <span>เข้าห้องเรียน</span>
                            </button>

                            {/* Quick Attendance */}
                            <button
                              type="button"
                              onClick={() => handleNavigateClassroom(slot.classId, "attendance")}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1.5 text-xs font-bold transition active:scale-95 cursor-pointer"
                              title="เช็คชื่อนักเรียนในคาบนี้"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                              <span>เช็คชื่อ</span>
                            </button>

                            {/* Edit Slot */}
                            <button
                              type="button"
                              onClick={() => openEditSlot(slot)}
                              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                              title="แก้ไขข้อมูลคาบนี้"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>

                            {/* Delete Slot */}
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-100 hover:bg-rose-100 hover:text-rose-600 text-slate-500 transition cursor-pointer"
                              title="ลบคาบสอนนี้"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════
            4. ADD / EDIT SLOT MODAL / SLIDE-OVER (เวลาเลือกได้)
            ═══════════════════════════════════════════════════ */}
        <AnimatePresence>
          {isFormOpen && (
            <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 bg-slate-950/50 backdrop-blur-xs">
              <motion.form
                initial={{ scale: 0.94, opacity: 0, y: 15 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.94, opacity: 0, y: 15 }}
                onSubmit={handleSaveSlot}
                className="relative w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
              >
                {/* Form Header */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-400 text-amber-950 text-sm font-black">
                      {editingSlotId ? "✏️" : "➕"}
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">
                        {editingSlotId ? "แก้ไขคาบสอนในตาราง" : "ลงคาบสอนใหม่ในตาราง"}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        เลือกเวลาเรียนอิสระ หรือใช้คาบมาตรฐานของโรงเรียน
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="grid h-8 w-8 place-items-center rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-600 transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Form Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                  {/* Row 1: Select Classroom / Subject */}
                  <div>
                    <label className="block font-black text-slate-700 mb-1">
                      ห้องเรียนและวิชาที่สอน <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formClassId}
                      onChange={(e) => handleClassSelect(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-800 shadow-2xs focus:border-amber-400 focus:outline-none"
                    >
                      {classrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.isHomeroom ? "🏠 " : "📚 "}
                          ห้อง {c.roomName} — {c.subjectName}
                        </option>
                      ))}
                      <option value="custom">✨ กำหนดวิชา / กิจกรรมอื่นเอง (Custom)</option>
                    </select>
                  </div>

                  {/* Custom Subject & Room if chosen */}
                  {formClassId === "custom" && (
                    <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-amber-50/60 border border-amber-200">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ชื่อวิชา / กิจกรรม
                        </label>
                        <input
                          type="text"
                          required
                          value={formCustomSubject}
                          onChange={(e) => setFormCustomSubject(e.target.value)}
                          placeholder="เช่น ลูกเสือ, ชุมนุม AI"
                          className="w-full rounded-xl border border-slate-300 bg-white p-2 font-bold text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ชื่อกลุ่ม / ห้อง
                        </label>
                        <input
                          type="text"
                          required
                          value={formCustomRoom}
                          onChange={(e) => setFormCustomRoom(e.target.value)}
                          placeholder="เช่น ป.5 หรือ ชุมนุม 1"
                          className="w-full rounded-xl border border-slate-300 bg-white p-2 font-bold text-slate-800"
                        />
                      </div>
                    </div>
                  )}

                  {/* Row 2: Select Day of Week */}
                  <div>
                    <label className="block font-black text-slate-700 mb-1.5">วันในสัปดาห์</label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {([1, 2, 3, 4, 5] as DayOfWeek[]).map((d) => {
                        const meta = THAI_DAYS[d];
                        const isSelected = formDay === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              setFormDay(d);
                              sound?.playTick?.();
                            }}
                            className={`rounded-xl py-2 px-1 text-center font-black transition cursor-pointer border ${
                              isSelected
                                ? `${meta.badgeBg} ${meta.borderColor} ${meta.badgeText} shadow-xs ring-2 ring-offset-1 ring-amber-400`
                                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            <span className="block text-xs">{meta.shortName}</span>
                            <span className="block text-[9px] font-medium opacity-80">
                              {meta.name.replace("วัน", "")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ─────────────────────────────────────────────────
                      ROW 3: SELECTABLE TIME (เวลาเลือกได้ตามใจชอบ)
                      ───────────────────────────────────────────────── */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-800 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        <span>กำหนดเวลาเรียน (Custom Time Slots)</span>
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        เลือกคาบสำเร็จ หรือระบุเวลาอิสระ
                      </span>
                    </div>

                    {/* Standard Period Presets Chips */}
                    <div>
                      <span className="block text-[11px] font-bold text-slate-600 mb-1">
                        คลิกเลือกคาบมาตรฐานโรงเรียน:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {STANDARD_PERIOD_PRESETS.map((preset) => (
                          <button
                            key={preset.periodNumber}
                            type="button"
                            onClick={() => applyPeriodPreset(preset)}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition cursor-pointer border ${
                              formPeriodNum === preset.periodNumber &&
                              formStartTime === preset.startTime &&
                              formEndTime === preset.endTime
                                ? "bg-amber-400 border-amber-500 text-amber-950 shadow-xs"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-amber-50"
                            }`}
                          >
                            {preset.shortLabel} ({preset.startTime})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Time Inputs (HH:mm) */}
                    <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/70">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          เวลาเริ่มเรียน (Start)
                        </label>
                        <input
                          type="time"
                          required
                          value={formStartTime}
                          onChange={(e) => setFormStartTime(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white p-2 font-mono font-black text-sm text-slate-800 shadow-2xs focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          เวลาสิ้นสุด (End)
                        </label>
                        <input
                          type="time"
                          required
                          value={formEndTime}
                          onChange={(e) => setFormEndTime(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white p-2 font-mono font-black text-sm text-slate-800 shadow-2xs focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Quick Duration Buttons */}
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-500 font-semibold">บวกเวลาเร็ว:</span>
                      {[
                        { label: "+45 น.", min: 45 },
                        { label: "+50 น. (1 คาบ)", min: 50 },
                        { label: "+60 น.", min: 60 },
                        { label: "+90 น. (2 คาบ)", min: 90 },
                      ].map((d) => (
                        <button
                          key={d.min}
                          type="button"
                          onClick={() => handleAddDuration(d.min)}
                          className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    {/* Period Number Setting */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                      <label className="text-[11px] font-bold text-slate-600">
                        ระบุหมายเลขคาบที่ (สำหรับจัดลำดับ):
                      </label>
                      <select
                        value={formPeriodNum}
                        onChange={(e) => setFormPeriodNum(Number(e.target.value))}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-800 text-xs"
                      >
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                          <option key={num} value={num}>
                            {num === 0 ? "กิจกรรมหน้าเสาธง/โฮมรูม (0)" : `คาบที่ ${num}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 4: Building & Room Location */}
                  <div>
                    <label className="block font-black text-slate-700 mb-1">
                      สถานที่สอน / อาคาร / ห้องปฏิบัติการ
                    </label>
                    <input
                      type="text"
                      value={formBuildingRoom}
                      onChange={(e) => setFormBuildingRoom(e.target.value)}
                      placeholder="เช่น ห้อง 214 อาคาร 2 หรือ ห้องคอมพิวเตอร์ 1"
                      className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-800 shadow-2xs placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {/* Row 5: Homeroom Flag & Color Tag */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={formIsHomeroom}
                        onChange={(e) => setFormIsHomeroom(e.target.checked)}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4"
                      />
                      <span>คาบกิจกรรมโฮมรูม / จริยธรรม</span>
                    </label>

                    {/* Color selection pills */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">แท็กสี:</span>
                      {["amber", "emerald", "sky", "indigo", "purple", "rose"].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setFormColorTag(c)}
                          className={`h-5 w-5 rounded-full transition cursor-pointer ${
                            c === "amber"
                              ? "bg-amber-400"
                              : c === "emerald"
                              ? "bg-emerald-500"
                              : c === "sky"
                              ? "bg-sky-400"
                              : c === "indigo"
                              ? "bg-indigo-500"
                              : c === "purple"
                              ? "bg-purple-500"
                              : "bg-rose-400"
                          } ${
                            formColorTag === c
                              ? "ring-2 ring-slate-900 ring-offset-1 scale-110"
                              : "opacity-70 hover:opacity-100"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Conflict Alert Warning */}
                  {conflictWarning && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-300 p-3 text-xs font-bold text-rose-800 shadow-2xs"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      <span>{conflictWarning}</span>
                    </motion.div>
                  )}
                </div>

                {/* Form Footer Buttons */}
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3">
                  {editingSlotId ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(editingSlotId)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>ลบคาบนี้</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsFormOpen(false)}
                      className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-500 hover:bg-amber-600 px-5 py-2 text-xs font-black text-amber-950 shadow-xs transition active:scale-95 cursor-pointer"
                    >
                      {editingSlotId ? "บันทึกการแก้ไข" : "บันทึกลงตาราง"}
                    </button>
                  </div>
                </div>
              </motion.form>
            </div>
          )}
        </AnimatePresence>

        {/* ═══════════════════════════════════════════════════
            5. FOOTER (CLEAN & NON-CLUTTERED)
            ═══════════════════════════════════════════════════ */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 sm:px-6 py-3 text-xs">
          <span className="font-bold text-slate-500 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบแจ้งเตือนอัตโนมัติก่อนเริ่มคาบ 15 นาที และแสดงสถานะกำลังสอนบนแดชบอร์ด</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 font-black text-white shadow-xs transition active:scale-95 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>

        {/* ═══════════════════════════════════════════════════
            6. PRINT-ONLY STYLES & TEMPLATE (A4 LANDSCAPE)
            ═══════════════════════════════════════════════════ */}
        <style jsx global>{`
          @media print {
            body * {
              visibility: hidden;
            }
            #printable-timetable,
            #printable-timetable * {
              visibility: visible;
            }
            #printable-timetable {
              position: fixed;
              left: 0;
              top: 0;
              width: 100vw;
              height: 100vh;
              background: white;
              padding: 20px;
              margin: 0;
              z-index: 99999;
            }
          }
        `}</style>

        {/* Hidden Printable Timetable DOM */}
        <div id="printable-timetable" className="hidden print:block text-black">
          <div className="text-center mb-4">
            <h1 className="text-xl font-bold">ตารางสอนคุณครูประจำสัปดาห์</h1>
            <p className="text-sm text-gray-600">
              TeacherHub — ตารางสอนภาคเรียนปัจจุบัน · พิมพ์เมื่อ {new Date().toLocaleDateString("th-TH")}
            </p>
          </div>

          <table className="w-full border-collapse border border-gray-400 text-xs">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-400 p-2">วัน / คาบ</th>
                {STANDARD_PERIOD_PRESETS.slice(0, 4).map((p) => (
                  <th key={p.periodNumber} className="border border-gray-400 p-2">
                    <div>{p.label}</div>
                  </th>
                ))}
                <th className="border border-gray-400 p-2 bg-gray-50">พักกลางวัน</th>
                {STANDARD_PERIOD_PRESETS.slice(4).map((p) => (
                  <th key={p.periodNumber} className="border border-gray-400 p-2">
                    <div>{p.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {([1, 2, 3, 4, 5] as DayOfWeek[]).map((dayNum) => (
                <tr key={dayNum}>
                  <td className="border border-gray-400 p-2 font-bold text-center bg-gray-50">
                    {THAI_DAYS[dayNum].name}
                  </td>
                  {STANDARD_PERIOD_PRESETS.slice(0, 4).map((period) => {
                    const slot = slots.find(
                      (s) =>
                        s.dayOfWeek === dayNum &&
                        (s.periodNumber === period.periodNumber ||
                          s.startTime === period.startTime)
                    );
                    return (
                      <td key={period.periodNumber} className="border border-gray-400 p-2 text-center align-middle">
                        {slot ? (
                          <div>
                            <div className="font-bold">{slot.roomName}</div>
                            <div>{slot.subjectName}</div>
                            <div className="text-[10px] text-gray-500">
                              {slot.startTime}-{slot.endTime} {slot.buildingRoom ? `(${slot.buildingRoom})` : ""}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="border border-gray-400 p-2 text-center bg-gray-50 text-gray-500">
                    12:00-13:00
                  </td>
                  {STANDARD_PERIOD_PRESETS.slice(4).map((period) => {
                    const slot = slots.find(
                      (s) =>
                        s.dayOfWeek === dayNum &&
                        (s.periodNumber === period.periodNumber ||
                          s.startTime === period.startTime)
                    );
                    return (
                      <td key={period.periodNumber} className="border border-gray-400 p-2 text-center align-middle">
                        {slot ? (
                          <div>
                            <div className="font-bold">{slot.roomName}</div>
                            <div>{slot.subjectName}</div>
                            <div className="text-[10px] text-gray-500">
                              {slot.startTime}-{slot.endTime} {slot.buildingRoom ? `(${slot.buildingRoom})` : ""}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-8 flex justify-between text-sm">
            <div>รวมคาบสอนทั้งสิ้น: {slots.length} คาบ / สัปดาห์</div>
            <div>ลงชื่อ ..................................................... (ครูผู้สอน)</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
