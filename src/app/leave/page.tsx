"use client";

import React, { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  Clock,
  FileText,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Copy,
  Share2,
  Download,
  ArrowLeft,
  Sparkles,
  User,
  Phone,
  Briefcase,
  Thermometer,
  ShieldCheck,
  Check,
  Printer,
  ChevronRight,
  School,
  ExternalLink,
} from "lucide-react";
import confetti from "canvas-confetti";
import {
  ClassroomLeaveRequest,
  LeaveKind,
  calculateSchoolDays,
  formatThaiDate,
  formatLeaveKind,
  formatLeaveTextForLine,
  getLeaveRequests,
  getLeaveRequestById,
  fetchLeaveRequestByIdFromServer,
  compressLeaveEvidenceImage,
  saveLeaveRequest,
} from "@/lib/classroom-leave";
import { getStoredDemoStudents, getStoredDemoClassrooms } from "@/lib/demo-classroom-data";
import { getStoredTeacherProfile } from "@/lib/teacher-profile";

function LeavePageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const classIdParam = searchParams.get("classId") || "demo-room-1";
  const classNameParam = searchParams.get("className");
  const teacherParam = searchParams.get("teacher");
  const leaveIdParam = searchParams.get("leaveId");

  // Dynamic Class Name Resolution
  const resolvedClassName = useMemo(() => {
    if (classNameParam && classNameParam.trim()) {
      const trimmed = classNameParam.trim();
      return trimmed.startsWith("ชั้น ") ? trimmed : `ชั้น ${trimmed}`;
    }
    const classrooms = getStoredDemoClassrooms();
    const found = classrooms.find((c) => c.id === classIdParam);
    if (found?.roomName) {
      return found.roomName.startsWith("ชั้น ") ? found.roomName : `ชั้น ${found.roomName}`;
    }
    if (classIdParam === "demo-room-1" || classIdParam === "class-demo-1") {
      return "ชั้น ป.5/1";
    }
    return "ห้องเรียนประจำชั้น";
  }, [classNameParam, classIdParam]);

  // Dynamic Teacher Name Resolution
  const resolvedTeacherName = useMemo(() => {
    if (teacherParam && teacherParam.trim()) {
      return teacherParam.trim();
    }
    const profile = getStoredTeacherProfile();
    if (profile?.fullName) return profile.fullName;
    if (profile?.displayName) {
      return profile.displayName.startsWith("ครู")
        ? profile.displayName
        : `คุณครู${profile.displayName}`;
    }
    return "คุณครูประจำชั้น";
  }, [teacherParam]);

  // Sync classroom roster from server so parents on mobile see current classroom students
  const [remoteRoster, setRemoteRoster] = useState<Array<{ id: string; name: string; number: number }> | null>(null);
  useEffect(() => {
    if (!classIdParam) return;
    fetch(`/api/classroom/rooms?classId=${encodeURIComponent(classIdParam)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.students) && data.students.length > 0) {
          setRemoteRoster(
            data.students.map((s: { id: string; name: string; number: number }, idx: number) => ({
              id: s.id || `stu-${idx + 1}`,
              name: s.name || `นักเรียนเลขที่ ${s.number || idx + 1}`,
              number: s.number ?? idx + 1,
            }))
          );
        }
      })
      .catch(() => {});
  }, [classIdParam]);

  // Load students for dropdown:
  // 0. Check remoteRoster synced from server API
  // 1. Check classroom_roster_{classIdParam} (synced from teacher screen)
  // 2. Filter getStoredDemoStudents() by classIdParam (normalizing demo-room-1 / class-demo-1)
  // 3. Fallback to all demo students
  const students = useMemo(() => {
    if (remoteRoster && remoteRoster.length > 0) {
      return remoteRoster;
    }
    if (typeof window !== "undefined") {
      try {
        const cachedRoster = localStorage.getItem(`classroom_roster_${classIdParam}`);
        if (cachedRoster) {
          const parsed = JSON.parse(cachedRoster);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((s, idx) => ({
              id: s.id || `stu-${idx + 1}`,
              name: s.name || `นักเรียนเลขที่ ${s.number || idx + 1}`,
              number: s.number ?? idx + 1,
            }));
          }
        }
      } catch {
        /* ignore */
      }
    }

    const all = getStoredDemoStudents();
    const normalizedClassId = classIdParam === "class-demo-1" ? "demo-room-1" : classIdParam;
    const filtered = all.filter((s) => s.classId === normalizedClassId);
    if (filtered.length > 0) {
      return filtered.map((s) => ({
        id: s.id,
        name: s.name,
        number: s.number,
      }));
    }

    return all.map((s) => ({
      id: s.id,
      name: s.name,
      number: s.number,
    }));
  }, [classIdParam, remoteRoster]);

  // Form State
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [customStudentName, setCustomStudentName] = useState<string>("");
  const [customStudentNumber, setCustomStudentNumber] = useState<string>("");
  const [gender, setGender] = useState<"boy" | "girl">("girl");
  const [kind, setKind] = useState<LeaveKind>("sick");

  useEffect(() => {
    if (students.length > 0) {
      const exists = students.some((s) => s.id === selectedStudentId);
      if (!exists && selectedStudentId !== "custom") {
        setSelectedStudentId(students[0].id);
      }
    }
  }, [students, selectedStudentId]);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [reason, setReason] = useState<string>("");
  const [evidencePhotos, setEvidencePhotos] = useState<string[]>([]);
  const [parentName, setParentName] = useState<string>("");
  const [parentPhone, setParentPhone] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedLeave, setSubmittedLeave] = useState<ClassroomLeaveRequest | null>(null);
  const [copiedLine, setCopiedLine] = useState<boolean>(false);

  // If URL has leaveId, display that existing leave slip (both local and cross-device server lookup)
  useEffect(() => {
    if (leaveIdParam) {
      const existing = getLeaveRequestById(leaveIdParam);
      if (existing) {
        setSubmittedLeave(existing);
      }
      fetchLeaveRequestByIdFromServer(leaveIdParam)
        .then((remoteLeave) => {
          if (remoteLeave) {
            setSubmittedLeave(remoteLeave);
          }
        })
        .catch(() => {});
    }
  }, [leaveIdParam]);

  // Sync selected student name
  const currentStudent = useMemo(() => {
    return students.find((s) => s.id === selectedStudentId);
  }, [students, selectedStudentId]);

  useEffect(() => {
    if (currentStudent) {
      setGender(currentStudent.name.includes("หญิง") || currentStudent.name.includes("พรีม") || currentStudent.name.includes("เอวา") || currentStudent.name.includes("ข้าวหอม") ? "girl" : "boy");
    }
  }, [currentStudent]);

  // Calculated school days
  const schoolDates = useMemo(() => {
    return calculateSchoolDays(startDate, endDate);
  }, [startDate, endDate]);

  // Handle Image Upload (up to 3 photos)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = 3 - evidencePhotos.length;
    const toProcess = Array.from(files).slice(0, remainingSlots);

    toProcess.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        alert("รูปภาพต้องมีขนาดไม่เกิน 5 MB");
        return;
      }
      compressLeaveEvidenceImage(file)
        .then((result) => {
          if (result) {
            setEvidencePhotos((prev) => (prev.length < 3 ? [...prev, result] : prev));
          }
        })
        .catch(() => {});
    });

    e.target.value = "";
  };

  const removePhoto = (index: number) => {
    setEvidencePhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Submit Leave Request
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      alert("กรุณากรอกเหตุผลการลา");
      return;
    }

    setIsSubmitting(true);

    const studentName = currentStudent?.name || customStudentName.trim() || "นักเรียน";
    const studentNumber = currentStudent?.number || (customStudentNumber ? parseInt(customStudentNumber, 10) : undefined);

    const newLeave: ClassroomLeaveRequest = {
      id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId: classIdParam,
      className: resolvedClassName,
      teacherName: resolvedTeacherName,
      studentId: selectedStudentId || `stu-${Date.now()}`,
      studentName,
      studentNumber,
      gender,
      kind,
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      schoolDays: schoolDates.length,
      schoolDates,
      reason: reason.trim(),
      evidencePhotos,
      parentName: parentName.trim() || undefined,
      parentPhone: parentPhone.trim() || undefined,
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    saveLeaveRequest(newLeave);

    setTimeout(() => {
      setIsSubmitting(false);
      setSubmittedLeave(newLeave);

      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#10B981", "#F59E0B", "#3B82F6"],
      });

      // Update URL without refresh
      const url = new URL(window.location.href);
      url.searchParams.set("leaveId", newLeave.id);
      window.history.pushState({}, "", url.toString());
    }, 400);
  };

  // Copy LINE text
  const handleCopyLineText = () => {
    if (!submittedLeave) return;
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const text = formatLeaveTextForLine(submittedLeave, shareUrl);
    navigator.clipboard.writeText(text).then(() => {
      setCopiedLine(true);
      setTimeout(() => setCopiedLine(false), 2500);
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFFDF8] via-[#FAF6ED] to-[#F5EEDB] text-slate-900 pb-16 font-sans">
      {/* ─── Top Brand Header ─── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-amber-200/80 px-4 py-3 shadow-xs">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-2 shadow-xs flex items-center justify-center">
              <span className="text-xl">📩</span>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                แจ้งลาเรียนออนไลน์
              </h1>
              <p className="text-xs text-amber-700 font-bold">
                {submittedLeave
                  ? `${submittedLeave.className} · ${submittedLeave.teacherName}`
                  : `${resolvedClassName} · ${resolvedTeacherName}`}
              </p>
            </div>
          </div>

          <Link
            href={`/dashboard/classroom?classId=${encodeURIComponent(classIdParam)}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold border border-amber-200 transition"
          >
            <School className="w-3.5 h-3.5" />
            <span>เข้าห้องเรียน</span>
          </Link>
        </div>
      </header>

      {/* ─── Main Container ─── */}
      <main className="max-w-xl mx-auto px-4 pt-5">
        {submittedLeave ? (
          /* ─── View Official Leave Slip Mode ─── */
          <div className="space-y-5 animate-in fade-in duration-300">
            {/* Status Alert Banner */}
            <div
              className={`p-4 rounded-2xl border-2 flex items-center justify-between shadow-xs ${
                submittedLeave.status === "approved"
                  ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                  : submittedLeave.status === "rejected"
                  ? "bg-rose-50 border-rose-400 text-rose-950"
                  : "bg-amber-50 border-amber-400 text-amber-950"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${
                    submittedLeave.status === "approved"
                      ? "bg-emerald-500 text-white"
                      : submittedLeave.status === "rejected"
                      ? "bg-rose-500 text-white"
                      : "bg-amber-400 text-amber-950"
                  }`}
                >
                  {submittedLeave.status === "approved"
                    ? "✓"
                    : submittedLeave.status === "rejected"
                    ? "✕"
                    : "⏳"}
                </div>
                <div>
                  <h2 className="font-black text-sm sm:text-base">
                    {submittedLeave.status === "approved"
                      ? "คุณครูอนุมัติใบลาเรียบร้อยแล้ว"
                      : submittedLeave.status === "rejected"
                      ? "คุณครูไม่อนุมัติ / ยกเลิกใบลา"
                      : "ส่งใบลาถึงคุณครูแล้ว (รอคุณครูตรวจสอบ)"}
                  </h2>
                  <p className="text-xs opacity-80">
                    {submittedLeave.status === "approved"
                      ? "ระบบลงสถานะ \"ลา\" ในสมุดเช็คชื่อให้อัตโนมัติ"
                      : "ข้อมูลซิงค์เข้าหน้าห้องเรียนของคุณครูทันที"}
                  </p>
                </div>
              </div>
            </div>

            {/* ─── The Official Leave Slip Card (Styled for Capture / Print) ─── */}
            <article className="bg-[#FFFDF7] rounded-3xl border-[3px] border-[#261A13] p-5 sm:p-7 shadow-[4px_4px_0px_#261A13] space-y-5 relative overflow-hidden">
              {/* Slip Watermark Badge */}
              <div className="absolute top-4 right-4 pointer-events-none opacity-15">
                <div className="w-24 h-24 rounded-full border-4 border-[#261A13] flex items-center justify-center font-black text-xs rotate-[-15deg]">
                  CLASS+ LEAVE
                </div>
              </div>

              {/* Header Slip */}
              <div className="border-b-2 border-dashed border-amber-300 pb-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">
                    ใบขออนุญาตลาเรียน
                  </span>
                  <h3 className="text-xl font-black text-[#261A13] mt-1">
                    {submittedLeave.className}
                  </h3>
                  <p className="text-xs text-slate-500">
                    เรียน {submittedLeave.teacherName}
                  </p>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-block px-3 py-1 rounded-xl text-xs font-black border-2 ${
                      submittedLeave.kind === "sick"
                        ? "bg-rose-100 text-rose-800 border-rose-300"
                        : "bg-blue-100 text-blue-800 border-blue-300"
                    }`}
                  >
                    {submittedLeave.kind === "sick" ? "🤒 ลาป่วย" : "💼 ลากิจ"}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {formatThaiDate(submittedLeave.createdAt.slice(0, 10))}
                  </p>
                </div>
              </div>

              {/* Student Details Grid */}
              <div className="bg-[#FFF9EA] rounded-2xl border-2 border-amber-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-bold">ชื่อนักเรียน:</span>
                  <span className="text-sm font-black text-[#261A13]">
                    {submittedLeave.studentName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-bold">เลขที่ / ชั้น:</span>
                  <span className="text-xs font-bold text-slate-800">
                    เลขที่ {submittedLeave.studentNumber ?? "–"} · {submittedLeave.className}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-bold">ระยะเวลาที่ขอลา:</span>
                  <span className="text-xs font-black text-amber-900">
                    {submittedLeave.startDate === submittedLeave.endDate
                      ? `${formatThaiDate(submittedLeave.startDate)} (1 วัน)`
                      : `${formatThaiDate(submittedLeave.startDate)} – ${formatThaiDate(submittedLeave.endDate)} (${submittedLeave.schoolDays} วันเรียน)`}
                  </span>
                </div>
              </div>

              {/* Reason */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  เหตุผลการลา:
                </h4>
                <p className="text-sm text-slate-800 bg-white p-3.5 rounded-xl border border-amber-200 leading-relaxed font-medium">
                  {submittedLeave.reason}
                </p>
              </div>

              {/* Evidence Photos */}
              {submittedLeave.evidencePhotos && submittedLeave.evidencePhotos.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    หลักฐานแนบ ({submittedLeave.evidencePhotos.length} รูป):
                  </h4>
                  <div className="grid grid-cols-3 gap-2">
                    {submittedLeave.evidencePhotos.map((photo, idx) => (
                      <a
                        key={idx}
                        href={photo}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative aspect-square rounded-xl overflow-hidden border-2 border-amber-200 hover:border-amber-400 shadow-xs block"
                      >
                        <img
                          src={photo}
                          alt={`หลักฐาน ${idx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-bold transition">
                          ขยาย 🔍
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Parent Info Footer */}
              {submittedLeave.parentName && (
                <div className="pt-2 border-t border-dashed border-amber-200 flex items-center justify-between text-xs text-slate-500">
                  <span>ผู้แจ้ง: {submittedLeave.parentName}</span>
                  {submittedLeave.parentPhone && <span>โทร: {submittedLeave.parentPhone}</span>}
                </div>
              )}
            </article>

            {/* Quick Actions (Copy to LINE & Share) */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleCopyLineText}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#06C755] hover:bg-[#05b34c] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition active:scale-98"
              >
                {copiedLine ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                <span>{copiedLine ? "คัดลอกข้อความแล้ว! ส่งลง LINE ได้เลย" : "คัดลอกข้อความส่ง LINE คุณครู 💬"}</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-3 px-3 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm border-2 border-slate-200 flex items-center justify-center gap-1.5 shadow-2xs transition"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                  <span>พิมพ์ / บันทึกรูป</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSubmittedLeave(null);
                    setReason("");
                    setEvidencePhotos([]);
                    const url = new URL(window.location.href);
                    url.searchParams.delete("leaveId");
                    window.history.pushState({}, "", url.toString());
                  }}
                  className="py-3 px-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-xs sm:text-sm border border-amber-300 flex items-center justify-center gap-1.5 transition"
                >
                  <span>+ เขียนใบลาใหม่</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ─── Submission Form Mode ─── */
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Intro Card */}
            <div className="bg-[#FFFDF7] rounded-3xl border-2 border-amber-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-xl bg-amber-100 text-amber-800">
                  <Sparkles className="w-4 h-4" />
                </span>
                <h2 className="font-black text-base text-slate-900">
                  กรอกข้อมูลขออนุญาตลาเรียน
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                กรอกข้อมูลการลาและแนบหลักฐาน (ถ้ามี) ระบบจะส่งตรงถึงคุณครูประจำชั้นทันที เพื่อลงสถานะในสมุดเช็คชื่อประจำวัน
              </p>
            </div>

            {/* 1. Student Selection */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-600" />
                1. เลือกนักเรียน
              </label>

              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full py-3 px-3.5 rounded-2xl bg-slate-50 border-2 border-slate-200 font-bold text-sm text-slate-900 focus:bg-white focus:border-amber-400 focus:outline-none transition"
              >
                {students.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    เลขที่ {stu.number ?? "–"} · {stu.name}
                  </option>
                ))}
                <option value="custom">✏️ พิมพ์ชื่อนักเรียนเอง (กรณีไม่มีในรายการ)</option>
              </select>

              {selectedStudentId === "custom" && (
                <div className="grid grid-cols-3 gap-2 pt-2">
                  <div className="col-span-2">
                    <input
                      type="text"
                      placeholder="ชื่อ-นามสกุลนักเรียน"
                      value={customStudentName}
                      onChange={(e) => setCustomStudentName(e.target.value)}
                      required
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="เลขที่"
                      value={customStudentNumber}
                      onChange={(e) => setCustomStudentNumber(e.target.value)}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-center"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 2. Leave Kind Toggle (Sick vs Business) */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Thermometer className="w-3.5 h-3.5 text-amber-600" />
                2. ประเภทการลา
              </label>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setKind("sick")}
                  className={`py-3.5 px-4 rounded-2xl border-2 flex flex-col items-center gap-1 transition ${
                    kind === "sick"
                      ? "bg-rose-50 border-rose-500 text-rose-950 font-black shadow-xs scale-102"
                      : "bg-slate-50 border-slate-200 text-slate-600 font-bold hover:bg-slate-100"
                  }`}
                >
                  <span className="text-2xl">🤒</span>
                  <span className="text-sm">ลาป่วย (Sick)</span>
                  <span className="text-[10px] text-slate-500">มีไข้, ป่วย, รักษาตัว</span>
                </button>

                <button
                  type="button"
                  onClick={() => setKind("business")}
                  className={`py-3.5 px-4 rounded-2xl border-2 flex flex-col items-center gap-1 transition ${
                    kind === "business"
                      ? "bg-blue-50 border-blue-500 text-blue-950 font-black shadow-xs scale-102"
                      : "bg-slate-50 border-slate-200 text-slate-600 font-bold hover:bg-slate-100"
                  }`}
                >
                  <span className="text-2xl">💼</span>
                  <span className="text-sm">ลากิจ (Business)</span>
                  <span className="text-[10px] text-slate-500">ธุระจำเป็น, งานครอบครัว</span>
                </button>
              </div>
            </div>

            {/* 3. Date Selection */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                3. ระยะเวลาที่ขอลา
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    ตั้งแต่วันที่:
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (endDate < e.target.value) setEndDate(e.target.value);
                    }}
                    required
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    ถึงวันที่:
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 font-bold text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Days calculation summary */}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
                <span className="text-amber-900 font-medium">รวมวันเรียนที่ขอลา:</span>
                <span className="font-black text-amber-950 px-2 py-0.5 rounded-lg bg-amber-200/70">
                  {schoolDates.length} วันเรียน (จันทร์-ศุกร์)
                </span>
              </div>
            </div>

            {/* 4. Reason */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-600" />
                4. เหตุผลการลา
              </label>

              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="ระบุอาการป่วย หรือธุระจำเป็น เช่น มีไข้สูง 38 องศา, ไปพบแพทย์ที่โรงพยาบาล..."
                rows={3}
                required
                className="w-full p-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs sm:text-sm text-slate-800 placeholder-slate-400 font-medium focus:bg-white focus:border-amber-400 focus:outline-none resize-none leading-relaxed transition"
              />
            </div>

            {/* 5. Evidence Photo Upload */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  5. แนบรูปถ่ายหลักฐาน (ถ้ามี)
                </label>
                <span className="text-[11px] text-slate-400 font-bold">
                  {evidencePhotos.length}/3 รูป
                </span>
              </div>

              <p className="text-[11px] text-slate-500">
                สามารถแนบรูปใบรับรองแพทย์ ใบนัดตรวจ หรือภาพถ่าย (ไม่เกิน 5 MB ต่อรูป)
              </p>

              {/* Uploaded thumbnails */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {evidencePhotos.map((photo, idx) => (
                  <div key={idx} className="relative aspect-square rounded-2xl overflow-hidden border-2 border-slate-200 group">
                    <img src={photo} alt={`รูป ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs shadow-sm hover:bg-rose-700 transition"
                      title="ลบรูปนี้"
                    >
                      ✕
                    </button>
                  </div>
                ))}

                {evidencePhotos.length < 3 && (
                  <label className="aspect-square rounded-2xl border-2 border-dashed border-amber-300 hover:border-amber-400 bg-amber-50/50 hover:bg-amber-50 flex flex-col items-center justify-center gap-1 cursor-pointer transition">
                    <Upload className="w-5 h-5 text-amber-600" />
                    <span className="text-[11px] font-bold text-amber-800">+ เพิ่มรูป</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* 6. Parent Contact Info */}
            <div className="bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-amber-600" />
                6. ข้อมูลผู้ปกครองที่แจ้ง
              </label>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="ชื่อผู้ปกครอง (เช่น คุณแม่นก)"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none"
                />

                <input
                  type="tel"
                  placeholder="เบอร์โทรติดต่อ (ถ้ามี)"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white font-black text-base shadow-soft shadow-amber-500/25 hover:brightness-105 active:scale-98 transition flex items-center justify-center gap-2"
            >
              <span className="text-xl">📩</span>
              <span>{isSubmitting ? "กำลังส่งใบลา..." : "ส่งใบขออนุญาตลาเรียน"}</span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

export default function LeavePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FFFDF8]" />}>
      <LeavePageContent />
    </Suspense>
  );
}
