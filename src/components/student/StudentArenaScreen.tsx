"use client";

import React, { useState, useEffect } from "react";
import { usePortalMode } from "./PortalMode";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gamepad2,
  FileCheck2,
  Sparkles,
  BookOpen,
  Volume2,
  CheckCircle2,
  MapPin,
  Clock,
  QrCode,
} from "lucide-react";
import { studentSound } from "./student-sound";
import { launchConfetti } from "@/lib/confetti";
import { StudentHeader } from "./StudentHeader";
import { StudentStatusCard } from "./StudentStatusCard";
import { StudentQuizView } from "./StudentQuizView";
import { StudentHomeworkView } from "./StudentHomeworkView";
import { StudentDigitalIdCard } from "./StudentDigitalIdCard";
import { StudentAvatarPickerModal } from "./StudentAvatarPickerModal";
import type {
  StudentSession,
  ClassroomMode,
  ClassroomLiveStatus,
} from "./student.types";
import {
  subscribeToClassroomState,
  broadcastStudentAttendance,
  type BroadcastClassroomState,
} from "@/lib/classroom-broadcast";

interface StudentArenaScreenProps {
  session: StudentSession;
  onUpdateSession: (updated: StudentSession) => void;
  onLeaveClassroom: () => void;
  initialTab?: "quiz" | "homework" | "idcard";
  targetAssignId?: string;
}

