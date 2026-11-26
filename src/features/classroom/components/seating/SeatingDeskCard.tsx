"use client";

import React, { memo, useRef } from "react";
import { motion } from "framer-motion";
import { getStudent3DModel } from "@/lib/student-3d-models";
import { MascotSprite } from "@/components/classroom/MascotSprite";
import { useMascotGaze } from "@/hooks/useGlobalMouseGaze";
import { MASCOTS_DATA, detectStudentGender, resolveMascotForStudent, type MascotId } from "@/lib/classroom-mascots";
import type { Student, AttendanceStatus, LeaveSubType } from "../../types";
import { STARS_ENABLED } from "@/lib/features";

export interface AttendanceStyleDef {
  pillBg: string;
  cardBorder: string;
  label: string;
  shortIcon: string;
}

export function getAttendanceStyle(
  status?: AttendanceStatus,
  leaveSubType?: LeaveSubType
): AttendanceStyleDef {
  switch (status) {
    case "present":
      return {
        pillBg: "bg-[var(--wc-success-soft)] text-[var(--wc-success)] font-semibold",
        cardBorder: "border-[var(--wc-success)]",
        label: "มาเรียน",
        shortIcon: "✓",
      };
    case "late":
      return {
        pillBg: "bg-[var(--wc-warning-soft)] text-[var(--wc-warning)] font-semibold",
        cardBorder: "border-[#B7791F]",
        label: "สาย",
        shortIcon: "⏱",
      };
    case "leave":
      return {
        pillBg: "bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] font-semibold",
        cardBorder: "border-[var(--wc-primary)]",
        label: leaveSubType || "ลา",
        shortIcon: "📝",
      };
    case "absent":
      return {
        pillBg: "bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] font-semibold",
        cardBorder: "border-[var(--wc-danger)]",
        label: "ขาด",
        shortIcon: "✕",
      };
    default:
      return {
        pillBg: "bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)] font-medium",
        cardBorder: "border-[var(--wc-border)]",
        label: "ยังไม่เช็ค",
        shortIcon: "—",
      };
  }
}

export interface SeatingDeskCardProps {
  student: Student;
  gridColumn: number;
  isEditMode: boolean;
  isSelected: boolean;
  isBouncing: boolean;
  mascotId?: MascotId;
  leaveSubType?: LeaveSubType;
  onDragStart?: (id: string) => void;
  onDrop?: (targetId: string) => void;
  onClick: (student: Student) => void;
  onChangeMascotClick?: (student: Student) => void;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SeatingDeskCard: 3D Cute Classroom Study Desk Unit with Live Gaze Mascot
 * ─────────────────────────────────────────────────────────────────────────────
 * Features:
 * - Fluid Framer Motion physics with `layout` transitions on shuffle/sort
 * - Authentic 3D wooden desk aesthetic with chair backrest and metallic legs
 * - Class+ kid mascot (SVG) with live 9-direction gaze tracking
 * - Quick '🎭' character change button right on the desk
 * - Micro-interactions: Spring elevation, hover tilt, celebration sparkles
 */
export const SeatingDeskCard = memo(function SeatingDeskCard({
  student,
  gridColumn,
  isEditMode,
  isSelected,
  isBouncing,
  mascotId,
  leaveSubType,
  onDragStart,
  onDrop,
  onClick,
  onChangeMascotClick,
}: SeatingDeskCardProps) {
  const deskRef = useRef<HTMLElement>(null);
  const gaze = useMascotGaze(deskRef, { threshold: 45 });

  if (!student) return null;

  const style = getAttendanceStyle(student?.attendanceStatus, leaveSubType);
  const studentIndex = (student?.number ?? 1) - 1;
  const staggerDelay = (studentIndex % 6) * 0.28;

  // Resolve authentic mascot ID
  const resolvedMascotId: MascotId = resolveMascotForStudent(
    student,
    mascotId
  );

  return (
    <motion.article
      ref={deskRef as unknown as React.Ref<HTMLElement>}
      layout
      layoutId={student?.id}
      transition={{ type: "spring", stiffness: 280, damping: 24 }}
      draggable={isEditMode}
      onDragStart={() => onDragStart && onDragStart(student.id)}
      onDragOver={(e) => {
        if (isEditMode) e.preventDefault();
      }}
      onDrop={(e) => {
        if (isEditMode && onDrop) {
          e.preventDefault();
          onDrop(student.id);
        }
      }}
      onClick={() => onClick(student)}
      className={`group relative flex cursor-pointer flex-col items-center select-none w-full transition-transform duration-200 hover:z-40 ${
        isSelected ? "scale-105 z-30" : ""
      }`}
      style={{ gridColumn }}
    >
      <div className="relative flex w-full flex-col items-center">
        {/* ─── 1. Chair Backrest (พนักพิงเก้าอี้เรียนด้านหลังนักเรียน) ─── */}
        <div
          className="w-18 sm:w-22 h-9 rounded-t-2xl bg-[var(--wc-wash-butter)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] mx-auto -mb-6 relative z-0 flex items-start justify-center pt-1"
        >
          <div className="w-8 h-1 rounded-full bg-[#18181B]/20" />
        </div>

        {/* ─── 2. Student 3D Character Seated at the Desk ─── */}
        <div className="relative z-10 flex h-28 sm:h-32 w-full flex-col items-center justify-end -mb-3">
          <motion.div
            animate={
              isBouncing
                ? {
                    y: [0, 6, -20, -4, 0],
                    rotate: [0, -3, 3, -1, 0],
                    scale: [1, 1.1, 1],
                  }
                : {
                    y: [0, -3.5, 0],
                    rotate: [-0.7, 0.7, -0.7],
                  }
            }
            transition={
              isBouncing
                ? { duration: 0.7, ease: "easeOut" }
                : {
                    repeat: Infinity,
                    duration: 3.6,
                    ease: "easeInOut",
                    delay: staggerDelay,
                  }
            }
            whileHover={{ scale: 1.08, y: -4, rotate: 1.5 }}
            whileTap={{ scale: 0.95 }}
            className="cursor-pointer relative z-10 flex h-full w-full items-end justify-center"
          >
            {student?.photo && !mascotId && (student.photo.startsWith("data:") || student.photo.startsWith("blob:")) ? (
              <div className="relative h-18 w-18 sm:h-22 sm:w-22 mb-1 rounded-full overflow-hidden border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] bg-white ring-2 ring-[#FFE600]">
                <img
                  src={student.photo}
                  alt={student.name ?? "นักเรียน"}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="relative h-full w-full flex items-end justify-center">
                <MascotSprite
                  id={resolvedMascotId}
                  size={140}
                  direction={gaze.direction}
                  reaction={null}
                  className="drop-shadow-[0_8px_16px_rgba(0,0,0,0.2)]"
                />
              </div>
            )}

            {/* Quick Character Switch Button */}
            {onChangeMascotClick && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeMascotClick(student);
                }}
                title="เปลี่ยนตัวละครมาสคอต"
                className="absolute top-1 -right-1 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] border border-[var(--wc-border)] text-[11px] font-semibold transition-all hover:scale-115 active:scale-90 opacity-90 group-hover:opacity-100"
              >
                🎭
              </button>
            )}

