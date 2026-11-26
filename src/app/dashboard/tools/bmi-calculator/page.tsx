// 📌 หน้าที่: เครื่องมือตรวจวัดและคำนวณดัชนีมวลกาย (BMI) ขั้นพื้นฐานของนักเรียน
// เชื่อมโยงรายชื่อนักเรียนจากห้องเรียนจริงและบันทึกข้อมูลน้ำหนัก-ส่วนสูงประจำเทอม (P2-9B)
// การแปลผลโภชนาการระงับไว้เพื่อรอเกณฑ์อ้างอิงอายุและเพศ (P2-9A)
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Activity,
  Plus,
  Trash2,
  Printer,
  Users,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { GenderAwareTeacherImg } from "@/components/dashboard/TeacherProfileQuickBar";
import { useTeacherProfile } from "@/lib/teacher-profile";
import { getStoredDemoClassrooms, type DemoClassroomItem } from "@/lib/demo-classroom-data";
import { Ruler } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

const getStorageKey = (classId: string) => `classplus_bmi_calculator_v2_${classId}`;

interface StudentBmiRecord {
  id: string | number;
  name: string;
  studentNumber: number;
  gender: "male" | "female" | "";
  ageYears: number | string;
  weightKg: number | string;
  heightCm: number | string;
}

interface ImportFeedback {
  type: "success" | "warning" | "error";
  message: string;
}

