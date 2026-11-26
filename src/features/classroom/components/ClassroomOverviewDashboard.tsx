"use client";

import React from "react";
import {
  Users,
  CheckCircle2,
  BookOpen,
  Award,
  Target,
  FileText,
  Heart,
  PiggyBank,
  Compass,
  Tent,
  Smile,
  ArrowRight,
  Star,
  Sparkles,
  Trophy,
} from "lucide-react";
import { motion } from "framer-motion";
import { sound } from "@/lib/sound";
import { getStudent3DModel } from "@/lib/student-3d-models";
import type { ClassroomCategoryKey } from "./ClassroomSidebarNav";
import type { Student, StudentAssessmentRecord } from "@/features/classroom/types";
import { STARS_ENABLED } from "@/lib/features";

interface ClassroomOverviewDashboardProps {
  students: Student[];
  assessments: Record<string, StudentAssessmentRecord>;
  dailyRoutines: Record<string, Record<string, boolean>>;
  attendanceDate: string;
  onSelectCategory: (category: ClassroomCategoryKey) => void;
}

export function ClassroomOverviewDashboard({
  students,
  assessments,
  dailyRoutines,
  attendanceDate,
  onSelectCategory,
}: ClassroomOverviewDashboardProps) {
  const total = students.length || 1;

  // 1. Attendance stats
  const presentCount = students.filter((s) => s.attendanceStatus === "present").length;
  const absentCount = students.filter((s) => s.attendanceStatus === "absent").length;
  const leaveCount = students.filter((s) => s.attendanceStatus === "leave").length;
  const lateCount = students.filter((s) => s.attendanceStatus === "late").length;
  const attended = presentCount + lateCount;
  const attendanceRate = Math.round((attended / total) * 100);

  // 2. Reading stats
  const readingStats = { 3: 0, 2: 0, 1: 0, 0: 0 };
  // 3. Character stats
  const characterStats = { 3: 0, 2: 0, 1: 0, 0: 0 };
  // 4. Competency stats
  const competencyStats = { 3: 0, 2: 0, 1: 0, 0: 0 };
  // 5. Development activities stats (เวลาเรียน 80% + ผลการประเมิน)
  const devStats = {
    guidance: 0,
    guidanceAtt: 0,
    scout: 0,
    scoutAtt: 0,
    club: 0,
    clubAtt: 0,
    publicService: 0,
    publicServiceAtt: 0,
  };
  // 6. Routines
  let lunchCount = 0;
  let teethCount = 0;
  let milkCount = 0;
  let totalSavings = 0;
  let homeworkSubmitted = 0;
  let healthGood = 0;
  let assemblyPresent = 0;

  students.forEach((s) => {
    const rec = assessments[s.id] || {};
    if (rec.reading && rec.reading in readingStats) {
      readingStats[rec.reading as "3" | "2" | "1" | "0"]++;
    }
    if (rec.character && rec.character in characterStats) {
      characterStats[rec.character as "3" | "2" | "1" | "0"]++;
    }
    if (rec.competency && rec.competency in competencyStats) {
      competencyStats[rec.competency as "3" | "2" | "1" | "0"]++;
    }

    // Helper to extract attendance & pass status gracefully
    const getActData = (val: any) => {
      if (!val) return { att: false, pass: false };
      if (typeof val === "string") return { att: true, pass: val === "pass" };
      return {
        att: val.attendance === "present" || val.attendance === "late",
        pass: val.status === "pass",
      };
    };

    const gData = getActData(rec.guidance);
    if (gData.att) devStats.guidanceAtt++;
    if (gData.pass) devStats.guidance++;

    const sData = getActData(rec.scout);
    if (sData.att) devStats.scoutAtt++;
    if (sData.pass) devStats.scout++;

    const cData = getActData(rec.club);
    if (cData.att) devStats.clubAtt++;
    if (cData.pass) devStats.club++;

    const pAtt = rec.public_service?.attendance === "present" || rec.public_service?.attendance === "late";
    if (pAtt || (rec.public_service?.hours ?? 0) > 0) devStats.publicServiceAtt++;
    if (rec.public_service?.status === "pass") devStats.publicService++;

    const hw = typeof rec.homework === "string" ? rec.homework : rec.homework?.status;
    if (hw === "submitted") homeworkSubmitted++;
    if (rec.health === "good") healthGood++;
    if (rec.saving) totalSavings += rec.saving;

    if (dailyRoutines[s.id]?.lunch) lunchCount++;
    if (dailyRoutines[s.id]?.teeth) teethCount++;
    if (dailyRoutines[s.id]?.milk) milkCount++;
    if (rec.assembly === "present" || rec.assembly === "late") assemblyPresent++;
  });

  const totalStars = students.reduce((sum, s) => sum + (s.points || 0), 0);
  const readingPassRate = Math.round(((readingStats[3] + readingStats[2] + readingStats[1]) / total) * 100);
  const characterPassRate = Math.round(((characterStats[3] + characterStats[2] + characterStats[1]) / total) * 100);
  const competencyPassRate = Math.round(((competencyStats[3] + competencyStats[2] + competencyStats[1]) / total) * 100);

  // Top 3 Stars
  const topStudents = [...students].sort((a, b) => b.points - a.points).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* ─── Hero KPI Cards (4 Cards) ─── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: เช็คชื่อ */}
        <motion.div
          whileHover={{ y: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-emerald-100/30 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-800">📋 การมาเรียนวันนี้</span>
            <span className="grid h-8 w-8 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 text-sm shadow-2xs">
              ✓
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-950">{attendanceRate}%</span>
            <span className="text-xs font-bold text-slate-500">
              ({attended}/{total} คน)
            </span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
            <span className="rounded-md bg-emerald-100/90 px-1.5 py-0.5 text-emerald-800">
              ตรงเวลา {presentCount}
            </span>
            <span className="rounded-md bg-rose-100/90 px-1.5 py-0.5 text-rose-800">
              ขาด {absentCount}
            </span>
            <span className="rounded-md bg-sky-100/90 px-1.5 py-0.5 text-sky-800">
              ลา {leaveCount}
            </span>
            <span className="rounded-md bg-amber-100/90 px-1.5 py-0.5 text-amber-800">
              สาย {lateCount}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onSelectCategory("attendance");
            }}
            className="mt-4 inline-flex items-center gap-1 text-xs font-black text-emerald-700 hover:text-emerald-900 transition"
          >
            <span>บันทึกการเช็คชื่อ</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </motion.div>

        {/* Card 2: อ่านคิดเขียน */}
        <motion.div
          whileHover={{ y: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white to-sky-100/30 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-sky-800">📖 อ่าน คิดวิเคราะห์ เขียน</span>
            <span className="grid h-8 w-8 place-items-center rounded-2xl bg-sky-100 text-sky-700 text-sm shadow-2xs">
              <BookOpen className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-sky-950">{readingPassRate}%</span>
            <span className="text-xs font-bold text-slate-500">ผ่านเกณฑ์</span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
              ดีเยี่ยม {readingStats[3]}
            </span>
            <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-sky-800">
              ดี {readingStats[2]}
            </span>
            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-amber-800">
              ผ่าน {readingStats[1]}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onSelectCategory("reading");
            }}
            className="mt-4 inline-flex items-center gap-1 text-xs font-black text-sky-700 hover:text-sky-900 transition"
          >
            <span>ประเมินอ่านคิดเขียน</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </motion.div>

        {/* Card 3: คุณลักษณะ & สมรรถนะ */}
        <motion.div
          whileHover={{ y: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-amber-100/30 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-amber-800">🏆 คุณลักษณะ & สมรรถนะ</span>
            <span className="grid h-8 w-8 place-items-center rounded-2xl bg-amber-100 text-amber-700 text-sm shadow-2xs">
              <Award className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-amber-950">{characterPassRate}%</span>
            <span className="text-xs font-bold text-slate-500">คุณลักษณะผ่าน</span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[11px] font-bold text-slate-600">
            <span>สมรรถนะผ่าน {competencyPassRate}%</span>
            <span>•</span>
            <span>ดีเยี่ยม {characterStats[3]} คน</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onSelectCategory("character");
            }}
            className="mt-4 inline-flex items-center gap-1 text-xs font-black text-amber-700 hover:text-amber-900 transition"
          >
            <span>ประเมินคุณลักษณะ 8 ข้อ</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </motion.div>

        {/* Card 4: ดาวและเงินออม */}
        <motion.div
          whileHover={{ y: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-amber-100/30 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-amber-800">{STARS_ENABLED ? "🪙 เงินออม & ดาวสะสม" : "🪙 เงินออม"}</span>
            <span className="grid h-8 w-8 place-items-center rounded-2xl bg-amber-100 text-amber-700 text-sm shadow-2xs">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {STARS_ENABLED ? (
              <>
                <span className="text-3xl font-black text-amber-950">★ {totalStars}</span>
                <span className="text-xs font-bold text-slate-500">ดาวสะสมทั้งห้อง</span>
              </>
            ) : (
              <>
                <span className="text-3xl font-black text-amber-950 tabular-nums">{totalSavings.toLocaleString()}</span>
                <span className="text-xs font-bold text-slate-500">บาท · เงินออมรวมทั้งห้อง</span>
              </>
            )}
          </div>
          {STARS_ENABLED && (
            <div className="mt-3 text-[11px] font-black text-amber-900">
              ยอดเงินออมรวม: {totalSavings.toLocaleString()} บาท
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onSelectCategory("saving");
            }}
            className="mt-4 inline-flex items-center gap-1 text-xs font-black text-amber-700 hover:text-amber-900 transition"
          >
            <span>บันทึกเงินออม</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      </div>

      {/* ─── Detail Categories Grid ─── */}
      <div className={`grid grid-cols-1 gap-5 ${STARS_ENABLED ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {/* Left Column: กิจกรรมพัฒนาผู้เรียน (แนะแนว, ลูกเสือ, ชุมนุม, สาธารณประโยชน์) */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="grid h-7 w-7 place-items-center rounded-xl bg-cyan-100 text-cyan-800 text-xs font-bold">
              🧭
            </span>
            <h3 className="text-sm font-black text-slate-900">กิจกรรมพัฒนาผู้เรียน</h3>
          </div>

          <div className="space-y-3 text-xs">
            {/* แนะแนว */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div className="flex items-center gap-2.5">
                <Compass className="h-4 w-4 text-cyan-600" />
                <div>
                  <p className="font-black text-slate-800">กิจกรรมแนะแนว</p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    เช็คชื่อ: มา {devStats.guidanceAtt}/{total} คน • ผ่าน {devStats.guidance} คน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("guidance");
                }}
                className="rounded-xl bg-cyan-100 hover:bg-cyan-200 px-3 py-1 font-black text-cyan-800 transition"
              >
                เช็คชื่อ & บันทึกผล
              </button>
            </div>

            {/* ลูกเสือ */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div className="flex items-center gap-2.5">
                <Tent className="h-4 w-4 text-amber-700" />
                <div>
                  <p className="font-black text-slate-800">ลูกเสือ - เนตรนารี</p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    เช็คชื่อ: มา {devStats.scoutAtt}/{total} คน • ผ่าน {devStats.scout} คน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("scout");
                }}
                className="rounded-xl bg-amber-100 hover:bg-amber-200 px-3 py-1 font-black text-amber-900 transition"
              >
                เช็คชื่อ & บันทึกผล
              </button>
            </div>

            {/* ชุมนุม */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div className="flex items-center gap-2.5">
                <Smile className="h-4 w-4 text-pink-600" />
                <div>
                  <p className="font-black text-slate-800">กิจกรรมชุมนุม / ชมรม</p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    เช็คชื่อ: มา {devStats.clubAtt}/{total} คน • ผ่าน {devStats.club} คน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("club");
                }}
                className="rounded-xl bg-pink-100 hover:bg-pink-200 px-3 py-1 font-black text-pink-800 transition"
              >
                เช็คชื่อ & บันทึกผล
              </button>
            </div>

            {/* สาธารณประโยชน์ */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-teal-600" />
                <div>
                  <p className="font-black text-slate-800">กิจกรรมสาธารณประโยชน์</p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    เช็คชื่อ: มา {devStats.publicServiceAtt}/{total} คน • ผ่าน {devStats.publicService} คน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("public_service");
                }}
                className="rounded-xl bg-teal-100 hover:bg-teal-200 px-3 py-1 font-black text-teal-800 transition"
              >
                เช็คชื่อ & ชั่วโมง
              </button>
            </div>
          </div>
        </div>

        {/* Center Column: กิจวัตรประจำวัน & สุขภาพ */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="grid h-7 w-7 place-items-center rounded-xl bg-orange-100 text-orange-800 text-xs font-bold">
              🍱
            </span>
            <h3 className="text-sm font-black text-slate-900">กิจวัตร & สุขอนามัย</h3>
          </div>

          <div className="space-y-3 text-xs">
            {/* เข้าแถวหน้าเสาธง */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div>
                <p className="font-black text-slate-800">เข้าแถวหน้าเสาธง & โฮมรูม</p>
                <p className="text-[10px] text-slate-500 font-semibold">
                  มาเข้าแถว {assemblyPresent} / {total} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("assembly");
                }}
                className="rounded-xl bg-indigo-100 hover:bg-indigo-200 px-3 py-1 font-black text-indigo-800 transition"
              >
                เช็คชื่อ
              </button>
            </div>

            {/* อาหารกลางวัน */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div>
                <p className="font-black text-slate-800">รับประทานอาหารกลางวัน</p>
                <p className="text-[10px] text-slate-500 font-semibold">
                  ทานแล้ว {lunchCount} / {total} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("lunch");
                }}
                className="rounded-xl bg-orange-100 hover:bg-orange-200 px-3 py-1 font-black text-orange-800 transition"
              >
                เช็คชื่อ
              </button>
            </div>

            {/* แปรงฟัน */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div>
                <p className="font-black text-slate-800">แปรงฟันหลังอาหาร</p>
                <p className="text-[10px] text-slate-500 font-semibold">
                  แปรงแล้ว {teethCount} / {total} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("teeth");
                }}
                className="rounded-xl bg-teal-100 hover:bg-teal-200 px-3 py-1 font-black text-teal-800 transition"
              >
                เช็คชื่อ
              </button>
            </div>

            {/* ดื่มนม */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div>
                <p className="font-black text-slate-800">ดื่มนมโรงเรียน</p>
                <p className="text-[10px] text-slate-500 font-semibold">
                  ดื่มแล้ว {milkCount} / {total} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("milk");
                }}
                className="rounded-xl bg-sky-100 hover:bg-sky-200 px-3 py-1 font-black text-sky-800 transition"
              >
                เช็คชื่อ
              </button>
            </div>

            {/* สุขภาพ */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <div>
                <p className="font-black text-slate-800">ตรวจสุขภาพ & สุขอนามัย</p>
                <p className="text-[10px] text-slate-500 font-semibold">
                  ปกติ {healthGood} / {total} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory("health");
                }}
                className="rounded-xl bg-rose-100 hover:bg-rose-200 px-3 py-1 font-black text-rose-800 transition"
              >
                ตรวจสุขภาพ
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: ดาวเด่นคนเก่งประจำห้อง (Leaderboard) */}
        {STARS_ENABLED && (
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-100 text-amber-800 text-xs font-bold">
              🏆
            </span>
            <h3 className="text-sm font-black text-slate-900">คนเก่งดาวสะสมสูงสุด</h3>
          </div>

          <div className="space-y-3">
            {topStudents.map((st, idx) => {
              const model = getStudent3DModel({
                id: st.id,
                name: st.name,
                number: st.number,
                avatar: st.avatar,
              });

              return (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-2xl border border-amber-100/80 bg-gradient-to-r from-amber-50/50 via-white to-amber-50/20 p-2.5 transition hover:shadow-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg">
                      {idx === 0 && "🥇"}
                      {idx === 1 && "🥈"}
                      {idx === 2 && "🥉"}
                    </span>
                    <img
                      src={model.src}
                      alt={st.name}
                      className="h-10 w-10 object-contain drop-shadow-xs"
                      onError={(e) => {
                        e.currentTarget.src = "/students/primary-boy-1.png";
                      }}
                    />
                    <div>
                      <p className="text-xs font-black text-slate-900">{st.name}</p>
                      <p className="text-[10px] font-bold text-slate-500">เลขที่ {st.number}</p>
                    </div>
                  </div>

                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-black text-amber-950 shadow-2xs">
                    ★ {st.points}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
