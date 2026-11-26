"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock,
  MapPin,
  Calendar,
  Sparkles,
  ArrowRight,
  Coffee,
  CheckCircle2,
  ChevronRight,
  Flame,
  BellRing,
} from "lucide-react";
import { useUpcomingClassLiveAlert } from "@/hooks/useUpcomingClassLiveAlert";
import { sound } from "@/lib/sound";

const DAY_NAMES: Record<number, string> = {
  1: "วันจันทร์",
  2: "วันอังคาร",
  3: "วันพุธ",
  4: "วันพฤหัสบดี",
  5: "วันศุกร์",
  6: "วันเสาร์",
  7: "วันอาทิตย์",
};

interface LiveUpcomingClassBannerProps {
  onOpenScheduleModal?: () => void;
  className?: string;
}

export const LiveUpcomingClassBanner: React.FC<LiveUpcomingClassBannerProps> = ({
  onOpenScheduleModal,
  className = "",
}) => {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const alertInfo = useUpcomingClassLiveAlert();
  const {
    status,
    activeSlot,
    upcomingSlot,
    minutesUntilStart,
    remainingMinutes,
    todaySlots,
    formattedCurrentTime,
  } = alertInfo;

  // SSR Skeleton / Client Initial Render Skeleton เพื่อป้องกันปัญหา Hydration Text Mismatch 100%
  if (!isMounted) {
    return (
      <div className={`relative w-full ${className}`}>
        <div className="flex items-center justify-between gap-3 rounded-2xl border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-3.5 sm:px-5 sm:py-3 shadow-[4px_4px_0px_#18181B]">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-[#18181B] bg-amber-100 text-[#18181B] text-base shadow-[1.5px_1.5px_0px_#18181B]">
              ⏰
            </span>
            <div>
              <div className="h-3.5 w-28 rounded-full bg-slate-200 animate-pulse mb-1.5" />
              <div className="h-4 w-52 sm:w-80 rounded-full bg-slate-200 animate-pulse" />
            </div>
          </div>
          <div className="hidden sm:block h-8 w-28 rounded-xl border-[1.5px] border-[#18181B]/20 bg-slate-100 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${className}`}>
      {/* ─── 1. STATUS: TEACHING NOW (กำลังสอนอยู่ขณะนี้) ─── */}
      {status === "TEACHING_NOW" && activeSlot && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl border-[2.5px] border-[#18181B] bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 p-4 sm:p-5 text-white shadow-[4px_4px_0px_#18181B]"
        >
          {/* Subtle live radar ping */}
          <div className="pointer-events-none absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-emerald-400/20 blur-2xl animate-pulse" />

          <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3.5">
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-[2px] border-white/60 bg-white/20 backdrop-blur-md text-xl shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 ring-2 ring-white" />
                </span>
                🔴
              </span>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-white/40 bg-rose-500 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-white shadow-[1px_1px_0px_rgba(0,0,0,0.3)]">
                    กำลังอยู่ในคาบสอน
                  </span>
                  <span className="text-xs font-bold text-emerald-100 flex items-center gap-1" suppressHydrationWarning>
                    <Clock className="h-3 w-3" />
                    <span>
                      {activeSlot.startTime} - {activeSlot.endTime} น.
                    </span>
                    <span className="text-emerald-200">
                      · เหลืออีก {remainingMinutes} นาที
                    </span>
                  </span>
                </div>

                <h3 className="mt-1 text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <span>ห้อง {activeSlot.roomName}</span>
                  <span className="text-emerald-200">·</span>
                  <span>{activeSlot.subjectName}</span>
                  {activeSlot.isHomeroomPeriod && (
                    <span className="rounded-full border border-amber-950/20 bg-amber-400 text-amber-950 px-2 py-0.2 text-[10px] font-black shadow-[1px_1px_0px_rgba(0,0,0,0.2)]">
                      🏠 โฮมรูม
                    </span>
                  )}
                </h3>

                {activeSlot.buildingRoom && (
                  <p className="mt-0.5 text-xs text-emerald-100 flex items-center gap-1 font-semibold">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{activeSlot.buildingRoom}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              {onOpenScheduleModal && (
                <button
                  type="button"
                  onClick={onOpenScheduleModal}
                  className="rounded-xl border-[2px] border-[#18181B] bg-white/20 hover:bg-white/30 px-3 py-2 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition cursor-pointer"
                  title="ดูตารางสอนทั้งหมด"
                >
                  <Calendar className="h-3.5 w-3.5" />
                </button>
              )}
              <Link
                href={`/dashboard/classroom?room=${activeSlot.classId}`}
                onClick={() => sound?.playWin?.()}
                className="inline-flex items-center gap-2 rounded-2xl border-[2px] border-[#18181B] bg-white px-4 py-2.5 text-xs font-black text-emerald-950 shadow-[2px_2px_0px_#18181B] hover:bg-emerald-50 hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition cursor-pointer whitespace-nowrap"
              >
                <span>🚀 เปิดห้องเรียนทันที</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </motion.div>
      )}

      {/* ─── 2. STATUS: UPCOMING SOON (ใกล้ถึงเวลาสอน < 15 นาที) ─── */}
      {status === "UPCOMING_SOON" && upcomingSlot && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl border-[2.5px] border-[#18181B] bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-4 sm:p-5 text-white shadow-[4px_4px_0px_#18181B]"
        >
          <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border-[2px] border-white/60 bg-white/25 backdrop-blur-md text-xl animate-bounce shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">
                ⏰
              </span>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#18181B] bg-white px-2.5 py-0.5 text-[11px] font-black text-amber-950 shadow-[1.5px_1.5px_0px_#18181B]" suppressHydrationWarning>
                    อีก {minutesUntilStart} นาที เริ่มคาบถัดไป
                  </span>
                  <span className="text-xs font-bold text-amber-100 flex items-center gap-1" suppressHydrationWarning>
                    <Clock className="h-3 w-3" />
                    <span>
                      {upcomingSlot.startTime} - {upcomingSlot.endTime} น.
                    </span>
                  </span>
                </div>

                <h3 className="mt-1 text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <span>ห้อง {upcomingSlot.roomName}</span>
                  <span className="text-amber-200">·</span>
                  <span>{upcomingSlot.subjectName}</span>
                </h3>

                {upcomingSlot.buildingRoom && (
                  <p className="mt-0.5 text-xs text-amber-100 flex items-center gap-1 font-semibold">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{upcomingSlot.buildingRoom}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              {onOpenScheduleModal && (
                <button
                  type="button"
                  onClick={onOpenScheduleModal}
                  className="rounded-xl border-[2px] border-[#18181B] bg-white/20 hover:bg-white/30 px-3 py-2 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition cursor-pointer"
                  title="ดูตารางสอนทั้งหมด"
                >
                  <Calendar className="h-3.5 w-3.5" />
                </button>
              )}
              <Link
                href={`/dashboard/classroom?room=${upcomingSlot.classId}`}
                onClick={() => sound?.playPop?.()}
                className="inline-flex items-center gap-2 rounded-2xl border-[2px] border-[#18181B] bg-white px-4 py-2.5 text-xs font-black text-amber-950 shadow-[2px_2px_0px_#18181B] hover:bg-amber-50 hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition cursor-pointer whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5 text-amber-600" />
                <span>🔔 เตรียมเข้าห้องเรียน</span>
              </Link>
            </div>
          </div>
        </motion.div>
      )}

      {/* ─── 3. STATUS: FREE BREAK (ช่วงพัก / คาบถัดไปยังไม่ถึงเวลา) ─── */}
      {status === "FREE_BREAK" && upcomingSlot && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border-[2.5px] border-[#18181B] bg-[#F0F9FF] p-3.5 sm:px-5 sm:py-3 text-sky-950 shadow-[4px_4px_0px_#18181B]">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-[#18181B] bg-sky-200 text-sky-900 text-base shadow-[1.5px_1.5px_0px_#18181B]">
              ☕
            </span>
            <div>
              <p className="text-xs font-bold text-sky-700" suppressHydrationWarning>
                ช่วงพักผ่อน / เตรียมการสอน (ตอนนี้ {formattedCurrentTime} น.)
              </p>
              <p className="text-sm font-black text-sky-900">
                คาบถัดไป: ห้อง {upcomingSlot.roomName} · {upcomingSlot.subjectName} ({upcomingSlot.startTime} น.)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            {onOpenScheduleModal && (
              <button
                type="button"
                onClick={onOpenScheduleModal}
                className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white px-3 py-1.5 text-xs font-black text-sky-900 shadow-[2px_2px_0px_#18181B] hover:bg-sky-50 hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition cursor-pointer"
              >
                <Calendar className="h-3.5 w-3.5 text-sky-600" />
                <span>ดูตารางสอน</span>
              </button>
            )}
            <Link
              href={`/dashboard/classroom?room=${upcomingSlot.classId}`}
              className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-[#38BDF8] hover:bg-[#0EA5E9] px-3.5 py-1.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition"
            >
              <span>ไปที่ห้องเรียน</span>
              <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {/* ─── 4. STATUS: DONE TODAY (สอนครบทุกคาบแล้ว) ─── */}
      {status === "DONE_TODAY" && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border-[2.5px] border-[#18181B] bg-gradient-to-r from-[#FAF5FF] via-[#FDF2F8] to-[#FFFBEB] p-3.5 sm:px-5 sm:py-3 text-purple-950 shadow-[4px_4px_0px_#18181B]">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-[#18181B] bg-[#E9D5FF] text-purple-900 text-base shadow-[1.5px_1.5px_0px_#18181B]">
              🎉
            </span>
            <div>
              <p className="text-xs font-bold text-purple-700">ภารกิจการสอนวันนี้สำเร็จเรียบร้อย!</p>
              <p className="text-sm font-black text-purple-900" suppressHydrationWarning>
                คุณครูสอนครบทั้ง {todaySlots.length} คาบแล้วในวันนี้ พักผ่อนเติมพลังได้เลยครับ ✨
              </p>
            </div>
          </div>

          {onOpenScheduleModal && (
            <button
              type="button"
              onClick={onOpenScheduleModal}
              className="self-end sm:self-center inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white px-3.5 py-1.5 text-xs font-black text-purple-900 shadow-[2px_2px_0px_#18181B] hover:bg-purple-50 hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 text-purple-600" />
              <span>ตรวจดูตารางสอนสัปดาห์นี้</span>
            </button>
          )}
        </div>
      )}

      {/* ─── 5. STATUS: NO_CLASSES_TODAY (วันหยุด / ไม่มีคาบสอนวันนี้) ─── */}
      {status === "NO_CLASSES_TODAY" && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-3.5 sm:px-5 sm:py-3 text-slate-800 shadow-[4px_4px_0px_#18181B]">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-[#18181B] bg-[#FEF08A] text-amber-900 text-base shadow-[1.5px_1.5px_0px_#18181B]">
              🏖️
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-[#18181B] bg-amber-200/90 text-amber-950 px-2 py-0.5 text-[10px] font-black shadow-[1px_1px_0px_#18181B]">
                  ตารางสอนอัจฉริยะ
                </span>
                <span className="text-xs text-slate-600 font-bold" suppressHydrationWarning>
                  {upcomingSlot
                    ? `คาบสอนถัดไป: ${DAY_NAMES[upcomingSlot.dayOfWeek] || "วันจันทร์"} ${upcomingSlot.startTime} น.`
                    : "ไม่มีคาบสอนวันนี้"}
                </span>
              </div>
              <p className="mt-0.5 text-sm font-black text-slate-800">
                {upcomingSlot
                  ? `ห้อง ${upcomingSlot.roomName} · ${upcomingSlot.subjectName}${upcomingSlot.buildingRoom ? ` (${upcomingSlot.buildingRoom})` : ""}`
                  : "คุณครูไม่มีคาบสอนในวันนี้ สามารถจัดหรือตรวจดูตารางสอนล่วงหน้าได้"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            {onOpenScheduleModal && (
              <button
                type="button"
                onClick={onOpenScheduleModal}
                className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-white px-3.5 py-1.5 text-xs font-black text-amber-950 shadow-[2px_2px_0px_#18181B] hover:bg-amber-50 hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition cursor-pointer"
              >
                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                <span>📅 จัดการตารางสอน</span>
              </button>
            )}
            {upcomingSlot && (
              <Link
                href={`/dashboard/classroom?room=${upcomingSlot.classId}`}
                className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FACC15] px-3.5 py-1.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] hover:shadow-[3px_3px_0px_#18181B] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#18181B] transition"
              >
                <span>ดูห้องเรียน</span>
                <ChevronRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
