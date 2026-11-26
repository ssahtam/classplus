"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import type { Student, AttendanceStatus, LeaveSubType } from "../types";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import {
  Check,
  X,
  Plus,
  Trash2,
  Printer,
  Download,
  Sparkles,
  Coins,
  BookOpen,
  Calendar,
  Layers,
  ChevronDown,
  RotateCcw,
  CheckCircle2,
  HelpCircle,
  FileSpreadsheet,
} from "lucide-react";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { motion } from "framer-motion";
import { getStudent3DModel, getStudentAvatarUrl } from "@/lib/student-3d-models";
import { STARS_ENABLED } from "@/lib/features";

export interface CustomTrackerColumn {
  id: string;
  title: string;
  emoji: string;
  type: "checkbox" | "number" | "status";
  statusOptions?: { value: string; label: string; shortBadge: string; color: string }[];
  unit?: string;
  isDefault?: boolean;
}

export const DEFAULT_TRACKER_COLUMNS: CustomTrackerColumn[] = [
  { id: "milk", title: "ดื่มนม", emoji: "🥛", type: "checkbox", isDefault: true },
  { id: "teeth", title: "แปรงฟัน", emoji: "🪥", type: "checkbox", isDefault: true },
  { id: "lunch", title: "อาหารกลางวัน", emoji: "🍱", type: "checkbox", isDefault: true },
  { id: "saving", title: "เงินออม", emoji: "💰", type: "number", unit: "บาท", isDefault: true },
];

interface ClassroomTableViewProps {
  students: Student[];
  roomName: string;
  subjectName: string;
  attendanceDate: string;
  onUpdateAttendance: (studentId: string, status: AttendanceStatus, subType?: LeaveSubType) => void;
  onMarkAllPresent: () => void;
  onResetAttendance: () => void;
  dailyRoutines: Record<string, Record<string, boolean>>;
  onToggleRoutine: (studentId: string, routineKey: string) => void;
  leaveSubTypes: Record<string, LeaveSubType>;
}