export default function StudentBmiCalculatorPage() {
  const { profile } = useTeacherProfile();

  const [availableClassrooms, setAvailableClassrooms] = useState<DemoClassroomItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [classroomName, setClassroomName] = useState<string>("");
  const [academicTerm, setAcademicTerm] = useState<string>("ภาคเรียนที่ 1 / 2569");

  // เอารายชื่อเริ่มต้น 6 คนออก เริ่มต้นเป็นอาเรย์ว่าง
  const [students, setStudents] = useState<StudentBmiRecord[]>([]);

  // สถานะการโหลดและฟีดแบ็ก
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null);

  // 1. โหลดรายชื่อห้องเรียนที่มีอยู่ในระบบ (ไม่ fallback เป็น demo-room-1 เงียบ ๆ)
  useEffect(() => {
    const localRooms = getStoredDemoClassrooms();
    setAvailableClassrooms(localRooms);

    // ตรวจสอบห้องเรียนเพิ่มเติมจาก API ถ้ามี
    fetch("/api/classroom/rooms")
      .then((res) => res.json())
      .then((json) => {
        if (json.ok && Array.isArray(json.classrooms) && json.classrooms.length > 0) {
          setAvailableClassrooms((prev) => {
            const map = new Map<string, DemoClassroomItem>();
            prev.forEach((r) => map.set(r.id, r));
            json.classrooms.forEach((r: DemoClassroomItem) => map.set(r.id, r));
            return Array.from(map.values());
          });
        }
      })
      .catch(() => {
        /* ใช้ localRooms ต่อไป */
      });

    // ตรวจ query params ถ้ามีการส่ง classId มาจากหน้าอื่น
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlClassId = params.get("classId");
      if (urlClassId) {
        handleClassroomChange(urlClassId, localRooms);
      }
    }
  }, []);

  // 2. จัดการเปลี่ยนห้องเรียนและโหลดข้อมูลเฉพาะ classId นั้น (แยก Storage ชัดเจน)
  const handleClassroomChange = useCallback((newClassId: string, roomList = availableClassrooms) => {
    setSelectedClassId(newClassId);
    setImportFeedback(null);

    if (!newClassId) {
      setClassroomName("");
      setStudents([]);
      return;
    }

    const matchedRoom = roomList.find((r) => r.id === newClassId);
    if (matchedRoom) {
      setClassroomName(matchedRoom.roomName);
    }

    // โหลดข้อมูลเฉพาะห้องนี้จาก classplus_bmi_calculator_v2_${newClassId}
    try {
      const raw = localStorage.getItem(getStorageKey(newClassId));
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.classroomName) setClassroomName(saved.classroomName);
        if (saved.academicTerm) setAcademicTerm(saved.academicTerm);
        if (Array.isArray(saved.students)) {
          setStudents(saved.students);
          return;
        }
      }
    } catch {
      /* ignore */
    }
    // หากไม่มีข้อมูลเดิม ให้เริ่มต้นด้วยตารางว่างสำหรับห้องนี้
    setStudents([]);
  }, [availableClassrooms]);

  // 3. บันทึกข้อมูลลงใน Storage แยกตาม classId อัตโนมัติ (ไม่แตะต้อง storage เก่า)
  useEffect(() => {
    if (!selectedClassId) return;
    try {
      localStorage.setItem(
        getStorageKey(selectedClassId),
        JSON.stringify({
          classId: selectedClassId,
          classroomName,
          academicTerm,
          students,
        })
      );
    } catch {
      /* ignore */
    }
  }, [selectedClassId, classroomName, academicTerm, students]);

  // คำนวณ BMI เฉพาะค่าน้ำหนักและส่วนสูงที่เป็นตัวเลข finite และมากกว่า 0
  const calculateBmi = (
    weightKg: number | string | null | undefined,
    heightCm: number | string | null | undefined
  ): number | null => {
    if (weightKg === "" || heightCm === "" || weightKg == null || heightCm == null) {
      return null;
    }
    const w = typeof weightKg === "number" ? weightKg : parseFloat(String(weightKg));
    const h = typeof heightCm === "number" ? heightCm : parseFloat(String(heightCm));

    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      return null;
    }
    const heightM = h / 100;
    const denominator = heightM * heightM;
    if (!Number.isFinite(denominator) || denominator <= 0) {
      return null;
    }
    const val = w / denominator;
    if (!Number.isFinite(val) || val <= 0) {
      return null;
    }
    return Number(val.toFixed(1));
  };

  // ระงับการแปลผลโภชนาการจากสูตรประมาณ (P2-9A)
  const interpretStatus = (bmi: number | null) => {
    if (bmi === null) {
      return {
        label: "—",
        color: "text-slate-400 bg-slate-100",
        tip: "—",
      };
    }
    return {
      label: "ยังไม่ประเมิน — รอเกณฑ์อ้างอิงอายุและเพศ",
      color: "text-amber-800 bg-amber-50 border border-amber-200/70",
      tip: "รอเกณฑ์อ้างอิงการเจริญเติบโตตามอายุและเพศ",
    };
  };

  // เพิ่มแถวนักเรียนใหม่: ปล่อยให้ช่องอายุ เพศ น้ำหนัก ส่วนสูงว่าง
  const handleAddStudent = () => {
    const nextNum = students.length > 0 ? Math.max(...students.map((s) => Number(s.studentNumber) || 0)) + 1 : 1;
    const customId = `custom-${Date.now()}-${nextNum}`;
    setStudents((prev) => [
      ...prev,
      {
        id: customId,
        name: "",
        studentNumber: nextNum,
        gender: "",
        ageYears: "",
        weightKg: "",
        heightCm: "",
      },
    ]);
  };

  const handleDeleteStudent = (id: string | number) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateStudent = (id: string | number, field: keyof StudentBmiRecord, value: any) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  // ดึงรายชื่อจาก GET /api/classroom/students?classId=...
  const handleImportFromClassroom = async () => {
    if (!selectedClassId) {
      setImportFeedback({
        type: "warning",
        message: "กรุณาเลือกห้องเรียนก่อนนำเข้ารายชื่อนักเรียน",
      });
      return;
    }

    if (isLoading) return; // ป้องกันการกดซ้ำ
    setIsLoading(true);
    setImportFeedback(null);

    try {
      const res = await fetch(`/api/classroom/students?classId=${encodeURIComponent(selectedClassId)}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) {
        throw new Error(json.error || "รูปแบบข้อมูลที่ได้รับไม่ถูกต้อง");
      }

      const roomStudents: Array<{ id: string | number; name: string; number?: number }> = json.data;

      if (roomStudents.length === 0) {
        setImportFeedback({
          type: "warning",
          message: `ห้องเรียน ${classroomName || selectedClassId} ยังไม่มีรายชื่อนักเรียนในระบบ`,
        });
        // โหลดข้อมูลห้องว่าง ต้องไม่ล้างข้อมูลเดิม
        return;
      }

      setStudents((prev) => {
        const existingMap = new Map<string, StudentBmiRecord>(
          prev.map((s) => [String(s.id), s])
        );

        const merged: StudentBmiRecord[] = [];

        for (const stu of roomStudents) {
          const sid = String(stu.id);
          const existing = existingMap.get(sid);

          if (existing) {
            // รักษาค่าเดิมที่ครูกรอกไว้ด้วย student ID
            merged.push({
              ...existing,
              name: stu.name || existing.name,
              studentNumber: stu.number ?? existing.studentNumber,
            });
            existingMap.delete(sid);
          } else {
            // นักเรียนใหม่: ช่องอายุ เพศ น้ำหนัก ส่วนสูงว่างทั้งหมด ห้ามเดาเพศ ห้ามเติมอายุ 10 หรือตัวเลขจำลอง
            merged.push({
              id: sid,
              name: stu.name,
              studentNumber: stu.number ?? (merged.length + 1),
              gender: "",
              ageYears: "",
              weightKg: "",
              heightCm: "",
            });
          }
        }

        // คงแถวที่ครูเพิ่มด้วยตนเองไว้ (custom-*)
        for (const [_, customStu] of existingMap) {
          if (String(customStu.id).startsWith("custom-")) {
            merged.push(customStu);
          }
        }

        return merged;
      });

      setImportFeedback({
        type: "success",
        message: `นำเข้ารายชื่อนักเรียนสำเร็จ (${roomStudents.length} คน) รักษาข้อมูลเดิมที่กรอกไว้เรียบร้อย`,
      });
    } catch (err: any) {
      console.error("Failed to import students:", err);
      // หากโหลดล้มเหลว ต้องไม่ล้างข้อมูลเดิม
      setImportFeedback({
        type: "error",
        message: `โหลดข้อมูลนักเรียนล้มเหลว: ${err?.message || "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้"} (ข้อมูลเดิมยังคงอยู่)`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // ส่งออก CSV ที่รองรับค่าว่าง
  const handleExportExcel = () => {
    const header = [
      "เลขที่",
      "รหัสประจำตัว",
      "ชื่อ-นามสกุล",
      "เพศ",
      "อายุ (ปี)",
      "น้ำหนัก (กก.)",
      "ส่วนสูง (ซม.)",
      "ค่า BMI",
      "ผลการประเมิน",
      "คำแนะนำ",
    ];
    const rows = studentStats.map((s) =>
      [
        s.studentNumber || "—",
        `"${String(s.id).replace(/"/g, '""')}"`,
        `"${s.name.replace(/"/g, '""')}"`,
        s.gender === "female" ? "หญิง" : s.gender === "male" ? "ชาย" : "—",
        s.ageYears !== "" && s.ageYears != null ? s.ageYears : "—",
        s.weightKg !== "" && s.weightKg != null ? s.weightKg : "—",
        s.heightCm !== "" && s.heightCm != null ? s.heightCm : "—",
        s.bmi !== null ? s.bmi.toFixed(1) : "—",
        `"${s.interp.label.replace(/"/g, '""')}"`,
        `"${s.interp.tip.replace(/"/g, '""')}"`,
      ].join(",")
    );
    const csvContent = "\ufeff" + [header.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `BMI_Record_${selectedClassId || "class"}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // คำนวณสถานะของแต่ละแถว
  const studentStats = students.map((s) => {
    const bmi = calculateBmi(s.weightKg, s.heightCm);
    const interp = interpretStatus(bmi);
    return { ...s, bmi, interp };
  });

  const validBmiCount = studentStats.filter((s) => s.bmi !== null).length;
  const incompleteCount = students.length - validBmiCount;

  return (
    <div className="min-h-screen bg-mesh-teacher p-4 pt-16 sm:p-6 lg:p-10 lg:pt-8 text-slate-800">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-white px-4 py-2 text-xs font-black text-amber-900 shadow-soft-sm transition hover:bg-amber-50 btn-3d"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>กลับหน้าแดชบอร์ด</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportFromClassroom}
              disabled={isLoading}
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2 text-xs font-black shadow-soft-sm transition cursor-pointer ${
                isLoading
                  ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                  : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
              }`}
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              ) : (
                <Users className="h-4 w-4 text-teal-600" />
              )}
              <span>{isLoading ? "กำลังดึงข้อมูล..." : "ดึงรายชื่อจากห้องเรียน"}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={students.length === 0}
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2 text-xs font-black shadow-soft-sm transition ${
                students.length === 0
                  ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>ส่งออก Excel (.csv)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 px-4 py-2 text-xs font-black text-white shadow-soft-sm hover:bg-amber-600 transition btn-3d cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>พิมพ์บันทึกค่า BMI นักเรียน</span>
            </button>
          </div>
        </div>

        {/* Hero Header */}
        <header className="relative overflow-hidden rounded-[2.5rem] border border-amber-200 bg-gradient-to-r from-teal-500 via-emerald-500 to-amber-500 p-6 sm:p-8 text-white shadow-soft-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-black backdrop-blur-md">
                  <Activity className="h-3.5 w-3.5 text-teal-100" /> สุขภาพนักเรียนและรูทีนสถานศึกษาขั้นพื้นฐาน
                </span>
                <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-black text-white backdrop-blur-md">
                  ครู{profile.displayName}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-balance">
                โปรแกรมตรวจวัดดัชนีมวลกาย (BMI) & การเจริญเติบโต
              </h1>
              <p className="text-xs sm:text-sm font-medium text-teal-50 leading-relaxed text-pretty">
                คำนวณดัชนีมวลกาย (BMI) พื้นฐานจากน้ำหนักและส่วนสูง สำหรับคุณครูประจำชั้นบันทึกข้อมูลสุขภาพประจำเทอม (การแปลผลโภชนาการระงับไว้เพื่อรอเกณฑ์อ้างอิงตามอายุและเพศ)
              </p>
            </div>

            <div className="relative flex flex-col items-center bg-white/20 px-5 pt-3 pb-2 rounded-3xl backdrop-blur-md border border-white/30 self-start md:self-auto shadow-inner">
              <ThemeIcon icon={Ruler} tone="sage" size="md" className="absolute -right-2 -top-2" />
              <GenderAwareTeacherImg
                pose={13}
                alt={`ครู${profile.displayName}`}
                className="h-24 w-auto object-contain drop-shadow-lg"
              />
              <span className="mt-1 text-[11px] font-black text-teal-100">
                บันทึกสุขภาพนักเรียน
              </span>
            </div>
          </div>
        </header>

        {/* Overview Stats Bar */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-slate-400">นักเรียนทั้งหมด</span>
            <div className="mt-1 text-2xl font-black text-slate-800">
              <span className="tabular-nums font-mono">{students.length}</span> คน
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              {selectedClassId ? `ห้อง ${classroomName || selectedClassId}` : "ยังไม่ได้เลือกห้อง"}
            </span>
          </div>

          <div className="rounded-3xl border border-teal-200/80 bg-white/95 p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-teal-600">คำนวณ BMI สำเร็จ</span>
            <div className="mt-1 text-2xl font-black text-teal-700">
              <span className="tabular-nums font-mono">{validBmiCount}</span> คน
            </div>
            <span className="text-[11px] font-semibold text-teal-600">
              น้ำหนักและส่วนสูงครบถ้วน
            </span>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-slate-500">ข้อมูลไม่ครบ / รอระบุ</span>
            <div className="mt-1 text-2xl font-black text-slate-700">
              <span className="tabular-nums font-mono">{incompleteCount}</span> คน
            </div>
            <span className="text-[11px] font-semibold text-slate-400">แสดงผล BMI เป็น —</span>
          </div>

          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-soft-sm">
            <span className="text-[11px] font-bold text-amber-600">สถานะการแปลผล</span>
            <div className="mt-1 text-base font-black text-amber-800 leading-tight">
              ระงับการแปลผล
            </div>
            <span className="text-[11px] font-semibold text-amber-600">รอเกณฑ์อ้างอิงอายุและเพศ</span>
          </div>
        </div>

        {/* Class Metadata & Selection */}
        <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">
                ห้องเรียนในระบบ: <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => handleClassroomChange(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 focus:border-teal-400 focus:outline-none"
              >
                <option value="">-- กรุณาเลือกห้องเรียน --</option>
                {availableClassrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.roomName} ({c.subjectName || c.gradeLevel || "ทั่วไป"})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">
                ชื่อห้องเรียน (สำหรับแสดงในเอกสาร):
              </label>
              <input
                type="text"
                value={classroomName}
                onChange={(e) => setClassroomName(e.target.value)}
                placeholder="ระบุชื่อห้องเรียน"
                className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 focus:border-teal-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">
                ภาคเรียน / ปีการศึกษา:
              </label>
              <input
                type="text"
                value={academicTerm}
                onChange={(e) => setAcademicTerm(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Feedback alerts: warning, error, success */}
          {importFeedback && (
            <div
              className={`rounded-2xl p-3 text-xs font-bold flex items-center justify-between ${
                importFeedback.type === "error"
                  ? "bg-rose-50 text-rose-800 border border-rose-200"
                  : importFeedback.type === "warning"
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {importFeedback.type === "error" && <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />}
                {importFeedback.type === "warning" && <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />}
                {importFeedback.type === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                <span>{importFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setImportFeedback(null)}
                className="text-slate-400 hover:text-slate-700 text-sm ml-2 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}
        </div>

        {/* Student Records Table */}
        <div className="overflow-hidden rounded-3xl border border-amber-200/80 bg-white shadow-soft-sm">
          <div className="p-4 sm:p-6 border-b border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-teal-600" />
              <h3 className="text-base font-black text-slate-900">
                บัญชีบันทึกการชั่งน้ำหนัก-วัดส่วนสูงประจำเทอม
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddStudent}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-teal-600 px-4 py-2 text-xs font-black text-white hover:bg-teal-700 transition btn-3d cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มนักเรียน</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-50/50 text-slate-700 border-b border-amber-100">
                <tr>
                  <th className="p-3.5 font-black w-14 text-center">เลขที่</th>
                  <th className="p-3.5 font-black min-w-[180px]">ชื่อ-นามสกุล</th>
                  <th className="p-3.5 font-black text-center w-28">เพศ</th>
                  <th className="p-3.5 font-black text-center w-24">อายุ (ปี)</th>
                  <th className="p-3.5 font-black text-center w-28">น้ำหนัก (kg)</th>
                  <th className="p-3.5 font-black text-center w-28">ส่วนสูง (cm)</th>
                  <th className="p-3.5 font-black text-center w-24">ค่า BMI</th>
                  <th className="p-3.5 font-black text-center w-48">การแปลผล</th>
                  <th className="p-3.5 font-black min-w-[180px]">คำแนะนำการส่งเสริม</th>
                  <th className="p-3.5 font-black text-center w-14">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Users className="h-8 w-8 text-slate-300" />
                        <p className="font-bold text-slate-700">ยังไม่มีรายชื่อนักเรียนในตาราง</p>
                        <p className="text-xs text-slate-400">
                          {selectedClassId
                            ? "คลิกปุ่ม 'ดึงรายชื่อจากห้องเรียน' หรือกด 'เพิ่มนักเรียน' เพื่อเริ่มบันทึกข้อมูล"
                            : "กรุณาเลือกห้องเรียนด้านบน จากนั้นคลิก 'ดึงรายชื่อจากห้องเรียน'"}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  studentStats.map((st) => (
                    <tr key={st.id} className="hover:bg-amber-50/30 transition">
                      <td className="p-3.5 text-center font-black text-slate-600">
                        <input
                          type="number"
                          value={st.studentNumber || ""}
                          onChange={(e) => handleUpdateStudent(st.id, "studentNumber", Number(e.target.value))}
                          placeholder="—"
                          className="w-10 text-center font-black font-mono tabular-nums text-xs rounded border border-transparent hover:border-slate-300 focus:border-teal-400"
                        />
                      </td>
                      <td className="p-3.5 font-bold text-slate-800">
                        <input
                          type="text"
                          value={st.name}
                          placeholder="ชื่อ-นามสกุลนักเรียน"
                          onChange={(e) => handleUpdateStudent(st.id, "name", e.target.value)}
                          className="w-full rounded border border-transparent hover:border-slate-300 focus:border-teal-400 px-1 py-0.5"
                        />
                      </td>
                      <td className="p-3.5 text-center">
                        <select
                          value={st.gender}
                          onChange={(e) => handleUpdateStudent(st.id, "gender", e.target.value as any)}
                          className="rounded-lg border border-slate-200 px-2 py-1 font-semibold text-xs text-slate-700"
                        >
                          <option value="">— ไม่ระบุ —</option>
                          <option value="male">ชาย</option>
                          <option value="female">หญิง</option>
                        </select>
                      </td>
                      <td className="p-3.5 text-center">
                        <input
                          type="number"
                          placeholder="—"
                          value={st.ageYears}
                          onChange={(e) => handleUpdateStudent(st.id, "ageYears", e.target.value === "" ? "" : Number(e.target.value))}
                          className="w-14 text-center rounded border border-slate-200 px-1 py-1 font-semibold font-mono tabular-nums text-xs"
                        />
                      </td>
                      <td className="p-3.5 text-center">
                        <input
                          type="number"
                          step="0.1"
                          placeholder="—"
                          value={st.weightKg}
                          onChange={(e) => handleUpdateStudent(st.id, "weightKg", e.target.value === "" ? "" : Number(e.target.value))}
                          className="w-16 text-center rounded border border-slate-200 px-1 py-1 font-black font-mono tabular-nums text-xs"
                        />
                      </td>
                      <td className="p-3.5 text-center">
                        <input
                          type="number"
                          step="0.5"
                          placeholder="—"
                          value={st.heightCm}
                          onChange={(e) => handleUpdateStudent(st.id, "heightCm", e.target.value === "" ? "" : Number(e.target.value))}
                          className="w-16 text-center rounded border border-slate-200 px-1 py-1 font-black font-mono tabular-nums text-xs"
                        />
                      </td>
                      <td className="p-3.5 text-center font-mono font-black tabular-nums text-sm text-slate-800">
                        {st.bmi !== null ? st.bmi.toFixed(1) : "—"}
                      </td>
                      <td className="p-3.5 text-center">
                        <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-black ${st.interp.color}`}>
                          {st.interp.label}
                        </span>
                      </td>
                      <td className="p-3.5 text-xs text-slate-500 font-medium">
                        {st.interp.tip}
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(st.id)}
                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                          title="ลบแถวนี้"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
