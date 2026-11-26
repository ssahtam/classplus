"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { X, Trophy, Sparkles, Award, Star, ArrowRight, RotateCcw } from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { Student } from "../types";

interface StarStudentAwardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  classroomName: string;
}

export function StarStudentAwardsModal({
  isOpen,
  onClose,
  students,
  classroomName,
}: StarStudentAwardsModalProps) {
  const [viewState, setViewState] = useState<"reveal" | "leaderboard">("reveal");

  // Sort students by points descending
  const rankedStudents = useMemo(() => {
    return [...students].sort((a, b) => b.points - a.points);
  }, [students]);

  const topStudent = rankedStudents[0];
  const secondStudent = rankedStudents[1];
  const thirdStudent = rankedStudents[2];

  const top3D = useMemo(() => (topStudent ? getStudent3DModel(topStudent, "score100") : null), [topStudent]);
  const second3D = useMemo(() => (secondStudent ? getStudent3DModel(secondStudent, "celebrate") : null), [secondStudent]);
  const third3D = useMemo(() => (thirdStudent ? getStudent3DModel(thirdStudent, "default") : null), [thirdStudent]);

  useEffect(() => {
    if (isOpen) {
      setViewState("reveal");
      sound.playWin();
      launchConfetti();
    }
  }, [isOpen]);

  if (!isOpen || !topStudent || !top3D) return null;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-6">
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-700/60 bg-[#0F172A] text-white shadow-2xl">
        {/* Top Floating Close Button */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          {viewState === "leaderboard" && (
            <button
              type="button"
              onClick={() => {
                setViewState("reveal");
                sound.playWin();
                launchConfetti();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1 text-xs font-bold text-slate-300 hover:bg-white/20 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>เปิดตัวอีกครั้ง</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ══════════════════════════════════════════════════
             MODE 1: DRAMATIC REVEAL (ตรงตาม Reel 5 Frame 15)
        ══════════════════════════════════════════════════ */}
        {viewState === "reveal" && (
          <div className="flex flex-col items-center justify-center px-6 py-8 text-center sm:py-12 overflow-y-auto">
            {/* Stage Light Cones & Floating Sparkles */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-500/15 via-transparent to-transparent" />

            {/* Glowing Golden 3D Student Stage */}
            <div className="relative my-2 flex flex-col items-center">
              {/* Golden Ambient Pedestal Glow */}
              <div className="pointer-events-none absolute -bottom-3 h-8 w-48 rounded-full bg-amber-400/35 blur-xl" />
              
              <motion.div
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                className="relative z-10 flex h-48 w-48 sm:h-56 sm:w-56 items-center justify-center cursor-pointer"
                title="นักเรียนอันดับ 1 ประจำสัปดาห์"
              >
                <img
                  src={top3D.src}
                  alt={topStudent.name}
                  className="h-full w-full object-contain drop-shadow-[0_20px_30px_rgba(251,191,36,0.45)] select-none pointer-events-none"
                />

                {/* Floating Crown Badge */}
                <span className="absolute -top-1 right-3 grid h-10 w-10 place-items-center rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-lg shadow-lg ring-4 ring-white/90 animate-bounce">
                  👑
                </span>
              </motion.div>

              {/* Pedestal Base */}
              <div className="h-3.5 w-40 rounded-full bg-amber-950/50 blur-xs" />
            </div>

            {/* Text Header */}
            <p className="mt-4 text-xs font-black tracking-widest text-amber-400 uppercase">
              CONGRATULATIONS
            </p>
            <h2 className="mt-1 text-sm font-extrabold text-slate-300">
              อันดับ 1 ของห้อง • {classroomName || "ห้องเรียนยุคใหม่"}
            </h2>

            {/* Top Student Name & Score */}
            <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">
              {topStudent.name}
            </h1>
            <p className="text-xs text-slate-400">เลขที่ {topStudent.number}</p>

            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-4 py-1.5 text-base font-black text-amber-300 ring-1 ring-amber-400/30">
              <span>★ {topStudent.points} แต้ม</span>
              <span className="text-xs font-normal text-amber-200/80">• ยอดเยี่ยมอันดับ 1</span>
            </div>

            {/* Achievement Badges (ตรงตาม Reel 5 Frame 15) */}
            <div className="mt-5 flex w-full max-w-md flex-col gap-2">
              <div className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2 text-left text-xs font-black text-amber-950 shadow-md">
                <span className="text-base">👑</span>
                <span>ที่ 1 ของห้อง (คะแนนรวมสูงสุด)</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-left text-xs font-black text-white shadow-md">
                <span className="text-base">📅</span>
                <span>ขยันมาเรียน (มาเรียนสม่ำเสมอ 95% ขึ้นไป)</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-600 px-4 py-2 text-left text-xs font-black text-white shadow-md">
                <span className="text-base">📝</span>
                <span>นักส่งงานตัวยง (ส่งงานสม่ำเสมอครบถ้วน)</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setViewState("leaderboard")}
              className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3 text-xs font-black text-slate-900 shadow-lg transition hover:bg-slate-100 active:scale-95"
            >
              <span>ดูอันดับทั้งหมด</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ══════════════════════════════════════════════════
             MODE 2: FULL LEADERBOARD PODIUM (ตรงตาม Reel 5 Frame 16)
        ══════════════════════════════════════════════════ */}
        {viewState === "leaderboard" && (
          <div className="flex flex-col px-5 py-6 overflow-y-auto max-h-[85vh]">
            <div className="text-center">
              <span className="text-[11px] font-black tracking-widest text-amber-400 uppercase">
                STAR STUDENT AWARDS
              </span>
              <h2 className="text-lg font-black text-white">
                ทำเนียบคนเก่งประจำห้อง
              </h2>
            </div>

            {/* Top 1 Podium Hero Card (ตรงตาม Reel 5 Frame 16) */}
            <div className="mt-5 rounded-3xl bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 p-5 text-amber-950 shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black opacity-80">★ {topStudent.points} แต้ม</span>
                  <p className="text-[10px] opacity-70">คะแนนสูงสุด</p>
                </div>

                <div className="flex flex-col items-center">
                  <div className="relative">
                    <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/40 p-1 shadow-md">
                      <img src={top3D.src} alt="" className="h-full w-full object-contain drop-shadow-sm" />
                    </div>
                    <span className="absolute -top-2 -right-1 text-sm">👑</span>
                  </div>
                  <h3 className="mt-2 text-sm font-black text-amber-950">
                    {topStudent.name}
                  </h3>
                  <span className="rounded-full bg-amber-950/15 px-2.5 py-0.5 text-[10px] font-black">
                    No.1 ยอดเยี่ยม
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-xl font-black">1</span>
                  <p className="text-[10px] opacity-70">เลขที่ {topStudent.number}</p>
                </div>
              </div>
            </div>

            {/* Section: อันดับทั้งหมด */}
            <div className="mt-6 flex-1 overflow-y-auto pr-1">
              <span className="text-xs font-black text-slate-400">อันดับทั้งหมด</span>
              <div className="mt-2 space-y-2">
                {/* No. 2: Silver Card */}
                {secondStudent && second3D && (
                  <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-slate-700 via-slate-600 to-zinc-600 px-4 py-3 text-white shadow-md">
                    <div className="flex items-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-xs font-black">
                        🥈 2
                      </span>
                      <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 p-1">
                        <img src={second3D.src} alt="" className="h-full w-full object-contain drop-shadow-xs" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black">{secondStudent.name}</h4>
                        <p className="text-xs text-slate-300">เลขที่ {secondStudent.number}</p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-amber-300">
                      ★ {secondStudent.points} แต้ม
                    </span>
                  </div>
                )}

                {/* No. 3: Coral Card */}
                {thirdStudent && third3D && (
                  <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 px-4 py-3 text-white shadow-md">
                    <div className="flex items-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-xs font-black">
                        🥉 3
                      </span>
                      <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 p-1">
                        <img src={third3D.src} alt="" className="h-full w-full object-contain drop-shadow-xs" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black">{thirdStudent.name}</h4>
                        <p className="text-[10px] text-rose-200">เลขที่ {thirdStudent.number}</p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-amber-300">
                      ★ {thirdStudent.points} แต้ม
                    </span>
                  </div>
                )}

                {/* No. 4+: Dark Sleek List Cards */}
                {rankedStudents.slice(3).map((st, idx) => {
                  const st3D = getStudent3DModel(st);
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-2xl border border-white/5 bg-slate-800/60 px-4 py-2.5 text-slate-300 transition hover:bg-slate-800"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-center text-xs font-black text-slate-500">
                          {idx + 4}
                        </span>
                        <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 p-0.5">
                          <img src={st3D.src} alt="" className="h-full w-full object-contain" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-white">{st.name}</h4>
                          <p className="text-[10px] text-slate-400">เลขที่ {st.number}</p>
                        </div>
                      </div>
                      <span className="text-xs font-black text-amber-300">
                        ★ {st.points} แต้ม
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
