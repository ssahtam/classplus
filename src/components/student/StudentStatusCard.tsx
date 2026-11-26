"use client";

import React from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio,
  BookOpen,
  HelpCircle,
  FileCheck2,
  Sparkles,
  Zap,
  Volume2,
  Swords,
} from "lucide-react";
import { studentSound } from "./student-sound";
import type { ClassroomMode, ClassroomLiveStatus } from "./student.types";
import { Dices } from "lucide-react";

interface StudentStatusCardProps {
  status: ClassroomLiveStatus;
  onChangeMode: (mode: ClassroomMode) => void;
  onJumpToQuiz: () => void;
  onJumpToHomework: () => void;
}

export const StudentStatusCard: React.FC<StudentStatusCardProps> = ({
  status,
  onChangeMode,
  onJumpToQuiz,
  onJumpToHomework,
}) => {
  const getModeTheme = () => {
    switch (status.mode) {
      case "quiz":
        return {
          bg: "bg-gradient-to-r from-amber-500 via-rose-500 to-pink-500",
          badgeBg: "bg-white text-rose-600",
          icon: <Zap className="w-5 h-5 text-yellow-300 animate-bounce" />,
          title: "มีคำถามสดใหม่!",
          subtitle: "คุณครูส่งโจทย์ตอบคำถามแบบด่วนเข้ามาแล้ว!",
          actionText: "แตะเพื่อตอบคำถามสด 🚀",
          actionColor: "bg-white text-rose-700 hover:bg-rose-50 border-rose-200",
          actionFn: onJumpToQuiz,
        };
      case "wheel":
        return {
          bg: "bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-500",
          badgeBg: "bg-yellow-300 text-purple-950",
          icon: (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
            >
<Dices className="h-6 w-6" strokeWidth={1.8} aria-label="วงล้อสุ่ม" />
            </motion.div>
          ),
          title: status.title || "วงล้อนำโชคกำลังหมุน!",
          subtitle:
            status.subtitle ||
            (status.wheelWinnerName
              ? `ยินดีกับ: ${status.wheelWinnerName} 🎉`
              : "ลุ้นว่าใครจะได้รับการสุ่มขึ้นมาทำกิจกรรมหน้าชั้น..."),
          actionText: "เชียร์เพื่อนๆ 📣",
          actionColor: "bg-white text-indigo-800 hover:bg-indigo-50 border-indigo-200",
          actionFn: () => studentSound.playMilestoneUnlock(),
        };
      case "battle":
        return {
          bg: "bg-gradient-to-r from-red-600 via-rose-600 to-amber-600",
          badgeBg: "bg-yellow-300 text-slate-950",
          icon: <Swords className="w-5 h-5 text-yellow-300 animate-pulse" />,
          title: status.title || "⚔️ สังเวียนประลองความรู้กำลังเดือด!",
          subtitle: status.subtitle || "ร่วมส่งแรงใจและกดคำตอบเพื่อปล่อยพลังโจมตี!",
          actionText: "เข้าสู่ศึกประลอง ⚔️",
          actionColor: "bg-yellow-300 text-slate-950 hover:bg-yellow-200 border-amber-300",
          actionFn: onJumpToQuiz,
        };
      case "homework":
        return {
          bg: "bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600",
          badgeBg: "bg-white text-emerald-800",
          icon: <FileCheck2 className="w-5 h-5 text-emerald-300" />,
          title: "ช่วงส่งการบ้านประจำคาบ",
          subtitle: "อัปโหลดภาพใบงานหรือถ่ายรูปผลงานส่งให้คุณครูตรวจ",
          actionText: "เปิดแท็บส่งการบ้าน 📝",
          actionColor: "bg-white text-teal-800 hover:bg-teal-50 border-teal-200",
          actionFn: onJumpToHomework,
        };
      case "teaching":
      default:
        return {
          bg: "bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500",
          badgeBg: "bg-amber-100 text-amber-950",
          icon: <BookOpen className="w-5 h-5 text-amber-200" />,
          title: status.title || "ครูกำลังสอนเนื้อหา...",
          subtitle: status.subtitle || "เปิดหน้าสไลด์: วิทยาการคำนวณ เรื่องอัลกอริทึมพาหุ่นยนต์",
          actionText: "ตั้งใจฟัง & จดโน้ต 💡",
          actionColor: "bg-white/90 text-amber-950 hover:bg-white border-amber-200",
          actionFn: () => studentSound.playTap(),
        };
    }
  };

  const theme = getModeTheme();

  return (
    <div className="w-full">
      {/* Live Classroom Status Card */}
      <motion.div
        layout
        className={`relative overflow-hidden rounded-3xl p-4 sm:p-5 text-white shadow-[0_10px_25px_-5px_rgba(0,0,0,0.15)] border-2 border-white/30 ${theme.bg}`}
      >
        {/* Floating background clay circles */}
        <div className="absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-white/10 blur-xl pointer-events-none" />
        <div className="absolute top-2 right-12 w-16 h-16 rounded-full bg-yellow-300/20 blur-md pointer-events-none" />

        <div className="relative z-10">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/20 backdrop-blur-xs text-[11px] font-black tracking-wide uppercase">
              <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />
              <span>LIVE BROADCAST</span>
            </div>

            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-xs ${theme.badgeBg}`}>
              {status.mode === "teaching" && "📖 บรรยาย"}
              {status.mode === "wheel" && "🎡 วงล้อ"}
              {status.mode === "quiz" && "⚡ คำถามสด"}
              {status.mode === "battle" && "⚔️ สังเวียน"}
              {status.mode === "homework" && "📝 การบ้าน"}
            </span>
          </div>

          {/* Main Title & Subtitle */}
          <div className="flex items-start gap-3 my-2">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center shrink-0 shadow-inner">
              {theme.icon}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-black text-white leading-tight drop-shadow-xs">
                {theme.title}
              </h2>
              <p className="text-xs text-white/90 font-medium mt-0.5 leading-snug line-clamp-2">
                {theme.subtitle}
              </p>
            </div>
          </div>

          {/* Quick Action Button */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                studentSound.playTap();
                theme.actionFn();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black shadow-md border-b-2 transition-all active:translate-y-0.5 cursor-pointer flex items-center gap-1.5 ${theme.actionColor}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{theme.actionText}</span>
            </button>

            <span className="text-[10px] text-white/80 font-semibold hidden sm:inline">
              ห้องเรียนกำลังออนไลน์ 🟢
            </span>
          </div>
        </div>
      </motion.div>

    </div>
  );
};
