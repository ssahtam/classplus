"use client";

import React, { useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "framer-motion";
import { getStudent3DModel } from "@/lib/student-3d-models";
import { MascotSprite } from "@/components/classroom/MascotSprite";
import { MASCOTS_DATA, detectStudentGender, resolveMascotForStudent, type MascotId } from "@/lib/classroom-mascots";
import { useMascotGaze } from "@/hooks/useGlobalMouseGaze";
import type { Student, AttendanceStatus, LeaveSubType } from "../types";
import { STARS_ENABLED } from "@/lib/features";

// ─────────────────────────────────────────────────────────────────────────
// Hook: useCard3DTilt (Mouse tracking with GPU-accelerated spring physics)
// ─────────────────────────────────────────────────────────────────────────
export function useCard3DTilt(maxTilt = 8) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const isHovered = useMotionValue(0);

  const springConfig = { damping: 22, stiffness: 300, mass: 0.5 };

  // 3D Rotation (tilt) based on mouse position from card center
  const rotateX = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [maxTilt, -maxTilt]),
    springConfig
  );
  const rotateY = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [-maxTilt, maxTilt]),
    springConfig
  );

  // Character pops out in 3D space toward user with controlled elevation
  const characterZ = useSpring(
    useTransform(isHovered, [0, 1], [0, 18]),
    springConfig
  );
  const characterY = useSpring(
    useTransform(isHovered, [0, 1], [0, -5]),
    springConfig
  );
  const characterScale = useSpring(
    useTransform(isHovered, [0, 1], [1, 1.06]),
    springConfig
  );

  // Dynamic ground shadow moves in opposite direction of cursor (light source effect)
  const shadowX = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [8, -8]),
    springConfig
  );
  const shadowY = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [6, -3]),
    springConfig
  );
  const shadowScale = useSpring(
    useTransform(isHovered, [0, 1], [0.88, 1.15]),
    springConfig
  );
  const shadowOpacity = useSpring(
    useTransform(isHovered, [0, 1], [0.24, 0.45]),
    springConfig
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
    isHovered.set(1);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
    isHovered.set(0);
  };

  return {
    rotateX,
    rotateY,
    characterZ,
    characterY,
    characterScale,
    shadowX,
    shadowY,
    shadowScale,
    shadowOpacity,
    handleMouseMove,
    handleMouseLeave,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Component: Interactive 3D Avatar (with organic breathing motion & pop)
// ─────────────────────────────────────────────────────────────────────────
export interface Interactive3DAvatarProps {
  studentId?: string;
  avatar?: string;
  photo?: string;
  studentNumber?: number;
  studentName?: string;
  room?: string;
  className?: string;
  isBouncing?: boolean;
  showIdle?: boolean;
  characterZ?: MotionValue<number>;
  characterY?: MotionValue<number>;
  characterScale?: MotionValue<number>;
  shadowX?: MotionValue<number>;
  shadowY?: MotionValue<number>;
  shadowScale?: MotionValue<number>;
  shadowOpacity?: MotionValue<number>;
}

export const Interactive3DAvatar: React.FC<Interactive3DAvatarProps> = ({
  studentId,
  avatar,
  photo,
  studentNumber = 1,
  studentName,
  room,
  className = "h-28 w-28",
  isBouncing = false,
  showIdle = true,
  characterZ,
  characterY,
  characterScale,
  shadowX,
  shadowY,
  shadowScale,
  shadowOpacity,
}) => {
  const avatarRef = useRef<HTMLDivElement>(null);
  const gaze = useMascotGaze(avatarRef, { threshold: 45 });

  const resolvedMascotId: MascotId = resolveMascotForStudent({
    id: studentId,
    name: studentName,
    number: studentNumber,
    avatar,
    photo,
    room,
  });

  const studentIndex = (studentNumber ?? 1) - 1;
  const staggerDelay = (studentIndex % 6) * 0.28;

  return (
    <div
      ref={avatarRef}
      className={`relative flex flex-col items-center justify-end select-none ${className}`}
    >
      {/* 3D Character Layer with Organic Motion */}
      <motion.div
        animate={
          isBouncing
            ? {
                y: [0, 6, -20, -4, 0],
                rotate: [0, -3, 3, -1, 0],
                scale: [1, 1.1, 1],
              }
            : showIdle
            ? {
                y: [0, -3.5, 0],
                rotate: [-0.8, 0.8, -0.8],
              }
            : { y: 0, rotate: 0 }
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
        whileHover={{ scale: 1.06, y: -4, rotate: 1.2 }}
        whileTap={{ scale: 0.95 }}
        style={{
          z: characterZ || 0,
          transformStyle: "preserve-3d",
        }}
        className="relative z-10 flex h-full w-full items-end justify-center cursor-pointer"
      >
        {photo ? (
          <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-2xl overflow-hidden border-2 border-amber-300 shadow-md bg-white ring-2 ring-white/90">
            <img
              src={photo}
              alt={studentName ?? `นักเรียนคนที่ ${studentNumber}`}
              className="h-full w-full object-cover"
            />
            <span className="absolute bottom-1 right-1 rounded-full bg-slate-900/80 px-1.5 py-0.2 text-[8px] font-semibold text-white">
              #{studentNumber}
            </span>
          </div>
        ) : (
          <div className="relative h-full w-full flex items-end justify-center pb-0">
            <MascotSprite
              id={resolvedMascotId}
              size={135}
              direction={gaze.direction}
              reaction={null}
              className="drop-shadow-[0_8px_16px_rgba(0,0,0,0.18)]"
            />
          </div>
        )}

        {/* Sparkle effects on celebration bounce */}
        {isBouncing && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <span className="animate-ping absolute -top-2 -left-2 text-xl text-yellow-300">✨</span>
            <span className="animate-ping absolute -top-3 right-0 text-xl text-amber-300" style={{ animationDelay: "150ms" }}>★</span>
            <span className="animate-ping absolute bottom-2 -right-2 text-lg text-yellow-200" style={{ animationDelay: "250ms" }}>✦</span>
          </div>
        )}
      </motion.div>

      {/* Dynamic Ground Drop Shadow */}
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
        style={{
          x: shadowX || 0,
          y: shadowY || 0,
        }}
        className="w-16 h-2.5 rounded-full bg-slate-950/30 blur-xs -mt-1 pointer-events-none relative z-0"
      />
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Component: StudentDeskCard3D (Complete 3D Tilt Card for Grid View)
// ─────────────────────────────────────────────────────────────────────────
export interface StudentDeskCard3DProps {
  student: Student;
  isSleeping: boolean;
  isAwake: boolean;
  isBouncing: boolean;
  floatingBadge: { studentId: string; text: string } | null;
  activeStudentStars: Array<{ id: number; studentId: string; amount: number; customText?: string }>;
  onClick: () => void;
  onAddPoint: (studentId: string, amount: number) => void;
  onSnapPhoto?: (student: Student) => void;
  onChangeMascotClick?: (student: Student) => void;
}

export const StudentDeskCard3D: React.FC<StudentDeskCard3DProps> = ({
  student,
  isSleeping,
  isAwake,
  isBouncing,
  floatingBadge,
  activeStudentStars,
  onClick,
  onAddPoint,
  onSnapPhoto,
  onChangeMascotClick,
}) => {
  const {
    rotateX,
    rotateY,
    characterZ,
    characterY,
    characterScale,
    shadowX,
    shadowY,
    shadowScale,
    shadowOpacity,
    handleMouseMove,
    handleMouseLeave,
  } = useCard3DTilt(8);

  const isAbsent = student?.attendanceStatus === "absent";
  const isLate = student?.attendanceStatus === "late";
  const isLeave = student?.attendanceStatus === "leave";

  return (
    <div
      style={{ perspective: 1000 }}
      className="group relative select-none w-full hover:z-30"
    >
      <motion.div
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={{ scale: 0.96 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className={`relative flex min-h-[235px] sm:min-h-[255px] w-full flex-col items-center justify-between rounded-[20px] bg-white p-3 sm:p-3.5 shadow-[0_2px_8px_rgba(91,74,50,.08)] border border-[var(--wc-border)] cursor-pointer transition-all duration-200 hover:shadow-[0_2px_8px_rgba(91,74,50,.08)] hover:-translate-y-1 ${
          isBouncing ? "ring-4 ring-[#FFE600]" : ""
        } ${isSleeping ? "opacity-75" : ""}`}
      >
        {/* Floating Toast Badge */}
        {Boolean(floatingBadge && floatingBadge.studentId === student?.id) && (
          <div className="animate-float-up-star pointer-events-none absolute -top-4 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--wc-success-soft)] text-[var(--wc-text-primary)] border border-[var(--wc-border)] font-semibold px-3 py-0.5 text-xs shadow-[0_2px_8px_rgba(91,74,50,.08)]">
            {floatingBadge?.text}
          </div>
        )}

        {/* Floating Award Stars */}
        {STARS_ENABLED && activeStudentStars?.map((star) => (
          <div
            key={star.id}
            className="animate-float-up-star pointer-events-none absolute -top-4 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--wc-wash-butter)] border border-[var(--wc-border)] px-3 py-0.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]"
          >
            {star.customText ?? (star.amount > 0 ? `+${star.amount} ★` : `${star.amount} ★`)}
          </div>
        ))}

        {/* Sleeping / Awake Badges */}
        {isSleeping && (
          <span className="absolute -top-2 right-2 text-base animate-pulse drop-shadow-sm z-30 select-none">
            💤
          </span>
        )}
        {isAwake && (
          <span className="absolute -top-2 right-2 rounded-full bg-[var(--wc-success-soft)] border border-[var(--wc-border)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] z-30">
            ตื่นแล้ว!
          </span>
        )}

        {/* ─── 1. Top Header: Student Number & Star Count ─── */}
        <div
          style={{ transform: "translateZ(14px)" }}
          className="flex w-full items-center justify-between z-20"
        >
          <div className="flex items-center gap-1">
            <span className="grid h-6 min-w-[26px] px-1.5 place-items-center rounded-lg bg-[#18181B] text-[11px] font-semibold text-white shadow-[0_2px_8px_rgba(91,74,50,.08)]">
              #{student?.number ?? 0}
            </span>
            {student?.studentCode && (
              <span className="rounded-md bg-white border border-[var(--wc-border)] px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                {student.studentCode}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {STARS_ENABLED && (<>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddPoint(student.id, 1);
              }}
              title="ให้ดาวด่วน +1"
              className="grid h-6 w-6 place-items-center rounded-full bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] text-xs font-semibold border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition-transform active:translate-x-[0.5px] active:translate-y-[0.5px] cursor-pointer"
            >
              +
            </button>
            <span className="flex items-center gap-1 rounded-full bg-[var(--wc-wash-butter)] border border-[var(--wc-border)] px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
              ★ {student?.points ?? 0}
            </span>
            </>)}
          </div>
        </div>

        {/* ─── 2. Center Stage: Warm Pastel Pedestal Showcase ─── */}
        <div
          style={{ transform: "translateZ(18px)" }}
          className="relative my-1 flex h-28 sm:h-32 w-full flex-col items-center justify-end rounded-[1.4rem] bg-[#FAF7EE] border border-[var(--wc-border)] p-1.5 overflow-hidden shadow-inner group/stage"
        >
          {/* Quick Mascot Switcher Button */}
          {onChangeMascotClick && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeMascotClick(student);
              }}
              className="absolute top-1.5 left-1.5 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--wc-wash-butter)] hover:bg-[#EFD68A] text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)] border border-[var(--wc-border)] text-xs font-semibold transition-all hover:scale-115 active:scale-90 cursor-pointer"
              title="เปลี่ยนตัวละครมาสคอต"
            >
              🎭
            </button>
          )}

          {/* Camera snap hover button */}
          {onSnapPhoto && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSnapPhoto(student);
              }}
              className="absolute top-1.5 right-1.5 z-30 grid h-6 w-6 place-items-center rounded-full bg-white text-[var(--wc-text-primary)] hover:bg-[var(--wc-wash-butter)] border border-[var(--wc-border)] shadow-[0_2px_8px_rgba(91,74,50,.08)] transition text-[10px] opacity-0 group-hover/stage:opacity-100 cursor-pointer"
              title="ถ่ายรูป / เปลี่ยนรูปนักเรียน"
            >
              📷
            </button>
          )}

          {/* Interactive 3D Model or Real Student Photo */}
          <Interactive3DAvatar
            studentId={student?.id}
            avatar={student?.avatar}
            photo={student?.photo}
            studentNumber={student?.number ?? 1}
            studentName={student?.name}
            className="h-26 sm:h-30 w-full"
            isBouncing={isBouncing}
            characterZ={characterZ}
            characterY={characterY}
            characterScale={characterScale}
            shadowX={shadowX}
            shadowY={shadowY}
            shadowScale={shadowScale}
            shadowOpacity={shadowOpacity}
          />
        </div>

        {/* ─── 3. Bottom Identity & Attendance Plate ─── */}
        <div
          style={{ transform: "translateZ(12px)" }}
          className="flex w-full flex-col items-center gap-1 z-20 pt-0.5"
        >
          <p className="w-full truncate text-center text-xs sm:text-sm font-semibold text-[var(--wc-text-primary)]">
            {student?.name ?? "นักเรียน"}
          </p>

          <div className="flex items-center gap-1">
            {isAbsent ? (
              <span className="rounded-full bg-[var(--wc-danger-soft)] border border-[var(--wc-border)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                ✕ ขาดเรียน
              </span>
            ) : isLate ? (
              <span className="rounded-full bg-[var(--wc-wash-butter)] border border-[var(--wc-border)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                ⏱ สาย
              </span>
            ) : isLeave ? (
              <span className="rounded-full bg-[#38BDF8] border border-[var(--wc-border)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                ○ ลา
              </span>
            ) : (
              <span className="rounded-full bg-[var(--wc-success-soft)] border border-[var(--wc-border)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-primary)] shadow-[0_2px_8px_rgba(91,74,50,.08)]">
                ✓ มาเรียน
              </span>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Component: SeatingDeskCard3D (Complete 3D Study Desk Unit for Seating Chart)
// ─────────────────────────────────────────────────────────────────────────
export interface SeatingDeskCard3DProps {
  student: Student;
  gridColumn: number;
  isEditMode: boolean;
  isSelected: boolean;
  isBouncing: boolean;
  style: {
    pillBg: string;
    cardBorder: string;
    label: string;
    shortIcon: string;
    bg?: string;
  };
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onClick: () => void;
}

export const SeatingDeskCard3D: React.FC<SeatingDeskCard3DProps> = ({
  student,
  gridColumn,
  isEditMode,
  isSelected,
  isBouncing,
  style,
  onDragStart,
  onDragOver,
  onDrop,
  onClick,
}) => {
  const {
    rotateX,
    rotateY,
    characterZ,
    characterY,
    characterScale,
    shadowX,
    shadowY,
    shadowScale,
    shadowOpacity,
    handleMouseMove,
    handleMouseLeave,
  } = useCard3DTilt(8);

  const studentIndex = (student?.number ?? 1) - 1;
  const staggerDelay = (studentIndex % 6) * 0.28;

  return (
    <article
      style={{ gridColumn, perspective: 1000 }}
      draggable={isEditMode}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onClick}
      className={`group relative flex cursor-pointer flex-col items-center select-none w-full transition-all duration-200 hover:z-40 ${
        isSelected ? "scale-105 z-30" : ""
      }`}
    >
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={{ scale: 0.96 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className="relative flex w-full flex-col items-center"
      >
        {/* ─── 1. Chair Backrest (พนักพิงเก้าอี้เรียนด้านหลัง) ─── */}
        <div
          style={{ transform: "translateZ(0px)" }}
          className="w-18 sm:w-22 h-9 rounded-t-2xl bg-amber-200/80 border-2 border-amber-300/80 shadow-2xs mx-auto -mb-6 relative z-0 flex items-start justify-center pt-1"
        >
          <div className="w-8 h-1 rounded-full bg-amber-300/60" />
        </div>

        {/* ─── 2. 3D Student Character at the Desk ─── */}
        <div
          style={{ transform: "translateZ(18px)" }}
          className="relative z-10 flex h-24 sm:h-28 w-full flex-col items-center justify-end -mb-3"
        >
          <Interactive3DAvatar
            avatar={student?.avatar}
            photo={student?.photo}
            studentNumber={student?.number ?? 1}
            studentName={student?.name}
            className="h-24 sm:h-28 w-full"
            isBouncing={isBouncing}
            characterZ={characterZ}
            characterY={characterY}
            characterScale={characterScale}
            shadowX={shadowX}
            shadowY={shadowY}
            shadowScale={shadowScale}
            shadowOpacity={shadowOpacity}
          />
        </div>

        {/* ─── 3. Authentic Wooden Study Desk Top (โต๊ะเรียนไม้แท้ สไตล์ 3D Cute Modern) ─── */}
        <div
          style={{ transform: "translateZ(26px)" }}
          className={`relative z-20 flex w-full flex-col items-center justify-between rounded-2xl border-2 ${
            isSelected
              ? "border-amber-400 bg-amber-100 ring-4 ring-amber-400 shadow-xl"
              : (style?.cardBorder ?? "border-amber-300/80") +
                " bg-gradient-to-b from-[#FFFDF8] via-[#FAF4E6] to-[#F3E7CA]"
          } p-2.5 sm:p-3 text-center shadow-md transition-all duration-300 group-hover:shadow-xl group-hover:border-amber-400`}
        >
          {/* Recessed Pencil Groove (ร่องวางดินสอบนโต๊ะเรียน) */}
          <div className="w-14 sm:w-16 h-1 rounded-full bg-amber-900/10 mx-auto mb-1.5 shadow-inner" />

          {/* Top Row: Desk Number & Star Counter */}
          <div className="flex w-full items-center justify-between">
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] sm:text-xs font-semibold text-white shadow-2xs">
              #{student?.number ?? 0}
            </span>
            {STARS_ENABLED && (
            <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] sm:text-xs font-semibold text-amber-950 shadow-2xs">
              ★ {student?.points ?? 0}
            </span>
            )}
          </div>

          {/* Center: Student Nameplate */}
          <span className="mt-1 w-full truncate text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-amber-900 transition-colors">
            {student?.name ?? "นักเรียน"}
          </span>

          {/* Bottom: Attendance Status Chip */}
          <span
            className={`mt-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-xs font-bold shadow-2xs ${
              style?.pillBg ?? "bg-slate-100 text-slate-700"
            }`}
          >
            {style?.shortIcon ?? "✓"} {style?.label ?? "มาเรียน"}
          </span>
        </div>

        {/* ─── 4. Desk Legs & Floor Contact Shadow ─── */}
        <div className="flex w-full justify-between px-3 -mt-1 pointer-events-none z-10">
          <div className="w-1.5 h-3 rounded-b bg-slate-400 shadow-2xs" />
          <div className="w-1.5 h-3 rounded-b bg-slate-400 shadow-2xs" />
        </div>
        <div className="w-3/4 h-2 rounded-full bg-amber-950/15 blur-xs mx-auto -mt-1 pointer-events-none" />
      </motion.div>
    </article>
  );
};
