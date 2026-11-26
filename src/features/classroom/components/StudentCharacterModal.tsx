"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Star,
  Sparkles,
  X,
  Check,
  Award,
  Heart,
  ThumbsUp,
  Clock,
  UserX,
  Calendar,
  Compass,
  Camera,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { useCard3DTilt } from "./Student3DCard";
import { getStudentAvatarUrl } from "@/lib/student-3d-models";
import { MascotSprite } from "@/components/classroom/MascotSprite";
import { MASCOTS_DATA, resolveMascotForStudent, type MascotId } from "@/lib/classroom-mascots";
import { STARS_ENABLED } from "@/lib/features";

export interface StudentData {
  id: string | number;
  name: string;
  no: number | string;
  studentCode?: string;
  avatar: string;
  photo?: string;
  room?: string;
  points?: number;
  attendanceStatus?: "present" | "late" | "leave" | "absent" | null;
  mascotId?: MascotId;
}

export interface StudentCharacterProps {
  imageSrc: string;
  name: string;
  no?: number | string;
  points?: number;
  delay?: number;
  isBouncing?: boolean;
  onClick?: () => void;
  className?: string;
  showBadge?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────
// 1. ตัวละครลอยดุ๊กดิ๊ก (Idle Floating & Breathing with Dynamic Ground Shadow)
// ─────────────────────────────────────────────────────────────────────────
export const StudentCharacter: React.FC<StudentCharacterProps> = ({
  imageSrc,
  name,
  no,
  points,
  delay = 0,
  isBouncing = false,
  onClick,
  className = "",
  showBadge = true,
}) => {
  const calculatedDelay = (Number(no || 1) % 5) * 0.35 + delay;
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
  } = useCard3DTilt(10);

  return (
    <div style={{ perspective: 1000 }} className="select-none">
      <motion.div
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={{ scale: 0.95 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className={`group relative flex flex-col items-center cursor-pointer ${className}`}
      >
        {/* เลขที่กำกับด้านบน */}
        {showBadge && no !== undefined && (
          <span
            style={{ transform: "translateZ(18px)" }}
            className="absolute -top-1 left-2 z-20 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-black text-white shadow-xs backdrop-blur-xs"
          >
            #{no}
          </span>
        )}

        {/* แต้มดาวมุมขวาบน */}
        {STARS_ENABLED && points !== undefined && (
          <span
            style={{ transform: "translateZ(18px)" }}
            className="absolute -top-1 right-2 z-20 flex items-center gap-0.5 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-black text-amber-900 shadow-xs"
          >
            <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
            <span>{points}</span>
          </span>
        )}

        {/* 3D Character Layer with Pop & Depth */}
        <motion.div
          style={{
            z: characterZ,
            y: characterY,
            scale: characterScale,
            transformStyle: "preserve-3d",
          }}
          className="relative z-10"
        >
          {/* Floating/Breathing micro-animation */}
          <motion.div
            animate={
              isBouncing
                ? {
                    y: [0, 8, -26, -6, 0],
                    scale: [1, 0.9, 1.15, 1.02, 1],
                    rotate: [0, 0, -6, 4, 0],
                  }
                : {
                    y: [0, -4, 0],
                    rotate: [-1, 1, -1],
                  }
            }
            transition={
              isBouncing
                ? { duration: 0.65, ease: "easeOut" }
                : {
                    repeat: Infinity,
                    duration: 3.8,
                    ease: "easeInOut",
                    delay: calculatedDelay,
                  }
            }
          >
            <img
              src={imageSrc}
              alt={name}
              className="w-28 h-28 sm:w-32 sm:h-32 object-contain drop-shadow-md transition-transform group-hover:brightness-105"
              loading="lazy"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.includes("primary-boy-1.png")) {
                  target.src = "/students/primary-boy-1.png";
                }
              }}
            />
          </motion.div>
        </motion.div>

        {/* Dynamic Ground Shadow that shifts opposite to cursor */}
        <motion.div
          style={{
            x: shadowX,
            y: shadowY,
            scale: shadowScale,
            opacity: shadowOpacity,
          }}
          className="w-16 h-3 rounded-full bg-slate-900/35 blur-xs -mt-1 pointer-events-none relative z-0"
        />

