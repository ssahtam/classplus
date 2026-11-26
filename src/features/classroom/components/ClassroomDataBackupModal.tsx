"use client";

import React, { useState } from "react";
import {
  X,
  Cloud,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  HardDrive,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import type { Student } from "../types";
import { createClient } from "@/lib/supabase/client";

export interface BackupClassroomItem {
  id: string;
  roomName: string;
  subjectName: string;
  [key: string]: any;
}

interface ClassroomDataBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeClass: BackupClassroomItem | null;
  students: Student[];
  onRestoreData?: (restoredClass: BackupClassroomItem, restoredStudents: Student[]) => void;
}

export function ClassroomDataBackupModal({
  isOpen,
  onClose,
  activeClass,
  students,
  onRestoreData,
}: ClassroomDataBackupModalProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "success" | "error">("idle");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("classplus_last_cloud_sync");
    }
    return null;
  });

  if (!isOpen) return null;

  const handleExportJsonBackup = () => {
    try {
      sound.playPop();
      const backupData = {
        app: "Class+",
        version: "2.0",
        exportedAt: new Date().toISOString(),
        classroom: activeClass,
        students: students,
        metadata: {
          totalStudents: students.length,
          roomName: activeClass?.roomName,
          subjectName: activeClass?.subjectName,
        },
      };

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().split("T")[0];
      const filename = `classplus_backup_${activeClass?.roomName?.replace(/\s+/g, "_") || "room"}_${dateStr}.json`;
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      sound.playWin();
      launchConfetti();
      setStatusMessage(`บันทึกไฟล์สำรอง "${filename}" สำเร็จ! เก็บไฟล์นี้ไว้กู้คืนได้ทุกเมื่อ`);
      setSyncStatus("success");
    } catch (err: any) {
      sound.playError();
      setStatusMessage(`ส่งออกไฟล์สำรองไม่สำเร็จ: ${err?.message || "เกิดข้อผิดพลาด"}`);
      setSyncStatus("error");
    }
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        if (!parsed.students || !Array.isArray(parsed.students)) {
          throw new Error("รูปแบบไฟล์สำรองไม่ถูกต้อง (ไม่พบข้อมูลนักเรียน)");
        }

        const restoredClass: BackupClassroomItem = parsed.classroom || activeClass;
        const restoredStudents: Student[] = parsed.students;

        if (onRestoreData) {
          onRestoreData(restoredClass, restoredStudents);
        }

        sound.playWin();
        launchConfetti();
        setStatusMessage(`กู้คืนข้อมูลห้องเรียนสำเร็จ! พบข้อมูลนักเรียน ${restoredStudents.length} คน`);
        setSyncStatus("success");
      } catch (err: any) {
        sound.playError();
        setStatusMessage(`กู้คืนไฟล์ไม่สำเร็จ: ${err?.message || "ไฟล์เสียหาย"}`);
        setSyncStatus("error");
      }
    };
    reader.readAsText(file);
  };

  const handleSyncToSupabase = async () => {
    if (!activeClass) return;
    setIsSyncing(true);
    setStatusMessage(null);
    setSyncStatus("idle");

    try {
      // 1. Always back up to Class+ Server Store API first
      const serverRes = await fetch("/api/classroom/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          classrooms: [
            {
              id: activeClass.id,
              roomName: activeClass.room_name,
              subject: activeClass.subject,
              gradeLevel: activeClass.grade_level,
              themeColor: activeClass.theme_color,
            },
          ],
          students: students.map((s) => ({
            id: s.id,
            classId: activeClass.id,
            name: s.name,
            number: s.number,
            points: s.points,
            avatar: s.avatar,
            attendanceStatus: s.attendanceStatus || null,
          })),
        }),
      });
      const serverBackedUp = serverRes.ok;

      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();

      if (!userData?.user) {
        if (serverBackedUp) {
          const now = new Date().toLocaleString("th-TH");
          setLastSyncTime(now);
          localStorage.setItem("classplus_last_cloud_sync", now);
          sound.playWin();
          setStatusMessage("ซิงค์ข้อมูลสำรองขึ้นเซิร์ฟเวอร์ Class+ สำเร็จ! (เข้าสู่ระบบบัญชีครูเพื่อผูกกับ Supabase Cloud ถาวร)");
          setSyncStatus("success");
          return;
        }
        throw new Error("กรุณาเข้าสู่ระบบบัญชีครูก่อนทำการซิงค์ขึ้น Cloud หรือดาวน์โหลดไฟล์สำรอง .json ด้านล่าง");
      }

      // Upsert student list into Supabase
      if (students.length > 0) {
        const studentPayloads = students.map((s) => ({
          id: s.id,
          classroom_id: activeClass.id,
          name: s.name,
          number: s.number,
          points: s.points,
          avatar: s.avatar,
          attendance_status: s.attendanceStatus || null,
        }));

        const { error: stuError } = await supabase.from("students").upsert(studentPayloads, {
          onConflict: "id",
        });

        if (stuError) {
          if (serverBackedUp) {
            const now = new Date().toLocaleString("th-TH");
            setLastSyncTime(now);
            localStorage.setItem("classplus_last_cloud_sync", now);
            setStatusMessage(`สำรองข้อมูลบนเซิร์ฟเวอร์ Class+ สำเร็จ (หมายเหตุ Supabase: ${stuError.message})`);
            setSyncStatus("success");
            return;
          }
          throw new Error(`ซิงค์ขึ้นฐานข้อมูล Supabase ไม่สำเร็จ: ${stuError.message}`);
        }
      }

      const now = new Date().toLocaleString("th-TH");
      setLastSyncTime(now);
      localStorage.setItem("classplus_last_cloud_sync", now);
      sound.playWin();
      launchConfetti();
      setStatusMessage("ซิงค์ข้อมูลขึ้น Supabase Cloud สำเร็จเรียบร้อย! ข้อมูลปลอดภัย 100%");
      setSyncStatus("success");
    } catch (err: any) {
      sound.playError();
      setStatusMessage(err?.message || "ไม่สามารถเชื่อมต่อ Cloud ได้ กรุณาลองใหม่");
      setSyncStatus("error");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 sm:p-8 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-100 text-sky-800 border border-sky-200">
              <Cloud className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800 border border-emerald-200">
                  DATA RESILIENCY
                </span>
                <span className="text-xs font-bold text-slate-400">
                  ป้องกันข้อมูลสูญหาย 100%
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                ศูนย์สำรองข้อมูล & คลาวด์ซิงค์
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="mt-5 space-y-4">
          {/* Status Banner */}
          {statusMessage && (
            <div
              className={`flex items-start gap-3 rounded-2xl p-4 text-xs font-bold ${
                syncStatus === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              {syncStatus === "success" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <p className="leading-relaxed">{statusMessage}</p>
            </div>
          )}

          {/* Current Room Info */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-slate-600">ห้องเรียนปัจจุบัน:</span>
              <span className="font-black text-slate-900">
                {activeClass?.roomName} ({activeClass?.subjectName})
              </span>
            </div>
            <div className="flex items-center justify-between text-xs mt-2">
              <span className="font-extrabold text-slate-600">จำนวนนักเรียนที่ตรวจพบ:</span>
              <span className="font-black text-emerald-700">{students.length} คน</span>
            </div>
            {lastSyncTime && (
              <div className="flex items-center justify-between text-xs mt-2 border-t border-slate-200 pt-2 text-slate-500">
                <span>ซิงค์คลาวด์ล่าสุด:</span>
                <span className="font-mono text-[11px] font-bold">{lastSyncTime}</span>
              </div>
            )}
          </div>

          {/* Action 1: Cloud Sync */}
          <div className="rounded-2xl border-2 border-sky-100 bg-sky-50/50 p-4.5 hover:border-sky-300 transition">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Cloud className="h-4 w-4 text-sky-600" />
                  <span>ซิงค์ข้อมูลขึ้น Supabase Cloud</span>
                </h4>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  ผูกก้อนคะแนน รายชื่อ และการเช็คชื่อเข้าฐานข้อมูลบนคลาวด์ เปลี่ยนเครื่องคอมพิวเตอร์ข้อมูลก็ยังอยู่ครบ
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSyncToSupabase}
              disabled={isSyncing}
              className="mt-3.5 w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
              <span>{isSyncing ? "กำลังซิงค์ขึ้น Cloud..." : "☁️ ซิงค์ข้อมูลขึ้น Cloud ทันที"}</span>
            </button>
          </div>

          {/* Action 2: Offline JSON Backup & Restore */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4.5 space-y-3">
            <div>
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-slate-700" />
                <span>สำรองและกู้คืนฉุกเฉินในเครื่อง (Offline Backup)</span>
              </h4>
              <p className="text-xs text-slate-500 font-medium mt-1">
                ดาวน์โหลดข้อมูลเก็บไว้ใน Flash Drive หรือคอมพิวเตอร์ของคุณ ไม่กลัวแม้เผลอกด Clear History
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportJsonBackup}
                className="py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-black transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <Download className="h-4 w-4 text-slate-600" />
                <span>💾 ดาวน์โหลดไฟล์ .json</span>
              </button>

              <label className="py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-black transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-center">
                <Upload className="h-4 w-4 text-slate-600" />
                <span>📥 กู้คืนจากไฟล์สำรอง</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportJsonBackup}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-5 py-2.5 text-xs font-black text-slate-600 hover:bg-slate-100"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
