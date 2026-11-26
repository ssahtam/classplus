"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  Settings,
  Sparkles,
  Download,
  MoreVertical,
  Lock,
  ArrowLeft,
  UserPlus,
  Upload,
  Key,
  QrCode,
  Users2,
  Table,
  Armchair,
  LayoutGrid,
  RotateCcw,
  CheckCheck,
  Star,
  Moon,
  Trash2,
  Pencil,
  User,
  Camera,
  FileSpreadsheet,
  Printer,
  FileText,
  SlidersHorizontal,
  Layers,
  ShieldCheck,
  Smartphone,
  ExternalLink,
  Cloud,
  Shuffle,
} from "lucide-react";
import Link from "next/link";
import { sound } from "@/lib/sound";

import type { ClassroomViewMode } from "../types";
import type { ClassroomCategoryKey } from "./ClassroomSidebarNav";

import { CLASSROOM_ACTIVITIES } from "./ActivityHubModal";

interface ClassroomHeaderProps {
  roomName: string;
  subjectName: string;
  teacherDisplayName: string;
  viewMode: ClassroomViewMode;
  onViewModeChange: (mode: ClassroomViewMode) => void;
  onBack: () => void;
  onOpenAddStudent: () => void;
  onOpenCsvImport?: () => void;
  onOpenDataBackup?: () => void;
  showNickname: boolean;
  onToggleNickname: () => void;
  onOpenQrModal: () => void;
  onOpenWheelModal: () => void;
  onOpenTimeBomb?: () => void;
  onOpenGiftCards?: () => void;
  onOpenGroupModal: () => void;
  onOpenTimerModal: () => void;
  onOpenNoiseMeter: () => void;
  onOpenTeamScoreboard: () => void;
  onOpenStampCard?: () => void;
  /** ไม่ส่ง = ระบบดาวปิด */
  onOpenAwardsModal?: () => void;
  onOpenActivityHub: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onExportP5: () => void;
  onMarkAllPresent: () => void;
  onResetAttendance: () => void;
  /** ไม่ส่ง = ระบบดาวปิด (ซ่อนเมนูมอบดาว) */
  onAwardAllStars?: () => void;
  isAwardingAllStars?: boolean;
  onToggleNapMode: () => void;
  isNapMode: boolean;
  onOpenClassSettings: () => void;
  onOpenPhotoStudio?: () => void;
  isHomeroom?: boolean;
  roomPin?: string;
  onShufflePin?: () => void;
  onOpenScheduleModal?: () => void;
  activeCategory?: ClassroomCategoryKey;
  onSelectCategory?: (category: ClassroomCategoryKey) => void;
  onCopyMorningLineSummary?: () => void;
  isPresentationMode?: boolean;
  onTogglePresentationMode?: () => void;
  onOpenLeaveReview?: () => void;
  pendingLeaveCount?: number;
  /** PHASE-1: ห้องทั้งหมดของบัญชีสำหรับตัวเลือกห้อง (label = "ห้อง วิชา") */
  rooms?: Array<{ id: string; label: string }>;
  activeRoomId?: string;
  onSelectRoom?: (roomId: string) => void;
  attendanceDate?: string;
  onDateChange?: (date: string) => void;
}