        {/* ชื่อนักเรียน */}
        <p
          style={{ transform: "translateZ(14px)" }}
          className="mt-1 text-xs font-black text-slate-800 group-hover:text-amber-800 transition-colors truncate max-w-[100px] z-20"
        >
          {name}
        </p>
      </motion.div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// 2. Pop-up สปริงเด้งนุ่มนวล (Cute Spring Pop-up Modal)
// ─────────────────────────────────────────────────────────────────────────
export interface StudentModalProps {
  accessCodeControl?: React.ReactNode;
  opensDailyEntry?: boolean;
  isOpen: boolean;
  onClose: () => void;
  student: StudentData | null;
  onAwardPoints?: (studentId: string, amount: number, reason?: string) => void;
  onUpdateAttendance?: (studentId: string, status: "present" | "late" | "leave" | "absent") => void;
  onToggleRoutine?: (studentId: string, routine: "milk" | "teeth" | "lunch") => void;
  routines?: { milk?: boolean; teeth?: boolean; lunch?: boolean };
  onOpenRadialStage?: () => void;
  onSnapPhoto?: (studentId: string) => void;
  onChangeMascot?: (studentId: string) => void;
  onClearPhoto?: (studentId: string) => void;
}

export const StudentModal: React.FC<StudentModalProps> = ({
  accessCodeControl,
  opensDailyEntry,
  isOpen,
  onClose,
  student,
  onAwardPoints,
  onUpdateAttendance,
  onToggleRoutine,
  routines = {},
  onOpenRadialStage,
  onSnapPhoto,
  onChangeMascot,
  onClearPhoto,
}) => {
  const [awardEffect, setAwardEffect] = useState<{ amount: number; reason: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitTimerRef = useRef<NodeJS.Timeout | number | null>(null);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  const handleGivePoints = (amount: number, reason: string) => {
    if (!student || isSubmitting) return;
    setIsSubmitting(true);
    if (amount > 0) {
      sound?.playStarChime();
    } else {
      sound?.playTakeStar();
    }
    setAwardEffect({ amount, reason });

    if (onAwardPoints && student?.id !== undefined) {
      onAwardPoints(String(student.id), amount, reason);
    }

    if (submitTimerRef.current !== null) {
      clearTimeout(submitTimerRef.current);
    }
    submitTimerRef.current = setTimeout(() => {
      setAwardEffect(null);
      setIsSubmitting(false);
    }, 600);
  };

  const resolvedMascotId: MascotId = resolveMascotForStudent({
    id: student?.id,
    name: student?.name,
    number: student?.no,
    avatar: student?.avatar,
    photo: student?.photo,
    room: student?.room,
    mascotId: student?.mascotId,
  });

  return (
    <AnimatePresence>
      {isOpen && student && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none">
          {/* Backdrop Soft Charcoal Neo-Brutalist Blur */}
          <motion.div
            key="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              sound.playPop();
              onClose();
            }}
            className="absolute inset-0 bg-[#18181B]/40 backdrop-blur-sm"
          />

          {/* Pop-up Card: Soft Neo-Brutalism + Spring Physics */}
          <motion.div
            key="modal-container"
            initial={{ scale: 0.85, opacity: 0, y: 25 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.88, opacity: 0, y: 15 }}
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-[#FFFDF7] border-[3px] border-[#18181B] rounded-[2.5rem] p-5 sm:p-6 shadow-[6px_6px_0px_#18181B] max-w-sm w-full text-center overflow-visible"
          >
            {/* ป้ายเลขที่มุมบนซ้าย */}
            <div className="absolute top-4 left-4">
              <span className="rounded-full bg-[#FFE600] text-[#18181B] border-[2px] border-[#18181B] font-black px-3 py-1 text-xs shadow-[2px_2px_0px_#18181B]">
                เลขที่ {student?.no ?? "-"}
              </span>
            </div>

            {/* ปุ่มปิดมุมบนขวา */}
            <button
              type="button"
              onClick={() => {
                sound.playPop();
                onClose();
              }}
              title="ปิดหน้าต่าง"
              className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-white hover:bg-[#F87171] hover:text-white text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>

            {/* ตัวละครใน Modal มีอนิเมชันต้อนรับ เด้งดุ๊กดิ๊ก */}
            <motion.div
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", delay: 0.08, stiffness: 400, damping: 20 }}
              className="flex justify-center -mt-14 sm:-mt-16 mb-2 relative"
            >
              <div className="relative">
                <motion.div
                  animate={{ y: [0, -5, 0], rotate: [0, 0.8, -0.8, 0] }}
                  transition={{ repeat: Infinity, duration: 3.5, ease: "easeInOut" }}
                >
                  {student?.photo ? (
                    <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-[3px] border-[#18181B] shadow-[4px_4px_0px_#18181B] bg-white ring-4 ring-[#FFE600]/80">
                      <img
                        src={student.photo}
                        alt={student?.name ?? "นักเรียน"}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : resolvedMascotId ? (
                    <div className="w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center drop-shadow-[0_8px_16px_rgba(0,0,0,0.2)] transform-gpu">
                      <MascotSprite id={resolvedMascotId} size={118} direction={4} />
                    </div>
                  ) : (
                    <img
                      src={getStudentAvatarUrl({
                        number: typeof student?.no === "number" ? student.no : Number(student?.no) || 1,
                        avatar: student?.avatar,
                        photo: student?.photo,
                        name: student?.name,
                      })}
                      alt={student?.name ?? "นักเรียน"}
                      className="w-28 h-28 sm:w-32 sm:h-32 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.2)] transform-gpu"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.src.includes("primary-boy-1.png")) {
                          target.src = "/students/primary-boy-1.png";
                        }
                      }}
                    />
                  )}
                </motion.div>

                {/* ถ่ายรูปนักเรียน */}
                {onSnapPhoto && student && (
                  <button
                    type="button"
                    onClick={() => onSnapPhoto(String(student.id))}
                    title="ถ่ายรูปนักเรียน"
                    className="absolute -bottom-1 -right-1 z-20 grid h-8 w-8 place-items-center rounded-full bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all hover:scale-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
                  >
                    <Camera className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}

                {/* ลบรูปถ่าย */}
                {Boolean(student?.photo && onClearPhoto) && (
                  <button
                    type="button"
                    onClick={() => {
                      sound?.playPop?.();
                      if (student && onClearPhoto) {
                        onClearPhoto(String(student.id));
                      }
                    }}
                    title="ลบรูปถ่ายเพื่อใช้มาสคอตการ์ตูน"
                    className="absolute -top-1 -right-1 z-20 grid h-7 w-7 place-items-center rounded-full bg-[#F87171] hover:bg-rose-600 text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] text-xs font-black transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    ✕
                  </button>
                )}

                {/* เปลี่ยนตัวละครมาสคอต */}
                {onChangeMascot && student && (
                  <button
                    type="button"
                    onClick={() => {
                      sound?.playPop?.();
                      onChangeMascot(String(student.id));
                    }}
                    title="เปลี่ยนตัวละครมาสคอต"
                    className="absolute -bottom-1 -left-2 z-20 flex items-center gap-1 rounded-full bg-[#C084FC] hover:bg-[#A855F7] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] px-3 py-1 text-[11px] font-black transition-all hover:scale-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
                  >
                    <span>🎭</span>
                    <span>เปลี่ยนตัว</span>
                  </button>
                )}

                {/* แอนิเมชันตัวเลขดาวเด้งลอยเมื่อกดให้คะแนน (+1, +2, +3, +5) */}
                <AnimatePresence>
                  {awardEffect !== null && (
                    <motion.div
                      initial={{ scale: 0.3, opacity: 0, y: 10 }}
                      animate={{ scale: 1.25, opacity: 1, y: -34 }}
                      exit={{ scale: 1.5, opacity: 0, y: -55 }}
                      transition={{ duration: 0.75, ease: "easeOut" }}
                      className={`absolute -top-4 left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-1.5 rounded-full px-3.5 py-1 border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B] text-xs font-black ${
                        awardEffect.amount > 0 ? "bg-[#FFE600] text-[#18181B]" : "bg-[#F87171] text-white"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" />
                      <span>{awardEffect.amount > 0 ? `+${awardEffect.amount}` : awardEffect.amount}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* ข้อมูลประจำตัวนักเรียน */}
            <div className="space-y-1">
              <h3 className="text-2xl font-black text-[#18181B] tracking-tight">{student?.name ?? "นักเรียน"}</h3>
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#18181B]/70">
                <span>{student?.room || "ห้องเรียน"}</span>
                <span>•</span>
                <span>เลขที่ {student?.no ?? "-"}</span>
                {student?.studentCode && (
                  <>
                    <span>•</span>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-white text-[#18181B] font-mono text-xs font-black border-[1.5px] border-[#18181B]">
                      เลขประจำตัว {student.studentCode}
                    </span>
                  </>
                )}
              </div>

              {isOpen && accessCodeControl}
              {/* ป้ายคะแนนสะสมปัจจุบัน */}
              {STARS_ENABLED && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE600] border-[2px] border-[#18181B] shadow-[2.5px_2.5px_0px_#18181B] px-3.5 py-1 text-xs font-black text-[#18181B] mt-1">
                <Star className="h-3.5 w-3.5 fill-[#18181B] text-[#18181B]" />
                <span>คะแนนสะสม: {student?.points ?? 0} ดาว</span>
              </div>
              )}
            </div>

            {/* แถบเช็คชื่อนักเรียนด่วน (Attendance Quick Bar) */}
            {onUpdateAttendance && (
              <div className="mt-3.5 flex items-center justify-center gap-1 bg-white border-[2px] border-[#18181B] p-1 rounded-2xl shadow-[2.5px_2.5px_0px_#18181B]">
                <button
                  type="button"
                  aria-pressed={student?.attendanceStatus === "present"}
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onUpdateAttendance(String(student.id), "present");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    student?.attendanceStatus === "present"
                      ? "bg-[#68CE9E] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                      : "text-[#18181B]/70 hover:bg-[#18181B]/5 hover:text-[#18181B]"
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>มาเรียน</span>
                </button>
                <button
                  type="button"
                  aria-pressed={student?.attendanceStatus === "late"}
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onUpdateAttendance(String(student.id), "late");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    student?.attendanceStatus === "late"
                      ? "bg-[#FFE600] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                      : "text-[#18181B]/70 hover:bg-[#18181B]/5 hover:text-[#18181B]"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>สาย</span>
                </button>
                <button
                  type="button"
                  aria-pressed={student?.attendanceStatus === "leave"}
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onUpdateAttendance(String(student.id), "leave");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    student?.attendanceStatus === "leave"
                      ? "bg-[#38BDF8] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                      : "text-[#18181B]/70 hover:bg-[#18181B]/5 hover:text-[#18181B]"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>ลา</span>
                </button>
                <button
                  type="button"
                  aria-pressed={student?.attendanceStatus === "absent"}
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playWarning?.();
                    if (student?.id !== undefined) {
                      onUpdateAttendance(String(student.id), "absent");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    student?.attendanceStatus === "absent"
                      ? "bg-[#F87171] text-white border-[1.5px] border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                      : "text-[#18181B]/70 hover:bg-[#18181B]/5 hover:text-[#18181B]"
                  }`}
                >
                  <UserX className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>ขาด</span>
                </button>
              </div>
            )}

            {/* กิจวัตรประจำวัน (Routines: นม, แปรงฟัน, อาหารกลางวัน) */}
            {onToggleRoutine && (
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onToggleRoutine(String(student.id), "milk");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-1.5 px-2 text-xs font-black border-[2px] border-[#18181B] transition-all cursor-pointer active:translate-x-[1px] active:translate-y-[1px] ${
                    routines?.milk
                      ? "bg-[#38BDF8] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                      : "bg-white text-[#18181B]/60 hover:bg-sky-50 shadow-[1px_1px_0px_#18181B]"
                  }`}
                >
                  <span>🥛</span>
                  <span>{opensDailyEntry ? "เปิดบันทึกนม" : "ดื่มนม"}</span>
                  {routines?.milk && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onToggleRoutine(String(student.id), "teeth");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-1.5 px-2 text-xs font-black border-[2px] border-[#18181B] transition-all cursor-pointer active:translate-x-[1px] active:translate-y-[1px] ${
                    routines?.teeth
                      ? "bg-[#68CE9E] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                      : "bg-white text-[#18181B]/60 hover:bg-teal-50 shadow-[1px_1px_0px_#18181B]"
                  }`}
                >
                  <span>🪥</span>
                  <span>{opensDailyEntry ? "เปิดบันทึกแปรงฟัน" : "แปรงฟัน"}</span>
                  {routines?.teeth && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    if (student?.id !== undefined) {
                      onToggleRoutine(String(student.id), "lunch");
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-1.5 px-2 text-xs font-black border-[2px] border-[#18181B] transition-all cursor-pointer active:translate-x-[1px] active:translate-y-[1px] ${
                    routines?.lunch
                      ? "bg-[#FB923C] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                      : "bg-white text-[#18181B]/60 hover:bg-orange-50 shadow-[1px_1px_0px_#18181B]"
                  }`}
                >
                  <span>🍱</span>
                  <span>{opensDailyEntry ? "เปิดบันทึกอาหาร" : "อาหาร"}</span>
                  {routines?.lunch && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
              </div>
            )}

            {/* ปุ่มกดมอบคะแนนพฤติกรรมเชิงบวก */}
            {STARS_ENABLED && (
            <div className="mt-3.5 space-y-2">
              <p className="text-[10px] font-black tracking-widest text-[#18181B]/60 uppercase">
                ⭐ มอบคะแนนความดี (Positive Behavior)
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleGivePoints(1, "ตอบคำถามถูกต้อง")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#68CE9E] hover:bg-[#56BA8C] text-[#18181B] font-black px-3 py-2 text-xs border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B] transition-all active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-[1px_1px_0px_#18181B] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>+1 ตอบคำถาม</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleGivePoints(2, "ช่วยเหลืองานกลุ่ม")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] font-black px-3 py-2 text-xs border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B] transition-all active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-[1px_1px_0px_#18181B] cursor-pointer"
                >
                  <ThumbsUp className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>+2 ช่วยงานกลุ่ม</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleGivePoints(3, "มีวินัยและจิตสาธารณะ")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#18181B] font-black px-3 py-2 text-xs border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B] transition-all active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-[1px_1px_0px_#18181B] cursor-pointer"
                >
                  <Heart className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>+3 จิตสาธารณะ</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleGivePoints(5, "ผลงานยอดเยี่ยม")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#F43F5E] hover:bg-[#E11D48] text-white font-black px-3 py-2 text-xs border-[2px] border-[#18181B] shadow-[3px_3px_0px_#18181B] transition-all active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-[1px_1px_0px_#18181B] cursor-pointer"
                >
                  <Award className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>+5 ชนะเลิศ</span>
                </button>
              </div>
            </div>
            )}

            {/* ปุ่มเปิดวงล้อกิจกรรม & ปุ่มปิด */}
            <div className="mt-4 pt-3 border-t-[2px] border-[#18181B]/15 flex items-center justify-between gap-2">
              {onOpenRadialStage ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    sound?.playPop?.();
                    onOpenRadialStage();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#FCEB95]/40 text-[#18181B] font-black px-3 py-1.5 text-xs border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5 stroke-[2.5] text-[#18181B]" />
                  <span>วงล้อเต็มรูปแบบ</span>
                </button>
              ) : !STARS_ENABLED ? (
                <span />
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting || (student?.points ?? 0) <= 0}
                  onClick={() => {
                    if ((student?.points ?? 0) > 0) {
                      handleGivePoints(-1, "หักคะแนนพฤติกรรม");
                    }
                  }}
                  className="rounded-xl bg-white hover:bg-rose-50 text-rose-600 font-black px-2.5 py-1.5 text-xs border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  -1 ดาว
                </button>
              )}

              <div className="flex items-center gap-2">
                {STARS_ENABLED && onOpenRadialStage && (
                  <button
                    type="button"
                    disabled={isSubmitting || (student?.points ?? 0) <= 0}
                    onClick={() => {
                      if ((student?.points ?? 0) > 0) {
                        handleGivePoints(-1, "หักคะแนนพฤติกรรม");
                      }
                    }}
                    className="rounded-xl bg-white hover:bg-rose-50 text-rose-600 font-black px-2.5 py-1.5 text-xs border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    title="หัก 1 ดาว"
                  >
                    -1
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    sound?.playPop?.();
                    onClose();
                  }}
                  className="rounded-xl bg-[#FFE600] hover:bg-[#FFD700] text-[#18181B] font-black px-4 py-1.5 text-xs border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