export function ClassroomTableView({
  students,
  roomName,
  subjectName,
  attendanceDate,
  onUpdateAttendance,
  onMarkAllPresent,
  onResetAttendance,
  dailyRoutines,
  onToggleRoutine,
  leaveSubTypes,
}: ClassroomTableViewProps) {
  const { profile } = useTeacherProfile();

  // Custom Columns configuration
  const columnsStorageKey = `teacher_hub_tracker_columns_v2_${roomName}`;
  const valuesStorageKey = `teacher_hub_tracker_values_v2_${roomName}_${attendanceDate}`;

  const [columns, setColumns] = useState<CustomTrackerColumn[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(columnsStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as CustomTrackerColumn[];
          return parsed.filter((c) => c.id !== "homework");
        }
      } catch {
        /* fallback */
      }
    }
    return DEFAULT_TRACKER_COLUMNS;
  });

  // Dynamic values: Record<studentId, Record<columnId, boolean | number | string>>
  const [trackerValues, setTrackerValues] = useState<Record<string, Record<string, any>>>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(valuesStorageKey);
        if (raw) return JSON.parse(raw);
      } catch {
        /* fallback */
      }
    }
    return {};
  });

  // Modal to add new custom tracker column
  const [isAddColumnModalOpen, setIsAddColumnModalOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState("");
  const [newColEmoji, setNewColEmoji] = useState("📝");
  const [newColType, setNewColType] = useState<"checkbox" | "number" | "status">("checkbox");
  const [newColUnit, setNewColUnit] = useState("บาท");

  // Save columns to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(columnsStorageKey, JSON.stringify(columns));
    } catch {
      /* ignore */
    }
  }, [columns, columnsStorageKey]);

  // Save values to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(valuesStorageKey, JSON.stringify(trackerValues));
    } catch {
      /* ignore */
    }
  }, [trackerValues, valuesStorageKey]);

  // Sync routine values with parent Classroom OS dailyRoutines
  const getEffectiveValue = (studentId: string, col: CustomTrackerColumn) => {
    if (col.id === "milk" || col.id === "teeth" || col.id === "lunch" || col.id === "cleaning") {
      return dailyRoutines[studentId]?.[col.id] ?? false;
    }
    return trackerValues[studentId]?.[col.id];
  };

  const setEffectiveValue = (studentId: string, col: CustomTrackerColumn, val: boolean | string | number) => {
    if (col.id === "milk" || col.id === "teeth" || col.id === "lunch" || col.id === "cleaning") {
      onToggleRoutine(studentId, col.id);
    }
    setTrackerValues((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [col.id]: val,
      },
    }));
  };

  // Add column handler
  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;

    const newCol: CustomTrackerColumn = {
      id: `col_${Date.now()}`,
      title: newColTitle.trim(),
      emoji: newColEmoji || "📝",
      type: newColType,
      unit: newColType === "number" ? newColUnit.trim() || undefined : undefined,
      statusOptions:
        newColType === "status"
          ? [
              { value: "opt_1", label: "เรียบร้อย", shortBadge: "✓", color: "bg-emerald-600 text-white" },
              { value: "opt_2", label: "ต้องแก้ไข", shortBadge: "!", color: "bg-amber-500 text-amber-950 font-black" },
              { value: "opt_3", label: "ไม่ผ่าน", shortBadge: "✕", color: "bg-rose-600 text-white" },
            ]
          : undefined,
    };

    setColumns((prev) => [...prev, newCol]);
    setNewColTitle("");
    setNewColEmoji("📝");
    setIsAddColumnModalOpen(false);
    sound.playWin();
    launchConfetti();
  };

  // Delete column handler
  const handleDeleteColumn = (colId: string) => {
    if (window.confirm("ต้องการลบคอลัมน์นี้หรือไม่?")) {
      setColumns((prev) => prev.filter((c) => c.id !== colId));
      sound.playPop();
    }
  };

  // Mark all for a column
  const handleMarkAllColumn = (col: CustomTrackerColumn) => {
    if (col.type === "checkbox") {
      const next: Record<string, Record<string, any>> = { ...trackerValues };
      students.forEach((st) => {
        if (!next[st.id]) next[st.id] = {};
        next[st.id][col.id] = true;
        if (col.id === "milk" || col.id === "teeth" || col.id === "lunch" || col.id === "cleaning") {
          if (!dailyRoutines[st.id]?.[col.id]) {
            onToggleRoutine(st.id, col.id);
          }
        }
      });
      setTrackerValues(next);
      sound.playWin();
    } else if (col.type === "status") {
      const next: Record<string, Record<string, any>> = { ...trackerValues };
      students.forEach((st) => {
        if (!next[st.id]) next[st.id] = {};
        next[st.id][col.id] = col.statusOptions?.[0]?.value || "on_time";
      });
      setTrackerValues(next);
      sound.playWin();
    }
  };

  // Stats
  const attendanceStats = useMemo(() => {
    const present = students.filter((s) => s.attendanceStatus === "present").length;
    const late = students.filter((s) => s.attendanceStatus === "late").length;
    const leave = students.filter((s) => s.attendanceStatus === "leave").length;
    const absent = students.filter((s) => s.attendanceStatus === "absent").length;
    const unchecked = students.filter((s) => !s.attendanceStatus).length;

    // Total savings sum
    let totalSavings = 0;
    students.forEach((st) => {
      const val = Number(trackerValues[st.id]?.saving);
      if (!isNaN(val) && val > 0) totalSavings += val;
    });

    return { present, late, leave, absent, unchecked, totalSavings };
  }, [students, trackerValues]);

  // Export A4 Landscape PDF Print
  const handlePrintA4Landscape = () => {
    const printWin = window.open("", "_blank", "width=1200,height=900");
    if (!printWin) return;

    const thaiDate = new Date(attendanceDate).toLocaleDateString("th-TH", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });

    const rowsHtml = students
      .map((st) => {
        let attText = "-";
        let attColor = "#64748b";
        if (st.attendanceStatus === "present") {
          attText = "✓ มา";
          attColor = "#16a34a";
        } else if (st.attendanceStatus === "late") {
          attText = "สาย";
          attColor = "#d97706";
        } else if (st.attendanceStatus === "leave") {
          attText = `ลา (${leaveSubTypes[st.id] || "ลากิจ"})`;
          attColor = "#9333ea";
        } else if (st.attendanceStatus === "absent") {
          attText = "ขาด";
          attColor = "#dc2626";
        }

        const colsData = columns
          .map((col) => {
            const val = getEffectiveValue(st.id, col);
            if (col.type === "checkbox") {
              return `<td style="text-align:center; font-weight:bold; color:${val ? "#16a34a" : "#cbd5e1"};">${
                val ? "✓" : "-"
              }</td>`;
            }
            if (col.type === "number") {
              const numVal = Number(val);
              return `<td style="text-align:right; font-weight:bold;">${
                !isNaN(numVal) && numVal > 0 ? numVal.toLocaleString("th-TH") : "-"
              }</td>`;
            }
            if (col.type === "status") {
              const matched = col.statusOptions?.find((o) => o.value === val);
              return `<td style="text-align:center; font-weight:bold;">${
                matched ? matched.label : "-"
              }</td>`;
            }
            return `<td>-</td>`;
          })
          .join("");

        return `
          <tr>
            <td style="text-align:center; font-weight:bold;">${st.number}</td>
            <td style="text-align:center; font-family:monospace; font-size:11px; font-weight:bold;">${st.studentCode || String(st.number).padStart(4, "0")}</td>
            <td style="font-weight:bold; text-align:left;">${st.name}</td>
            <td style="text-align:center; font-weight:bold; color:${attColor};">${attText}</td>
            ${colsData}
          </tr>
        `;
      })
      .join("");

    const thHeaders = columns
      .map((col) => `<th style="text-align:center;">${col.emoji} ${col.title}</th>`)
      .join("");

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>แบบบันทึกประจำวันและเช็กชื่อ — ห้อง ${roomName}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm 15mm; }
          body { font-family: 'Sarabun', -apple-system, sans-serif; font-size: 13px; color: #0f172a; margin: 0; padding: 0; }
          .header { text-align: center; margin-bottom: 16px; border-bottom: 2px solid #0f172a; padding-bottom: 12px; }
          .header h1 { margin: 0; font-size: 19px; font-weight: 800; }
          .header p { margin: 4px 0 0; font-size: 13px; color: #334155; }
          .stats-bar { display: flex; justify-content: space-around; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; margin-bottom: 14px; font-weight: bold; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th, td { border: 1px solid #94a3b8; padding: 6px 8px; font-size: 12px; }
          th { background: #f1f5f9; font-weight: 800; }
          tr:nth-child(even) { background: #fafafa; }
          .signature-box { display: flex; justify-content: space-between; margin-top: 24px; padding: 0 40px; page-break-inside: avoid; }
          .sign-col { text-align: center; font-size: 13px; }
          .sign-line { border-bottom: 1px dotted #0f172a; width: 200px; margin: 30px auto 6px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>แบบบันทึกการเช็กชื่อ กิจวัตรประจำวัน และการส่งงาน/เงินออม</h1>
          <p style="font-size: 14px; font-weight: 700; color: #0284c7; margin-top: 3px;">
            ${profile.schoolName || "สถานศึกษาขั้นพื้นฐาน"}${profile.educationalServiceArea ? ` • สังกัด ${profile.educationalServiceArea}` : ""}${profile.province ? ` จ.${profile.province}` : ""}
          </p>
          <p>ห้องเรียน: <strong>${roomName}</strong> | วิชา: <strong>${subjectName}</strong> | ประจำวัน: <strong>${thaiDate}</strong></p>
          <p>ครูประจำชั้น: <strong>${profile.fullName || ('ครู' + profile.displayName)}</strong> (${profile.rankTitle})</p>
        </div>

        <div class="stats-bar">
          <span>นักเรียนทั้งหมด: ${students.length} คน</span>
          <span style="color:#16a34a;">มาเรียน: ${attendanceStats.present} คน</span>
          <span style="color:#d97706;">สาย: ${attendanceStats.late} คน</span>
          <span style="color:#9333ea;">ลา: ${attendanceStats.leave} คน</span>
          <span style="color:#dc2626;">ขาด: ${attendanceStats.absent} คน</span>
          <span>ยอดเงินออมรวม: <strong>${attendanceStats.totalSavings.toLocaleString("th-TH")} บาท</strong></span>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 45px; text-align:center;">เลขที่</th>
              <th style="width: 75px; text-align:center;">รหัสประจำตัว</th>
              <th style="text-align:left; min-width: 140px;">ชื่อ - สกุล นักเรียน</th>
              <th style="width: 80px; text-align:center;">เช็กชื่อ</th>
              ${thHeaders}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="signature-box" style="display: grid; grid-template-columns: repeat(${profile.coHomeroomTeacherName ? 4 : 3}, 1fr); gap: 16px; margin-top: 30px; text-align: center;">
          <div class="sign-col">
            <div>ลงชื่อผู้บันทึกข้อมูล / ครูประจำชั้น</div>
            <div class="sign-line"></div>
            <div>(${profile.fullName || ('ครู' + profile.displayName)})</div>
            <div>${profile.rankTitle || "ครูประจำชั้น"}</div>
          </div>
          ${profile.coHomeroomTeacherName ? `
          <div class="sign-col">
            <div>ลงชื่อครูประจำชั้นคนที่ 2</div>
            <div class="sign-line"></div>
            <div>(${profile.coHomeroomTeacherName})</div>
            <div>ครูประจำชั้นร่วม</div>
          </div>
          ` : ""}
          <div class="sign-col">
            <div>${profile.customSignatureName ? (profile.customSignaturePosition || "ผู้ตรวจการพิเศษ") : "หัวหน้าฝ่ายวิชาการ"}</div>
            <div class="sign-line"></div>
            <div>(${profile.customSignatureName || profile.academicHeadName || "......................................................"})</div>
            <div>${profile.customSignatureName ? "ผู้ประเมิน" : "หัวหน้าฝ่ายวิชาการ"}</div>
          </div>
          <div class="sign-col">
            <div>ผู้อำนวยการสถานศึกษา</div>
            <div class="sign-line"></div>
            <div>(${profile.directorName || "......................................................"})</div>
            <div>ผู้อำนวยการ${profile.schoolName || "โรงเรียน"}</div>
          </div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 400);
          }
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
    sound.playWin();
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = [
      "เลขที่",
      "รหัสประจำตัว",
      "ชื่อนักเรียน",
      "สถานะการเช็กชื่อ",
      ...columns.map((c) => `${c.title}${c.unit ? ` (${c.unit})` : ""}`),
    ];

    const rows = students.map((st) => {
      let attText = "ยังไม่ได้เช็ก";
      if (st.attendanceStatus === "present") attText = "มาเรียน";
      else if (st.attendanceStatus === "late") attText = "มาสาย";
      else if (st.attendanceStatus === "leave") attText = `ลา (${leaveSubTypes[st.id] || "ลากิจ"})`;
      else if (st.attendanceStatus === "absent") attText = "ขาดเรียน";

      const colVals = columns.map((col) => {
        const val = getEffectiveValue(st.id, col);
        if (col.type === "checkbox") return val ? "ผ่าน" : "ไม่ผ่าน";
        if (col.type === "number") return val ? String(val) : "0";
        if (col.type === "status") {
          const matched = col.statusOptions?.find((o) => o.value === val);
          return matched ? matched.label : "-";
        }
        return "-";
      });

      const studentCode = st.studentCode || String(st.number).padStart(4, "0");
      return [st.number, `"${studentCode}"`, `"${st.name}"`, `"${attText}"`, ...colVals].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `บันทึกประจำวัน_${roomName}_${attendanceDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    sound.playWin();
    launchConfetti();
  };

  return (
    <section className="space-y-6">
      {/* ─── Control Bar & Action Buttons ─── */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[2rem] border border-amber-200/90 bg-white p-5 shadow-soft">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onMarkAllPresent();
              sound.playWin();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-500 transition"
          >
            <Check className="h-4 w-4" />
            <span>✓ เช็กมาเรียนทุกคน</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm("ต้องการรีเซ็ตการเช็กชื่อของวันนี้ใช่หรือไม่?")) {
                onResetAttendance();
                sound.playPop();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>รีเซ็ตเช็กชื่อ</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddColumnModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs font-black text-violet-900 hover:bg-violet-100 transition"
          >
            <Plus className="h-4 w-4 text-violet-700" />
            <span>+ เพิ่มรายการบันทึกใหม่</span>
          </button>

          <Link
            href="/dashboard/assignments"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2.5 text-xs font-black text-sky-900 hover:bg-sky-100 transition shadow-2xs"
            title="เปิดหน้าระบบงานมอบหมายและตรวจการบ้าน"
          >
            <BookOpen className="h-4 w-4 text-sky-600" />
            <span>📚 ระบบงานมอบหมาย & ให้คะแนน</span>
          </Link>
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintA4Landscape}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white shadow-md hover:bg-slate-800 transition"
          >
            <Printer className="h-4 w-4 text-amber-400" />
            <span>🖨️ พิมพ์ A4 แนวนอน (PDF)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-black text-emerald-900 hover:bg-emerald-100 transition"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <span>📊 ดาวน์โหลด Excel (CSV)</span>
          </button>
        </div>
      </div>

      {/* ─── Summary Bar ─── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-slate-500">นักเรียนทั้งหมด</p>
          <p className="mt-1 text-lg font-black text-slate-800">{students.length} คน</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-emerald-700">มาเรียน</p>
          <p className="mt-1 text-lg font-black text-emerald-700">{attendanceStats.present} คน</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-amber-700">มาสาย</p>
          <p className="mt-1 text-lg font-black text-amber-700">{attendanceStats.late} คน</p>
        </div>
        <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-purple-700">ลากิจ/ลาป่วย</p>
          <p className="mt-1 text-lg font-black text-purple-700">{attendanceStats.leave} คน</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-rose-700">ขาดเรียน</p>
          <p className="mt-1 text-lg font-black text-rose-700">{attendanceStats.absent} คน</p>
        </div>
        <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-3 text-center shadow-xs">
          <p className="text-[11px] font-bold text-cyan-800">ยอดเงินออมรวม</p>
          <p className="mt-1 text-lg font-black text-cyan-900">
            ฿{attendanceStats.totalSavings.toLocaleString("th-TH")}
          </p>
        </div>
      </div>

      {/* ─── Main Editable Table Sheet ─── */}
      <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-soft">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/90 text-slate-700 border-b border-slate-200 font-black">
              <tr>
                <th className="py-4 px-3 text-center w-14">เลขที่</th>
                <th className="py-4 px-3 text-center w-24">รหัสประจำตัว</th>
                <th className="py-4 px-4 min-w-[180px]">นักเรียน</th>
                <th className="py-4 px-3 text-center min-w-[210px]">สถานะเช็กชื่อ</th>
                {columns.map((col) => (
                  <th key={col.id} className="py-4 px-3 text-center min-w-[130px]">
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-1 text-slate-900">
                        <span>{col.emoji}</span>
                        <span>{col.title}</span>
                        {!col.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(col.id)}
                            className="ml-1 text-slate-400 hover:text-rose-500"
                            title="ลบคอลัมน์นี้"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {col.type === "checkbox" && (
                        <button
                          type="button"
                          onClick={() => handleMarkAllColumn(col)}
                          className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800 hover:bg-emerald-200 transition"
                        >
                          ✓ ติ๊กครบทุกคน
                        </button>
                      )}
                      {col.type === "status" && (
                        <button
                          type="button"
                          onClick={() => handleMarkAllColumn(col)}
                          className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-800 hover:bg-blue-200 transition"
                        >
                          ส่งตรงเวลาทั้งหมด
                        </button>
                      )}
                      {col.type === "number" && (
                        <span className="text-[10px] text-slate-500 font-bold">
                          {col.unit || "บาท"}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-bold text-slate-800">
              {students.map((st) => {
                return (
                  <tr key={st.id} className="hover:bg-amber-50/40 transition">
                    {/* เลขที่ */}
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-lg bg-slate-100 font-black text-slate-700 text-xs shadow-2xs border border-slate-200/60">
                        {st.number}
                      </span>
                    </td>

                    {/* รหัสประจำตัว */}
                    <td className="py-3 px-3 text-center">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-50/90 text-amber-900 border border-amber-200/80 font-mono text-xs font-black shadow-2xs">
                        {st.studentCode || st.number.toString().padStart(4, "0")}
                      </span>
                    </td>

                    {/* ข้อมูลนักเรียน */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <motion.div
                          animate={{ y: [0, -4, 0], rotate: [-1, 1, -1] }}
                          transition={{ repeat: Infinity, duration: 3, ease: "easeInOut", delay: (st.number % 5) * 0.3 }}
                          whileHover={{ scale: 1.2, y: -4 }}
                          className="relative flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <img
                            src={getStudentAvatarUrl(st)}
                            alt={st.name}
                            style={{ imageRendering: "-webkit-optimize-contrast" }}
                            className="h-8 w-8 rounded-full object-contain drop-shadow-sm transform-gpu"
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (!target.src.includes("primary-boy-1.png")) {
                                target.src = "/students/primary-boy-1.png";
                              }
                            }}
                          />
                        </motion.div>
                        <div>
                          <p className="font-extrabold text-slate-900">{st.name}</p>
                          {STARS_ENABLED && <p className="text-[10px] font-bold text-amber-700">★ {st.points} ดาว</p>}
                        </div>
                      </div>
                    </td>

                    {/* สถานะเช็คชื่อ (Interactive Pills) */}
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAttendance(st.id, "present");
                            sound.playPop();
                          }}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition ${
                            st.attendanceStatus === "present"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-emerald-100 hover:text-emerald-800"
                          }`}
                        >
                          มา
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAttendance(st.id, "late");
                            sound.playPop();
                          }}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition ${
                            st.attendanceStatus === "late"
                              ? "bg-amber-500 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-800"
                          }`}
                        >
                          สาย
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextSub: LeaveSubType =
                              leaveSubTypes[st.id] === "ลาป่วย" ? "ลากิจ" : "ลาป่วย";
                            onUpdateAttendance(st.id, "leave", nextSub);
                            sound.playPop();
                          }}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-black transition ${
                            st.attendanceStatus === "leave"
                              ? "bg-purple-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-purple-100 hover:text-purple-800"
                          }`}
                          title="คลิกสลับ ลากิจ / ลาป่วย"
                        >
                          {st.attendanceStatus === "leave"
                            ? leaveSubTypes[st.id] || "ลากิจ"
                            : "ลา"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAttendance(st.id, "absent");
                            sound.playPop();
                          }}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition ${
                            st.attendanceStatus === "absent"
                              ? "bg-rose-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-800"
                          }`}
                        >
                          ขาด
                        </button>
                      </div>
                    </td>

                    {/* Custom Tracker Columns */}
                    {columns.map((col) => {
                      const val = getEffectiveValue(st.id, col);

                      return (
                        <td key={col.id} className="py-3 px-3 text-center">
                          {/* 1) Type: Checkbox */}
                          {col.type === "checkbox" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEffectiveValue(st.id, col, !val);
                                sound.playPop();
                              }}
                              className={`grid h-8 w-8 mx-auto place-items-center rounded-xl border transition ${
                                val
                                  ? "bg-emerald-500 border-emerald-600 text-white shadow-xs"
                                  : "bg-slate-50 border-slate-200 text-transparent hover:border-slate-300"
                              }`}
                            >
                              <Check className="h-4 w-4 stroke-[3]" />
                            </button>
                          )}

                          {/* 2) Type: Number / Baht */}
                          {col.type === "number" && (
                            <div className="flex items-center justify-center">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={val === undefined || val === null ? "" : val}
                                onChange={(e) => {
                                  const num = e.target.value === "" ? "" : Number(e.target.value);
                                  setEffectiveValue(st.id, col, num);
                                }}
                                placeholder="0"
                                className="w-20 rounded-xl border border-slate-200 bg-white py-1.5 px-2 text-center text-xs font-black text-slate-800 focus:border-amber-500 focus:outline-none"
                              />
                            </div>
                          )}

                          {/* 3) Type: Status Dropdown / Cycle */}
                          {col.type === "status" && (
                            <div className="flex items-center justify-center gap-1">
                              {(col.statusOptions || []).map((opt) => {
                                const isCurrent = val === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      setEffectiveValue(st.id, col, opt.value);
                                      sound.playPop();
                                    }}
                                    className={`rounded-lg px-2 py-1 text-[11px] font-black transition ${
                                      isCurrent
                                        ? opt.color + " shadow-2xs"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    }`}
                                    title={opt.label}
                                  >
                                    {opt.shortBadge} {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Modal: เพิ่มรายการบันทึกใหม่ ─── */}
      {isAddColumnModalOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-amber-200 bg-white text-slate-800 shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-600 via-purple-600 to-amber-500 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Plus className="h-5 w-5" />
                <h3 className="text-lg font-black">เพิ่มรายการบันทึกประจำวันใหม่</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddColumnModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddColumn} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-black text-slate-700">
                  ชื่อรายการ (เช่น ตรวจเล็บ/ผม, ส่งสมุดคณิต, ท่องศัพท์อังกฤษ)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newColEmoji}
                    onChange={(e) => setNewColEmoji(e.target.value)}
                    placeholder="ไอคอน"
                    className="w-14 text-center rounded-xl border border-slate-200 py-2.5 text-base font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newColTitle}
                    onChange={(e) => setNewColTitle(e.target.value)}
                    placeholder="พิมพ์ชื่อรายการ..."
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black text-slate-700">
                  รูปแบบข้อมูลที่ต้องการบันทึก
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { type: "checkbox" as const, label: "✓ ติ๊กถูกผ่าน" },
                    { type: "number" as const, label: "🔢 กรอกตัวเลข/บาท" },
                    { type: "status" as const, label: "🏷️ สถานะย่อ (ต/ช/ม)" },
                  ].map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => setNewColType(item.type)}
                      className={`rounded-xl p-2.5 text-center text-xs font-black transition ${
                        newColType === item.type
                          ? "bg-purple-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {newColType === "number" && (
                <div>
                  <label className="mb-1.5 block text-xs font-black text-slate-700">
                    หน่วยนับ (เช่น บาท, เล่ม, ครั้ง)
                  </label>
                  <input
                    type="text"
                    value={newColUnit}
                    onChange={(e) => setNewColUnit(e.target.value)}
                    placeholder="บาท"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 focus:border-purple-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddColumnModalOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-purple-500 transition"
                >
                  <Plus className="h-4 w-4" />
                  <span>บันทึกคอลัมน์</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