            {/* Sparkle effects on celebration bounce */}
            {isBouncing && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                <span className="animate-ping absolute -top-2 -left-2 text-xl text-yellow-300">✨</span>
                <span
                  className="animate-ping absolute -top-3 right-0 text-xl text-amber-300"
                  style={{ animationDelay: "150ms" }}
                >
                  ★
                </span>
                <span
                  className="animate-ping absolute bottom-2 -right-2 text-lg text-yellow-200"
                  style={{ animationDelay: "250ms" }}
                >
                  ✦
                </span>
              </div>
            )}
          </motion.div>

          {/* Dynamic Ground Shadow */}
          <motion.div
            animate={{
              scale: [1, 0.85, 1],
              opacity: [0.32, 0.16, 0.32],
            }}
            transition={{
              repeat: Infinity,
              duration: 3.6,
              ease: "easeInOut",
              delay: staggerDelay,
            }}
            className="w-16 h-2.5 rounded-full bg-[#18181B]/20 blur-xs -mt-1 pointer-events-none z-0"
          />
        </div>

        {/* ─── 3. Study Desk Top (Soft Neo-Brutalism) ─── */}
        <div
          className={`relative z-20 flex w-full flex-col items-center justify-between rounded-2xl border-[3px] ${style?.cardBorder ?? "border-[var(--wc-border)]"} ${
            isSelected
              ? "bg-[var(--wc-primary-wash)] ring-4 ring-[rgba(61,90,214,.35)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
              : "bg-white shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:-translate-y-0.5"
          } p-2.5 sm:p-3 text-center transition-all duration-200`}
        >
          {/* Recessed Pencil Groove */}
          <div className="w-14 sm:w-16 h-1 rounded-full bg-[#18181B]/15 mx-auto mb-1.5" />

          {/* Top Row: Desk Number & Star Counter */}
          <div className="flex w-full items-center justify-between gap-1">
            <span className="rounded-lg bg-[var(--wc-paper-grain)] px-2 py-0.5 text-[10px] sm:text-xs font-semibold text-[var(--wc-text-secondary)] tabular-nums">
              #{student?.number ?? 0}
            </span>
            {STARS_ENABLED && (
            <span className="flex items-center gap-1 rounded-full bg-[var(--wc-secondary-wash)] px-2 py-0.5 text-[10px] sm:text-xs font-bold text-[var(--wc-secondary)] tabular-nums">
              ★ {student?.points ?? 0}
            </span>
            )}
          </div>

          {/* Center: Student Nameplate */}
          <span className="mt-1 w-full truncate text-xs sm:text-sm font-semibold text-[var(--wc-text-primary)]">
            {student?.name ?? "นักเรียน"}
          </span>

          {/* Bottom: Attendance Status Chip */}
          <span
            className={`mt-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-xs font-semibold ${
              style?.pillBg ?? "bg-slate-100 text-[var(--wc-text-primary)]"
            }`}
          >
            {style?.shortIcon ?? "✓"} {style?.label ?? "มาเรียน"}
          </span>
        </div>

        {/* ─── 4. Desk Legs & Floor Contact Shadow ─── */}
        <div className="flex w-full justify-between px-3 -mt-1 pointer-events-none z-10">
          <div className="w-2 h-3.5 rounded-b bg-[var(--wc-border-hover)]" />
          <div className="w-2 h-3.5 rounded-b bg-[var(--wc-border-hover)]" />
        </div>
        <div className="w-3/4 h-2 rounded-full bg-[#18181B]/15 blur-xs mx-auto -mt-1 pointer-events-none" />
      </div>
    </motion.article>
  );
});
