// 📌 หน้าที่: ไอคอนวงล้อ ตัวละครนักเรียน และสีสถานะเช็คชื่อของหน้าห้องเรียน (ย้ายจาก page.tsx — ไม่เปลี่ยนพฤติกรรม)
"use client";
import React from "react";
import { motion } from "framer-motion";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { AttendanceStatus, LeaveSubType } from "./types";

/* ═══════════════════════════════════════════════════════════════════════════
   CUSTOM SVG ICONS FOR RADIAL WHEEL & STATUS PILLS (ตรงตามต้นฉบับ Classroom OS)
   ═══════════════════════════════════════════════════════════════════════════ */

export function RadialSvgIcon({
  type,
  className = "h-6 w-6",
}: {
  type: "attendance" | "milk" | "teeth" | "lunch" | "star" | "show" | "costume" | "saving" | "cleaning" | "check";
  className?: string;
}) {
  switch (type) {
    case "attendance":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="4" width="14" height="17" rx="2.5" stroke="currentColor" strokeWidth="2" />
          <path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" stroke="currentColor" strokeWidth="2" />
          <path d="M9 12.5l2.2 2.2 4.3-4.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "milk":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 3h7l1.2 4v12a2.5 2.5 0 0 1-2.5 2.5h-4.4a2.5 2.5 0 0 1-2.5-2.5V7l1.2-4Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M7.5 3h9M7.3 7.5h9.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M7.5 12.5c2 1 3 .8 4.5 0s2.5-1 4.5 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "teeth":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9.5" cy="9.5" r="4" stroke="currentColor" strokeWidth="2" />
          <path d="M12.5 12.5L19 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16.5 16.5l2-2M14.5 14.5l2-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "lunch":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 3v7a3 3 0 0 0 3 3v8M7 3v5M10 3v7M13 3v7a3 3 0 0 1-3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17 3c-1.5 2-2 4.5-2 7h2v11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z" />
        </svg>
      );
    case "show":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2" />
          <path d="M5 10a7 7 0 0 0 14 0M12 17v4M8.5 21h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "costume":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 4L4 7.5 6 11l2.5-1.5V20h7V9.5L18 11l2-3.5L15.5 4a3.5 3.5 0 0 1-7 0Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "saving":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
          <path d="M12 7.5v9M9.8 10c0-1 1-1.5 2.2-1.5s2.2.5 2.2 1.6c0 1.8-4.4 1.4-4.4 3.4 0 1 1 1.6 2.2 1.6s2.2-.5 2.2-1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "cleaning":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case "check":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 12.5l4.5 4.5 9.5-9.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   CHIBI / ANIME-STYLE STUDENT PORTRAIT (เหมือนภาพต้นฉบับ "4 ศุภกร")
   ═══════════════════════════════════════════════════════════════════════════ */
export interface CharacterStylePreset {
  id: string;
  label: string;
  gender: "boy" | "girl";
  index: number; // 1 to 8
  badgeColor: string;
}


export const CHARACTER_PRESETS: CharacterStylePreset[] = [
  {
    id: "avatar-1",
    label: "เด็กชายยิ้มกว้าง (ผมดำยุ่ง)",
    gender: "boy",
    index: 1,
    badgeColor: "#3B82F6",
  },
  {
    id: "avatar-2",
    label: "เด็กชายเรียบร้อย (ผมแสกข้าง)",
    gender: "boy",
    index: 2,
    badgeColor: "#6366F1",
  },
  {
    id: "avatar-3",
    label: "เด็กชายแว่นกลม (ร่าเริงแจ่มใส)",
    gender: "boy",
    index: 3,
    badgeColor: "#0EA5E9",
  },
  {
    id: "avatar-4",
    label: "เด็กชายชูสองนิ้ว (ชุดคอปกฟ้า)",
    gender: "boy",
    index: 4,
    badgeColor: "#2563EB",
  },
  {
    id: "avatar-5",
    label: "เด็กหญิงเปียคู่ (ผูกโบแดง)",
    gender: "girl",
    index: 5,
    badgeColor: "#F43F5E",
  },
  {
    id: "avatar-6",
    label: "เด็กหญิงผมสั้น (กิ๊บเหลืองน่ารัก)",
    gender: "girl",
    index: 6,
    badgeColor: "#EC4899",
  },
  {
    id: "avatar-7",
    label: "เด็กหญิงหางม้าสูง (หัวใจแก้ม)",
    gender: "girl",
    index: 7,
    badgeColor: "#FB7185",
  },
  {
    id: "avatar-8",
    label: "เด็กหญิงดังโงะคู่ (ท่าคิดสุดน่ารัก)",
    gender: "girl",
    index: 8,
    badgeColor: "#8B5CF6",
  },
];

export const ALL_BOY_PRESETS = [
  { id: "primary-boy-1", index: 1, label: "ยิ้มกว้างร่าเริง" },
  { id: "primary-boy-2", index: 2, label: "นั่งอ่านหนังสือ" },
  { id: "primary-boy-3", index: 3, label: "กระโดดดีใจ" },
  { id: "primary-boy-4", index: 4, label: "ถือกระเป๋าเอียงคอ" },
  { id: "primary-boy-5", index: 5, label: "กอดอกมั่นใจ" },
  { id: "primary-boy-6", index: 6, label: "ฟังเพลงสนุก" },
  { id: "primary-boy-7", index: 7, label: "เล่นเกมพกพา" },
  { id: "primary-boy-8", index: 8, label: "สะพายเป้พร้อมลุย" },
  { id: "primary-boy-9", index: 9, label: "ตั้งใจเรียนคิดเลข" },
  { id: "primary-boy-10", index: 10, label: "นักฟุตบอลแข้งทอง" },
  { id: "primary-boy-11", index: 11, label: "นั่งเท้าคางขี้สงสัย" },
  { id: "primary-boy-12", index: 12, label: "หมวกเหลืองแลบลิ้น" },
];

export const ALL_GIRL_PRESETS = [
  { id: "primary-girl-1", index: 1, label: "ชูสองนิ้วยิ้มหวาน" },
  { id: "primary-girl-2", index: 2, label: "กอดสมุดโน้ตชมพู" },
  { id: "primary-girl-3", index: 3, label: "ขยิบตายิ้มกว้าง" },
  { id: "primary-girl-4", index: 4, label: "แว่นตานักจดบันทึก" },
  { id: "primary-girl-5", index: 5, label: "ผมแกละกอดอกน่ารัก" },
  { id: "primary-girl-6", index: 6, label: "กระบอกน้ำกระต่าย" },
  { id: "primary-girl-7", index: 7, label: "นั่งสมาธิเท้าคาง" },
  { id: "primary-girl-8", index: 8, label: "สอบได้ 100 เต็ม" },
  { id: "primary-girl-9", index: 9, label: "กระเป๋าข้าวกล่องหมี" },
  { id: "primary-girl-10", index: 10, label: "หมวกเหลืองเป้เหลือง" },
  { id: "primary-girl-11", index: 11, label: "กล่องดินสอโต๊ะเรียน" },
  { id: "primary-girl-12", index: 12, label: "กอดหนังสือเล่มโปรด" },
];

export function getAvatarIndexForStudent(avatar: string, studentNumber: number): number {
  if (avatar) {
    const match = avatar.match(/(?:avatar|student)-?(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= 1 && num <= 8) return num;
    }
    // Backward compatibility for legacy IDs
    if (avatar === "boy_classic") return 1;
    if (avatar === "boy_sport") return 4;
    if (avatar === "boy_scout") return 2;
    if (avatar === "girl_classic") return 5;
    if (avatar === "girl_sweet") return 6;
    if (avatar === "girl_mint") return 7;
    if (avatar.includes("👧")) {
      const girlIndices = [5, 6, 7, 8];
      return girlIndices[(Math.max(1, studentNumber) - 1) % girlIndices.length];
    }
    if (avatar.includes("👦")) {
      const boyIndices = [1, 2, 3, 4];
      return boyIndices[(Math.max(1, studentNumber) - 1) % boyIndices.length];
    }
  }
  return ((Math.max(1, studentNumber) - 1) % 8) + 1;
}

export function PixarAvatar({
  avatar,
  studentNumber,
  name,
  photo,
  className = "h-24 w-24",
  isBouncing = false,
  showIdle = true,
}: {
  avatar: string;
  studentNumber: number;
  name?: string;
  photo?: string;
  className?: string;
  isBouncing?: boolean;
  showIdle?: boolean;
}) {
  const model = getStudent3DModel(
    { number: studentNumber, avatar, name },
    isBouncing ? "celebrate" : "default"
  );
  const studentIndex = studentNumber - 1;
  const staggerDelay = (studentIndex % 5) * 0.3;

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <motion.div
        animate={
          isBouncing
            ? {
                y: [0, 8, -26, -6, 0],
                rotate: [0, 0, -6, 4, 0],
              }
            : showIdle
            ? {
                y: [0, -6, 0],
                rotate: [-1.5, 1.5, -1.5],
              }
            : { y: 0, rotate: 0 }
        }
        transition={
          isBouncing
            ? { duration: 0.65, ease: "easeOut" }
            : {
                repeat: Infinity,
                duration: 3,
                ease: "easeInOut",
                delay: staggerDelay,
              }
        }
        whileHover={{ scale: 1.12, y: -8, rotate: 2 }}
        whileTap={{ scale: 0.95 }}
        className={`group/avatar relative flex items-center justify-center cursor-pointer ${className}`}
      >
        {photo ? (
          <div className="relative w-full h-full rounded-full overflow-hidden border-4 border-white shadow-[0_10px_20px_rgba(0,0,0,0.18)] bg-slate-100 ring-2 ring-amber-300/80">
            <img
              src={photo}
              alt={name || `นักเรียนคนที่ ${studentNumber}`}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          /* 3D Student Character Image */
          <img
            src={model.src}
            alt={`นักเรียนคนที่ ${studentNumber}`}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-contain pointer-events-none drop-shadow-[0_10px_16px_rgba(0,0,0,0.22)]"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.includes("primary-boy-1.png")) {
                target.src = "/students/primary-boy-1.png";
              }
            }}
          />
        )}

        {/* Sparkle effects on happy bounce */}
        {isBouncing && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <span className="animate-ping absolute -top-2 -left-2 text-xl text-yellow-300">✨</span>
            <span className="animate-ping absolute -top-3 right-0 text-xl text-amber-300" style={{ animationDelay: "150ms" }}>★</span>
            <span className="animate-ping absolute bottom-2 -right-2 text-lg text-yellow-200" style={{ animationDelay: "250ms" }}>✦</span>
          </div>
        )}
      </motion.div>

      {/* Dynamic Drop Shadow ใต้ตัวละคร */}
      {showIdle && (
        <motion.div
          animate={{
            scale: [1, 0.78, 1],
            opacity: [0.35, 0.15, 0.35],
          }}
          transition={{
            repeat: Infinity,
            duration: 3,
            ease: "easeInOut",
            delay: staggerDelay,
          }}
          className="w-16 h-2.5 rounded-full bg-slate-900/40 blur-xs -mt-1.5 pointer-events-none"
        />
      )}
    </div>
  );
}