export const StudentArenaScreen: React.FC<StudentArenaScreenProps> = ({
  session,
  onUpdateSession,
  onLeaveClassroom,
  initialTab = "quiz",
  targetAssignId,
}) => {
  const verifiedPortal = usePortalMode();
  const [activeTab, setActiveTab] = useState<"quiz" | "homework" | "idcard">(
    initialTab
  );
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [attendanceCheckedInTime, setAttendanceCheckedInTime] = useState<string | null>(null);

  // Load today's check-in status on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const todayKey = new Date().toISOString().slice(0, 10);
      try {
        const stored = localStorage.getItem(`student_attendance_${todayKey}_${session.studentId}`);
        if (stored) {
          setAttendanceCheckedInTime(stored);
        }
      } catch {}
    }
  }, [session.studentId]);

  const handleSelfCheckIn = () => {
    studentSound.playMilestoneUnlock();
    launchConfetti();
    const timeStr = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    setAttendanceCheckedInTime(timeStr);

    const todayKey = new Date().toISOString().slice(0, 10);
    try {
      localStorage.setItem(`student_attendance_${todayKey}_${session.studentId}`, timeStr);
    } catch {}

    // Broadcast live attendance to teacher classroom dashboard
    broadcastStudentAttendance({
      studentId: session.studentId,
      studentName: session.studentName,
      studentNumber: session.studentNumber,
      status: "present",
      checkInTime: timeStr,
      timestamp: Date.now(),
    });

    // Reward punctuality with +1 star
    handleAddStar(1);
  };

  // Classroom Live Status
  const [liveStatus, setLiveStatus] = useState<ClassroomLiveStatus>({
    mode: "quiz",
    title: "มีคำถามสดใหม่!",
    subtitle: "คุณครูส่งโจทย์ตอบคำถามแบบด่วนเข้ามาแล้ว!",
  });

  // Subscribe to real-time classroom state changes from teacher (scoped to roomPin)
  useEffect(() => {
    const unsubscribe = subscribeToClassroomState((state: BroadcastClassroomState) => {
      setLiveStatus({
        mode: state.mode === "idle" ? "teaching" : state.mode,
        title: state.title,
        subtitle: state.subtitle,
      });

      // If teacher triggered a live battle or quiz, switch tab to quiz view
      if (state.mode === "quiz" || state.mode === "battle") {
        setActiveTab("quiz");
        studentSound.playAlarm();
      } else if (state.mode === "homework") {
        setActiveTab("homework");
      }
    }, session?.roomPin);

    return () => unsubscribe();
  }, [session?.roomPin]);

  const handleAddStar = (amount = 1) => {
    onUpdateSession({
      ...session,
      stars: session.stars + amount,
      stampsCollected: Math.min(20, session.stampsCollected + amount),
    });

  };

  const handleIncrementStreak = () => {
    onUpdateSession({
      ...session,
      streakCount: session.streakCount + 1,
    });
  };

  const handleResetStreak = () => {
    onUpdateSession({
      ...session,
      streakCount: 0,
    });
  };

  const handleSelectAvatar = (newAvatar: string) => {
    onUpdateSession({
      ...session,
      studentAvatar: newAvatar,
    });
  };

  const handleChangeLiveMode = (mode: ClassroomMode) => {
    let title = "ครูกำลังสอนเนื้อหา...";
    let subtitle = "เปิดหน้าสไลด์: วิทยาการคำนวณ เรื่องอัลกอริทึมพาหุ่นยนต์";
    if (mode === "quiz") {
      title = "มีคำถามสดใหม่!";
      subtitle = "คุณครูส่งโจทย์ตอบคำถามแบบด่วนเข้ามาแล้ว!";
    } else if (mode === "wheel") {
      title = "วงล้อนำโชคกำลังหมุน!";
      subtitle = "ลุ้นว่าใครจะได้รับการสุ่มขึ้นมาตอบคำถาม...";
    } else if (mode === "homework") {
      title = "ช่วงส่งการบ้านประจำคาบ";
      subtitle = "อัปโหลดภาพใบงานหรือถ่ายรูปผลงานส่งให้คุณครูตรวจ";
    }

    setLiveStatus({
      mode,
      title,
      subtitle,
    });
  };

  // 🎮 FULL-SCREEN IMMERSIVE LIVE QUIZ ARENA CONTROLLER
  if (activeTab === "quiz") {
    return (
      <StudentQuizView
        onScoreAwarded={(pts) => handleAddStar(pts >= 10 ? 2 : 1)}
        onIncrementStreak={handleIncrementStreak}
        onResetStreak={handleResetStreak}
        currentStreak={session.streakCount}
        session={session}
        onLeaveClassroom={onLeaveClassroom}
        onExitQuizMode={() => setActiveTab("homework")}
      />
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#FAF6EE] flex flex-col justify-between relative overflow-x-hidden pb-20 selection:bg-amber-200 selection:text-amber-900">
      {/* Warm Ambient Clay Gradient Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-amber-200/35 blur-3xl" />
        <div className="absolute top-1/2 -right-20 w-80 h-80 rounded-full bg-rose-200/25 blur-3xl" />
        <div className="absolute bottom-10 -left-10 w-80 h-80 rounded-full bg-sky-200/30 blur-3xl" />
      </div>

      {/* Top Header */}
      <StudentHeader
        session={session}
        onLeaveClassroom={onLeaveClassroom}
        onOpenAvatarPicker={() => setIsAvatarPickerOpen(true)}
      />

      {/* Main Content Arena */}
      <main className="relative z-10 w-full max-w-lg mx-auto px-3.5 py-3 space-y-3 flex-1">
        {/* Real-time Status Card */}
        <StudentStatusCard
          status={liveStatus}
          onChangeMode={handleChangeLiveMode}
          onJumpToQuiz={() => {
            setActiveTab("quiz");
            handleChangeLiveMode("quiz");
          }}
          onJumpToHomework={() => {
            setActiveTab("homework");
            handleChangeLiveMode("homework");
          }}
        />

        {/* Quick Attendance Self Check-in Banner */}
        <motion.div
          layout
          className="rounded-2xl transition-all shadow-xs overflow-hidden relative"
        >
          {attendanceCheckedInTime ? (
            <div className="flex items-center justify-between gap-2 text-xs font-bold bg-white/90 rounded-2xl p-2.5 border-2 border-emerald-300/80 text-emerald-950 shadow-xs">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="text-xs font-black text-emerald-900 leading-tight">
                    เช็คชื่อเข้าชั้นเรียนแล้ว (มาเรียน)
                  </p>
                  <p className="text-[10px] text-emerald-700 flex items-center gap-1 font-medium">
                    <Clock className="w-3 h-3" />
                    <span>บันทึกเมื่อ {attendanceCheckedInTime} น.</span>
                  </p>
                </div>
              </div>
              <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-600 text-white font-black shadow-2xs">
                ✓ เรียบร้อย
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100 border-2 border-emerald-300/90 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-black shadow-xs shrink-0 text-base">
                  📍
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-emerald-950 truncate">
                    เช็คชื่อเข้าชั้นเรียนวันนี้
                  </p>
                  <p className="text-[10px] text-emerald-700 font-bold truncate">
                    ส่งสัญญาณ &apos;มาเรียน&apos; ตรงสู่จอครูแบบเรียลไทม์ ✓
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSelfCheckIn}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 active:scale-95 text-white font-black text-xs shadow-md border-b-2 border-emerald-800 transition cursor-pointer flex items-center gap-1 shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>เช็คชื่อทันที</span>
              </button>
            </div>
          )}
        </motion.div>

        {/* Tab View Container */}
        <div className="pt-1">
          <AnimatePresence mode="wait">
            {activeTab === "homework" && (
              <motion.div
                key="homework"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {verifiedPortal ? <a className="block rounded-xl bg-indigo-800 p-4 text-center font-bold text-white" href="/student/homework">เปิดการบ้านของฉัน</a> : <StudentHomeworkView
                  key={JSON.stringify([session.roomId, session.studentId, targetAssignId])}
                  studentId={session.studentId}
                  roomId={session.roomId}
                  initialAssignId={targetAssignId}
                  onHomeworkSubmitted={(stars) => handleAddStar(stars)}
                />}
              </motion.div>
            )}

            {activeTab === "idcard" && (
              <motion.div
                key="idcard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <StudentDigitalIdCard session={session} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Sticky Bottom Navigation Bar (3 Clean Sections) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t-2 border-amber-200/90 py-2 px-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="max-w-md mx-auto grid grid-cols-3 gap-2">
          {/* Tab 1: Quiz & Live */}
          <button
            type="button"
            onClick={() => {
              studentSound.playTap();
              setActiveTab("quiz");
            }}
            className="py-2 px-1 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer text-amber-900/70 hover:bg-amber-50"
          >
            <Gamepad2 className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-black leading-none">
              ห้องสด
            </span>
          </button>

          {/* Tab 2: Homework & Assignments */}
          <button
            type="button"
            onClick={() => {
              studentSound.playTap();
              setActiveTab("homework");
            }}
            className={`py-2 px-1 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer ${
              activeTab === "homework"
                ? "bg-amber-400 text-amber-950 font-black shadow-md shadow-amber-400/30 border-b-2 border-amber-600 scale-102"
                : "text-amber-900/70 hover:bg-amber-50"
            }`}
          >
            <FileCheck2 className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-black leading-none">
              ส่งการบ้าน
            </span>
          </button>

          {/* Tab 3: Digital ID Pass */}
          <button
            type="button"
            onClick={() => {
              studentSound.playTap();
              setActiveTab("idcard");
            }}
            className={`py-2 px-1 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer ${
              activeTab === "idcard"
                ? "bg-amber-400 text-amber-950 font-black shadow-md shadow-amber-400/30 border-b-2 border-amber-600 scale-102"
                : "text-amber-900/70 hover:bg-amber-50"
            }`}
          >
            <QrCode className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] font-black leading-none">
              บัตร QR
            </span>
          </button>
        </div>
      </nav>

      {/* Avatar Picker Bottom Sheet Modal */}
      <StudentAvatarPickerModal
        isOpen={isAvatarPickerOpen}
        onClose={() => setIsAvatarPickerOpen(false)}
        selectedAvatar={session.studentAvatar}
        onSelectAvatar={handleSelectAvatar}
      />
    </div>
  );
};
