"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Volume2, VolumeX, LogOut, Star, Award, Sparkles } from "lucide-react";
import { studentSound } from "./student-sound";
import type { StudentSession } from "./student.types";

interface StudentHeaderProps {
  session: StudentSession;
  onLeaveClassroom: () => void;
  onOpenAvatarPicker?: () => void;
}

export const StudentHeader: React.FC<StudentHeaderProps> = ({
  session,
  onLeaveClassroom,
  onOpenAvatarPicker,
}) => {
  const [soundMuted, setSoundMuted] = useState(studentSound.isMuted());
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const toggleSound = () => {
    const newState = studentSound.toggleMuted();
    setSoundMuted(newState);
  };

  return (
    <>
      <header className="sticky top-0 z-30 w-full max-w-lg mx-auto bg-white/90 backdrop-blur-md border-b-2 border-amber-200/80 px-3 py-2.5 shadow-sm transition-all">
        <div className="flex items-center justify-between gap-2">
          {/* Student Profile Pill */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                studentSound.playTap();
                onOpenAvatarPicker?.();
              }}
              className="relative w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-100 to-amber-200 border-2 border-amber-300 shadow-sm flex items-center justify-center p-0.5 hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0"
              title="แตะเพื่อเปลี่ยนมาสคอต"
            >
              <Image
                src={session.studentAvatar}
                alt={session.studentName}
                width={36}
                height={36}
                className="object-contain drop-shadow-xs"
                unoptimized
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center shadow-xs border border-white">
                #{session.studentNumber}
              </span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-black text-amber-950 truncate max-w-[120px] sm:max-w-[160px]">
                  {session.studentName}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 font-bold border border-amber-300 shrink-0">
                  {session.roomName}
                </span>
              </div>
              <p className="text-[10px] text-amber-800/80 truncate">
                PIN: <span className="font-mono font-black text-amber-900">{session.roomPin}</span> • {session.subjectName}
              </p>
            </div>
          </div>

          {/* Quick Stats & Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Online Status Capsule */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[11px]">ออนไลน์</span>
            </div>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              className="touch-hit w-11 h-11 rounded-xl bg-amber-50 hover:bg-amber-100 active:scale-95 border border-amber-200 text-amber-900 flex items-center justify-center transition-all cursor-pointer"
              aria-label={soundMuted ? "เปิดเสียง" : "ปิดเสียง"}
              title={soundMuted ? "เปิดเสียง" : "ปิดเสียง"}
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-700" />
              )}
            </button>

            {/* Leave Room Button */}
            <button
              type="button"
              onClick={() => {
                studentSound.playTap();
                setShowExitConfirm(true);
              }}
              className="w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 active:scale-95 border border-rose-200 text-rose-700 flex items-center justify-center transition-all cursor-pointer"
              aria-label="ออกจากห้องเรียน"
              title="ออกจากห้องเรียน"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Leave Classroom Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 border-2 border-amber-300 shadow-2xl text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-900 mb-1">
              ต้องการออกจากห้องเรียน?
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              คุณสามารถกลับเข้าห้องเรียนเดิมด้วยรหัส PIN {session.roomPin} ได้ตลอดเวลา
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  studentSound.playTap();
                  setShowExitConfirm(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                อยู่ต่อในห้อง
              </button>
              <button
                type="button"
                onClick={() => {
                  studentSound.playTap();
                  setShowExitConfirm(false);
                  onLeaveClassroom();
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black text-xs shadow-md border-b-2 border-rose-700 cursor-pointer"
              >
                ยืนยันออก
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