// Backward compatibility alias
export const ChibiStudentPortrait = PixarAvatar;


// สไตล์สถานะการเข้าเรียน
export const getAttendanceStyle = (status?: AttendanceStatus, leaveSubType?: LeaveSubType) => {
  switch (status) {
    case "present":
      return {
        label: "มาเรียน",
        shortIcon: "✓",
        bg: "bg-emerald-50/60",
        cardBorder: "border-emerald-300/90",
        pillBg: "bg-emerald-700 text-white shadow-2xs font-bold",
        checkColor: "text-emerald-700 bg-emerald-100",
      };
    case "absent":
      return {
        label: "ขาดเรียน",
        shortIcon: "✕",
        bg: "bg-rose-50/60",
        cardBorder: "border-rose-300/90",
        pillBg: "bg-rose-600 text-white shadow-2xs font-bold",
        checkColor: "text-rose-700 bg-rose-100",
      };
    case "leave":
      return {
        label: leaveSubType || "ลากิจ/ป่วย",
        shortIcon: "○",
        bg: "bg-sky-50/60",
        cardBorder: "border-sky-300/90",
        pillBg: leaveSubType === "ลากิจ" ? "bg-amber-600 text-white shadow-2xs font-bold" : "bg-sky-700 text-white shadow-2xs font-bold",
        checkColor: "text-sky-700 bg-sky-100",
      };
    case "late":
      return {
        label: "มาสาย",
        shortIcon: "△",
        bg: "bg-amber-50/60",
        cardBorder: "border-amber-300/90",
        pillBg: "bg-amber-500 text-amber-950 shadow-2xs font-black",
        checkColor: "text-amber-800 bg-amber-100",
      };
    default:
      return {
        label: "ยังไม่เช็ค",
        shortIcon: "•",
        bg: "bg-white",
        cardBorder: "border-slate-200",
        pillBg: "bg-slate-100 text-slate-700 border border-slate-200",
        checkColor: "text-slate-500 bg-slate-100",
      };
  }
};