export function ClassroomHeader({
  roomName,
  subjectName,
  teacherDisplayName,
  viewMode,
  onViewModeChange,
  onBack,
  onOpenAddStudent,
  onOpenCsvImport,
  onOpenDataBackup,
  showNickname,
  onToggleNickname,
  onOpenQrModal,
  onOpenActivityHub,
  onExportCsv,
  onExportPdf,
  onExportP5,
  onMarkAllPresent,
  onResetAttendance,
  onAwardAllStars,
  isAwardingAllStars,
  onToggleNapMode,
  isNapMode,
  onOpenClassSettings,
  onOpenPhotoStudio,
  isHomeroom = false,
  onOpenScheduleModal,
  roomPin = "5101",
  onShufflePin,
  activeCategory,
  onSelectCategory,
  onCopyMorningLineSummary,
  isPresentationMode = false,
  onTogglePresentationMode,
  onOpenLeaveReview,
  pendingLeaveCount,
  rooms,
  activeRoomId,
  onSelectRoom,
  attendanceDate,
  onDateChange,
}: ClassroomHeaderProps) {
  // Unified Classroom Management Dropdown
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"students" | "routines" | "export" | "settings">("students");
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const tabs: Array<{ mode: ClassroomViewMode; label: string; title: string }> = [
    { mode: "table", label: "ตาราง", title: "ตารางเช็คชื่อ & บันทึก (Table View)" },
    { mode: "seating", label: "ผังห้อง", title: "ผังจัดโต๊ะเรียน (Seating Chart)" },
    { mode: "projector", label: "โหมดฉาย", title: "โหมดฉายหน้าห้อง (1920×1080)" },
  ];
  const otherViewLabel: Partial<Record<ClassroomViewMode, string>> = {
    grid: "การ์ดนักเรียน",
    teams: "แข่งทีม",
    mascot_stage: "เวที 3D",
    radial_stage: "วงล้อ",
  };

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2.5 border-b border-[var(--wc-border)] bg-[rgba(250,247,242,.94)] px-3 py-3 backdrop-blur-md select-none print:hidden sm:px-5 lg:px-8">
      {/* ─── ซ้าย: กลับ + เลือกห้อง + วันที่ ─── */}
      <button
        type="button"
        onClick={() => {
          sound.playPop();
          onBack();
        }}
        className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-[14px] border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)]"
        title="กลับหน้ารายการห้องเรียน / แดชบอร์ด"
        aria-label={`กลับหน้ารายการห้องเรียน (ห้อง ${roomName})`}
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
      {rooms && rooms.length > 0 && onSelectRoom ? (
        <>
          <label htmlFor="classroom-room-select" className="sr-only">เลือกห้อง</label>
          <select
            id="classroom-room-select"
            data-classroom-room-select
            value={activeRoomId}
            onChange={(e) => onSelectRoom(e.target.value)}
            className="h-12 min-w-0 max-w-full flex-[1_1_180px] rounded-[14px] border border-[var(--wc-border)] bg-white px-3 text-lg font-bold text-[var(--wc-text-primary)] outline-none focus:border-[var(--wc-primary)] focus:shadow-[0_0_0_4px_rgba(61,90,214,.15)] sm:flex-none sm:text-xl font-[family-name:var(--font-prompt)]"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p className="m-0 min-w-0 flex-1 truncate text-lg font-bold sm:flex-none sm:text-xl font-[family-name:var(--font-prompt)]">
          {roomName} <span className="text-base font-normal text-[var(--wc-text-muted)]">{subjectName}</span>
        </p>
      )}
      {isHomeroom && (
        <span className="hidden rounded-full bg-[var(--wc-warning-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-warning)] sm:inline">ประจำชั้น</span>
      )}
      {attendanceDate !== undefined && onDateChange && (
        <>
          <label htmlFor="classroom-date" className="sr-only">วันที่บันทึก</label>
          <input
            id="classroom-date"
            type="date"
            value={attendanceDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="h-12 rounded-[14px] border border-[var(--wc-border)] bg-white px-3 text-[15px] tabular-nums outline-none focus:border-[var(--wc-primary)] focus:shadow-[0_0_0_4px_rgba(61,90,214,.15)]"
          />
        </>
      )}

      <span className="hidden flex-1 lg:block" />

      {/* ─── ขวา: มุมมอง 3 แบบ ─── */}
      <div role="tablist" aria-label="มุมมอง" className="order-last grid w-full grid-cols-3 gap-1 rounded-[14px] bg-[var(--wc-paper-grain)] p-1 lg:order-none lg:inline-flex lg:w-auto">
        {tabs.map((t) => {
          const selected = viewMode === t.mode;
          return (
            <button
              key={t.mode}
              type="button"
              role="tab"
              aria-selected={selected}
              title={t.title}
              data-view-tab={t.mode}
              onClick={() => {
                sound.playPop();
                onViewModeChange(t.mode);
              }}
              className={`min-h-11 cursor-pointer rounded-[10px] px-4 text-sm font-semibold transition-colors lg:min-h-10 ${
                selected ? "bg-white text-[var(--wc-primary)] shadow-[0_1px_3px_rgba(0,0,0,.06)]" : "text-[var(--wc-text-secondary)] hover:text-[var(--wc-text-primary)]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {otherViewLabel[viewMode] && (
        <span className="rounded-full bg-[var(--wc-primary-wash)] px-2.5 py-1 text-xs font-semibold text-[var(--wc-primary)]">มุมมอง: {otherViewLabel[viewMode]}</span>
      )}

      {/* QR + PIN ห้อง */}
      <div className="inline-flex h-12 items-center gap-1 rounded-[14px] border border-[var(--wc-border)] bg-white px-1.5">
        <button
          type="button"
          onClick={() => {
            sound.playPop();
            onOpenQrModal();
          }}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-[var(--wc-text-primary)] hover:bg-[var(--wc-paper-grain)]"
          title="ฉาย QR Code ให้นักเรียนสแกนเข้าห้องเรียน & เช็คชื่อเรียลไทม์"
        >
          <QrCode className="h-4 w-4" />
          <span className="rounded-md bg-[var(--wc-paper-grain)] px-1.5 py-0.5 text-xs font-semibold tabular-nums">PIN {roomPin}</span>
        </button>
        {onShufflePin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              sound.playPop();
              onShufflePin();
            }}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-[10px] text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)]"
            title="🎲 สุ่มรหัส PIN ใหม่ (แยกเฉพาะห้อง ไม่ซ้ำกับใคร)"
            aria-label="สุ่มรหัส PIN ใหม่"
          >
            <Shuffle className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/* 🛠️ Consolidated Classroom Hub Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setIsMenuOpen((prev) => !prev);
            }}
            className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-[14px] border border-[var(--wc-border)] bg-white px-3.5 text-sm font-semibold text-[var(--wc-text-primary)] hover:border-[var(--wc-border-hover)]"
            title="จัดการนักเรียน ส่งออก และตั้งค่าห้องเรียน"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--wc-text-primary)]" />
            <span className="hidden sm:inline">จัดการห้องเรียน</span>
            <ChevronDown className="h-3 w-3 text-[var(--wc-text-primary)]" />
          </button>

          {/* Unified Management Menu */}
          {isMenuOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-1.5rem))] rounded-[20px] border border-[var(--wc-border)] bg-white p-3 text-[var(--wc-text-primary)] shadow-[0_12px_32px_rgba(91,74,50,.16)]">
              {/* Category Tab Switcher */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-100/80 mb-3 text-[11px] font-semibold text-center">
                <button
                  type="button"
                  onClick={() => setActiveTab("students")}
                  className={`py-1.5 rounded-xl transition cursor-pointer ${
                    activeTab === "students"
                      ? "bg-white text-amber-900 shadow-2xs font-semibold"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  นักเรียน
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("routines")}
                  className={`py-1.5 rounded-xl transition cursor-pointer ${
                    activeTab === "routines"
                      ? "bg-white text-amber-900 shadow-2xs font-semibold"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  คำสั่งด่วน
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("export")}
                  className={`py-1.5 rounded-xl transition cursor-pointer ${
                    activeTab === "export"
                      ? "bg-white text-amber-900 shadow-2xs font-semibold"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  ส่งออก
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("settings")}
                  className={`py-1.5 rounded-xl transition cursor-pointer ${
                    activeTab === "settings"
                      ? "bg-white text-amber-900 shadow-2xs font-semibold"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  ตั้งค่า
                </button>
              </div>

              {/* ── Tab 1: จัดการนักเรียน (Students) ── */}
              {activeTab === "students" && (
                <div className="space-y-1 animate-fade-in text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenAddStudent();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-emerald-50 hover:text-emerald-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                      <UserPlus className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">เพิ่มนักเรียนเดี่ยว</p>
                      <p className="text-[10px] text-slate-400 font-medium">กรอกชื่อและเลขที่นักเรียนใหม่</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenCsvImport?.();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-sky-50 hover:text-sky-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-sky-100 text-sky-700">
                      <Upload className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">นำเข้ารายชื่อจาก Excel / CSV</p>
                      <p className="text-[10px] text-slate-400 font-medium">อัปโหลดรายชื่อทั้งห้องในครั้งเดียว</p>
                    </div>
                  </button>

                  {onOpenPhotoStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenPhotoStudio();
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-amber-50 hover:text-amber-950 text-left transition"
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-700">
                        <Camera className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-semibold text-slate-800">สตูดิโอถ่ายรูปนักเรียน (Photo Studio)</p>
                        <p className="text-[10px] text-slate-400 font-medium">ถ่ายรูปจริงแทนมาสคอตนักเรียน</p>
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenQrModal();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-purple-50 hover:text-purple-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-purple-100 text-purple-700">
                      <QrCode className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">QR Code เช็คชื่อนักเรียน</p>
                      <p className="text-[10px] text-slate-400 font-medium">ให้นักเรียนสแกนเช็คชื่อบนมือถือ</p>
                    </div>
                  </button>

                  <Link
                    href={`/join?pin=${roomPin}`}
                    target="_blank"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 hover:bg-amber-50 hover:text-amber-900 text-left transition group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-700">
                        <Smartphone className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-semibold text-slate-800 group-hover:text-amber-900">พอร์ทัลนักเรียน (Student Portal)</p>
                        <p className="text-[10px] text-slate-400 font-medium">เปิดหน้าจอนักเรียน /join (PIN: {roomPin})</p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-amber-700 shrink-0" />
                  </Link>

                  {/* Toggle แสดงชื่อเล่น */}
                  <div className="flex items-center justify-between px-3 py-2.5 border-t border-slate-100 mt-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">แสดงชื่อเล่นนักเรียน</p>
                      <p className="text-[10px] text-slate-400">แสดงชื่อเล่นบนการ์ดและผังโต๊ะ</p>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleNickname}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        showNickname ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          showNickname ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* ── Tab 2: คำสั่งด่วน (Quick Routines) ── */}
              {activeTab === "routines" && (
                <div className="space-y-1 animate-fade-in text-xs font-bold">
                  {onOpenLeaveReview && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playPop();
                        setIsMenuOpen(false);
                        onOpenLeaveReview();
                      }}
                      className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 hover:bg-amber-50 hover:text-amber-900 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-700">
                          📩
                        </span>
                        <div>
                          <p className="font-semibold text-slate-800">ใบลาออนไลน์ (ผู้ปกครอง)</p>
                          <p className="text-[10px] text-slate-400 font-medium">ตรวจใบลาและอนุมัติซิงค์ตารางเช็คชื่อ</p>
                        </div>
                      </div>
                      {pendingLeaveCount !== undefined && pendingLeaveCount > 0 && (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">
                          รอตรวจ {pendingLeaveCount}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onMarkAllPresent();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-emerald-50 hover:text-emerald-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                      <CheckCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">มาเรียนทุกคน · ตารางเดิม</p>
                      <p className="text-[10px] text-slate-400 font-medium">ปรับสถานะนักเรียนทุกคนเป็น &quot;มาเรียน&quot;</p>
                    </div>
                  </button>

                  {onAwardAllStars && (
                  <button
                    type="button"
                    disabled={isAwardingAllStars}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onAwardAllStars?.();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-amber-50 hover:text-amber-900 disabled:opacity-60 disabled:cursor-wait text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-600">
                      <Star className="h-4 w-4 fill-amber-500" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">{isAwardingAllStars ? "กำลังมอบดาวทั้งห้อง…" : "มอบ +1 ดาวให้ทั้งห้อง"}</p>
                      <p className="text-[10px] text-slate-400 font-medium">เพิ่มคะแนนสะสม 1 ดาวให้นักเรียนทุกคน</p>
                    </div>
                  </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onToggleNapMode();
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                      isNapMode ? "bg-indigo-50 text-indigo-950 font-semibold" : "hover:bg-indigo-50 text-slate-800"
                    }`}
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
                      <Moon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">
                        {isNapMode ? "☀️ ปิดโหมดนอนกลางวัน" : "🌙 โหมดนอนกลางวัน (Nap Mode)"}
                      </p>
                      <p className="text-[10px] text-slate-400 font-medium">เปิดเสียงเพลงกล่อมและลดแสงหน้าจอ</p>
                    </div>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onResetAttendance();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-rose-50 text-rose-700 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-rose-100 text-rose-700">
                      <RotateCcw className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-rose-800">ล้างผลเช็กชื่อของวันที่เลือก</p>
                      <p className="text-[10px] text-rose-400 font-medium">ทะเบียนเช็กชื่อเดิมของห้องนี้</p>
                    </div>
                  </button>
                </div>
              )}

              {/* ── Tab 3: ส่งออกข้อมูล (Export) ── */}
              {activeTab === "export" && (
                <div className="space-y-1 animate-fade-in text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportCsv();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-emerald-50 hover:text-emerald-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                      <FileSpreadsheet className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">ส่งออกไฟล์ Excel / CSV</p>
                      <p className="text-[10px] text-slate-400 font-medium">ข้อมูลนักเรียนและการเข้าเรียน</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportPdf();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-sky-50 hover:text-sky-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-sky-100 text-sky-700">
                      <Printer className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">พิมพ์แบบบันทึก (A4 แนวนอน)</p>
                      <p className="text-[10px] text-slate-400 font-medium">ใบเช็คชื่อพร้อมช่องเซ็นชื่อ</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportP5();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-violet-50 hover:text-violet-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-violet-100 text-violet-700">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">แบบบันทึกผลการเรียน ปพ.5</p>
                      <p className="text-[10px] text-slate-400 font-medium">เอกสารทางการสรุปคะแนนและเวลาเรียน</p>
                    </div>
                  </button>
                </div>
              )}

              {/* ── Tab 4: ตั้งค่าห้องเรียน (Settings) ── */}
              {activeTab === "settings" && (
                <div className="space-y-1 animate-fade-in text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playPop();
                      setIsMenuOpen(false);
                      onOpenQrModal();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-amber-50 hover:text-amber-900 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-700">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">รหัสผ่านห้องเรียน & PIN</p>
                      <p className="text-[10px] text-slate-400 font-medium">รหัส PIN ปัจจุบัน: {roomPin || roomName} (คลิกเพื่อเปิด QR เข้าห้อง)</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenClassSettings();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-slate-100 text-slate-700 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-slate-100 text-slate-600">
                      <Settings className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">ตั้งค่าห้องเรียน / แก้ไขชื่อห้อง</p>
                      <p className="text-[10px] text-slate-400 font-medium">เปลี่ยนชื่อห้องและวิชาที่สอน</p>
                    </div>
                  </button>

                  <Link
                    href="/dashboard/tools"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-amber-50 text-slate-700 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-600">
                      <Layers className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">คลังเครื่องมือเสริมทั้งหมด</p>
                      <p className="text-[10px] text-slate-400 font-medium">รวม 14 เครื่องมืออัจฉริยะ</p>
                    </div>
                  </Link>

                  <Link
                    href="/dashboard/profile"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-purple-50 text-slate-800 text-left transition"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-xl bg-purple-100 text-purple-700">
                      <User className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-800">ข้อมูลครู & ลายเซ็น ปพ.5</p>
                      <p className="text-[10px] text-slate-400 font-medium">ครู{teacherDisplayName}</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
