"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  X,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Share2,
  ExternalLink,
  Copy,
  Check,
  Search,
  Phone,
  User,
  Image as ImageIcon,
  AlertCircle,
  FileText,
  RotateCcw,
  Trash2,
  Send,
  Eye,
} from "lucide-react";
import { sound } from "@/lib/sound";
import {
  type ClassroomLeaveRequest,
  type LeaveStatus,
  type LeaveKind,
  getLeaveRequests,
  updateLeaveRequestStatus,
  deleteLeaveRequest,
  subscribeToLeaveSync,
  formatThaiDate,
  formatLeaveKind,
  formatLeaveTextForLine,
} from "@/lib/classroom-leave";

export interface ClassroomLeaveReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  classId?: string;
  className?: string;
  teacherName?: string;
  students?: Array<{ id: string; name: string; number?: number; avatar?: string }>;
  onApproveLeave?: (leave: ClassroomLeaveRequest) => void;
  onRejectLeave?: (leave: ClassroomLeaveRequest, note?: string) => void;
}

export function ClassroomLeaveReviewModal({
  isOpen,
  onClose,
  classId = "demo-room-1",
  className = "ชั้น ป.5/1",
  teacherName = "คุณครูสายฝน",
  students = [],
  onApproveLeave,
  onRejectLeave,
}: ClassroomLeaveReviewModalProps) {
  const [leaves, setLeaves] = useState<ClassroomLeaveRequest[]>([]);
  const [activeTab, setActiveTab] = useState<LeaveStatus | "all">("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedLineId, setCopiedLineId] = useState<string | null>(null);
  const [rejectingLeaveId, setRejectingLeaveId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  // ซิงก์รายชื่อนักเรียนของห้องนี้ลง localStorage เพื่อให้หน้า /leave ดึงไปแสดงใน Dropdown ได้ตรง 100%
  useEffect(() => {
    if (students && students.length > 0 && classId) {
      try {
        localStorage.setItem(`classroom_roster_${classId}`, JSON.stringify(students));
      } catch {
        /* ignore */
      }
    }
  }, [classId, students]);

  // ลิงก์หน้าเว็บส่งใบลาแบบ Dynamic ตามห้องและคุณครูปัจจุบัน
  const leavePageUrl = useMemo(() => {
    const params = new URLSearchParams({
      classId,
      className,
      teacher: teacherName,
    });
    return `/leave?${params.toString()}`;
  }, [classId, className, teacherName]);

  // โหลดรายการใบลา
  const loadLeaves = useCallback(() => {
    const list = getLeaveRequests(classId);
    setLeaves(list);
  }, [classId]);

  useEffect(() => {
    if (!isOpen) return;
    loadLeaves();

    // ฟัง Real-time sync เมื่อผู้ปกครองส่งใบลาผ่านหน้า /leave
    const unsubscribe = subscribeToLeaveSync((payload) => {
      loadLeaves();
      if (payload.type === "UPDATE" && payload.leave?.status === "pending") {
        sound.playPop();
      }
    });

    return () => unsubscribe();
  }, [isOpen, loadLeaves]);

  // สรุปยอด
  const counts = useMemo(() => {
    return {
      all: leaves.length,
      pending: leaves.filter((l) => l.status === "pending").length,
      approved: leaves.filter((l) => l.status === "approved").length,
      rejected: leaves.filter((l) => l.status === "rejected").length,
    };
  }, [leaves]);

  // กรองรายการ
  const filteredLeaves = useMemo(() => {
    return leaves.filter((req) => {
      const matchTab = activeTab === "all" || req.status === activeTab;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        req.studentName.toLowerCase().includes(q) ||
        (req.parentName && req.parentName.toLowerCase().includes(q)) ||
        req.reason.toLowerCase().includes(q);
      return matchTab && matchQuery;
    });
  }, [leaves, activeTab, searchQuery]);

  if (!isOpen) return null;

  // คัดลอกลิงก์ส่งใบลาให้ผู้ปกครอง
  const handleCopyLeaveLink = () => {
    if (typeof window === "undefined") return;
    const origin = window.location.origin;
    const url = `${origin}${leavePageUrl}`;
    navigator.clipboard.writeText(url).then(() => {
      sound.playPop();
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    });
  };

  // คัดลอกข้อความ LINE ของแต่ละใบลา
  const handleCopyLineText = (req: ClassroomLeaveRequest) => {
    if (typeof window === "undefined") return;
    const origin = window.location.origin;
    const shareUrl = `${origin}/leave?leaveId=${req.id}`;
    const text = formatLeaveTextForLine(req, shareUrl);
    navigator.clipboard.writeText(text).then(() => {
      sound.playPop();
      setCopiedLineId(req.id);
      setTimeout(() => setCopiedLineId(null), 2500);
    });
  };

  // อนุมัติใบลา
  const handleApprove = (req: ClassroomLeaveRequest) => {
    sound.playStarChime();
    const updated = updateLeaveRequestStatus(req.id, "approved");
    if (updated) {
      loadLeaves();
      onApproveLeave?.(updated);
    }
  };

  // ปฏิเสธใบลา
  const handleConfirmReject = (req: ClassroomLeaveRequest) => {
    sound.playPop();
    const updated = updateLeaveRequestStatus(req.id, "rejected", rejectNote.trim() || undefined);
    if (updated) {
      loadLeaves();
      onRejectLeave?.(updated, rejectNote.trim() || undefined);
    }
    setRejectingLeaveId(null);
    setRejectNote("");
  };

  // เปลี่ยนสถานะกลับเป็นรอตรวจสอบ
  const handleResetToPending = (req: ClassroomLeaveRequest) => {
    sound.playPop();
    updateLeaveRequestStatus(req.id, "pending");
    loadLeaves();
  };

  // ลบใบลา
  const handleDelete = (id: string) => {
    if (confirm("ต้องการลบใบลานี้ใช่หรือไม่?")) {
      sound.playPop();
      deleteLeaveRequest(id);
      loadLeaves();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-4xl max-h-[90vh] bg-[#FFFDF7] rounded-3xl border-[3px] border-[#18181B] shadow-[8px_8px_0px_#18181B] overflow-hidden">
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between px-5 py-4 border-b-[3px] border-[#18181B] bg-[#FFF8E7]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFE600] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] text-xl">
              📩
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-[#18181B]">
                  ระบบใบลาเรียนออนไลน์
                </h2>
                <span className="rounded-full bg-[#FFE600] px-2 py-0.5 text-xs font-black border border-[#18181B]">
                  {className}
                </span>
                {counts.pending > 0 && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-black text-white animate-pulse">
                    รอตรวจ {counts.pending} ใบ
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-500 mt-0.5">
                ตรวจสอบใบลาผู้ปกครอง อนุมัติปุ๊บซิงค์สถานะเข้าตารางเช็คชื่อทันที
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLeaveLink}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] px-3 py-1.5 text-xs font-black shadow-[2px_2px_0px_#18181B] transition-all cursor-pointer ${
                copiedLink
                  ? "bg-emerald-400 text-[#18181B]"
                  : "bg-white hover:bg-[#FEF08A] text-[#18181B]"
              }`}
              title="คัดลอกลิงก์ส่งใบลาไปแชร์ให้ผู้ปกครองใน LINE กลุ่ม"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLink ? "คัดลอกลิงก์แล้ว!" : "ลิงก์ส่งใบลา (LINE)"}</span>
            </button>

            <a
              href={leavePageUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B]"
              title="เปิดหน้าเว็บส่งใบลาในแท็บใหม่"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                onClose();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-rose-100 text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-all cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ─── Search & Tab Filters ─── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 px-5 py-3 border-b-[2px] border-[#18181B] bg-white">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("pending");
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all cursor-pointer ${
                activeTab === "pending"
                  ? "bg-[#FFE600] text-[#18181B] border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                  : "text-slate-600 hover:bg-slate-100 border border-transparent"
              }`}
            >
              <span>⏳ รอตรวจสอบ</span>
              <span className="rounded-full bg-rose-500 text-white px-1.5 py-0.2 text-[10px] font-black">
                {counts.pending}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("approved");
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all cursor-pointer ${
                activeTab === "approved"
                  ? "bg-emerald-500 text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                  : "text-slate-600 hover:bg-slate-100 border border-transparent"
              }`}
            >
              <span>✓ อนุมัติแล้ว</span>
              <span className="rounded-full bg-white text-emerald-800 px-1.5 py-0.2 text-[10px] font-black">
                {counts.approved}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("rejected");
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all cursor-pointer ${
                activeTab === "rejected"
                  ? "bg-rose-500 text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                  : "text-slate-600 hover:bg-slate-100 border border-transparent"
              }`}
            >
              <span>✕ ไม่อนุมัติ</span>
              <span className="rounded-full bg-white text-rose-800 px-1.5 py-0.2 text-[10px] font-black">
                {counts.rejected}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("all");
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all cursor-pointer ${
                activeTab === "all"
                  ? "bg-slate-900 text-white border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                  : "text-slate-600 hover:bg-slate-100 border border-transparent"
              }`}
            >
              <span>📋 ทั้งหมด</span>
              <span className="rounded-full bg-white text-slate-800 px-1.5 py-0.2 text-[10px] font-black">
                {counts.all}
              </span>
            </button>
          </div>

          {/* Search box */}
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อนักเรียน / ผู้ปกครอง..."
              className="w-full pl-9 pr-3 py-1.5 text-xs font-bold bg-[#F8FAFC] border-[2px] border-[#18181B] rounded-xl focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* ─── Body List ─── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {filteredLeaves.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#FFFDF7] border-[2.5px] border-[#18181B] shadow-[3px_3px_0px_#18181B] text-3xl mb-3">
                📭
              </div>
              <h3 className="text-base font-black text-[#18181B]">
                {activeTab === "pending"
                  ? "ไม่มีใบลาที่รอตรวจสอบในขณะนี้"
                  : "ไม่พบข้อมูลใบลา"}
              </h3>
              <p className="text-xs font-bold text-slate-500 mt-1 max-w-sm">
                เมื่อผู้ปกครองส่งใบลาผ่านลิงก์ของห้องเรียน รายการจะปรากฏที่นี่แบบเรียลไทม์
              </p>
              <button
                type="button"
                onClick={handleCopyLeaveLink}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-[#FFE600] hover:bg-[#FFD700] px-3.5 py-2 text-xs font-black text-[#18181B] shadow-[2.5px_2.5px_0px_#18181B] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>คัดลอกลิงก์ส่งใบลาให้ผู้ปกครอง</span>
              </button>
            </div>
          ) : (
            filteredLeaves.map((req) => {
              const isPending = req.status === "pending";
              const isApproved = req.status === "approved";
              const isRejected = req.status === "rejected";
              const isSick = req.kind === "sick";

              return (
                <div
                  key={req.id}
                  className={`relative rounded-2xl border-[2.5px] border-[#18181B] p-4 sm:p-5 transition-all shadow-[4px_4px_0px_#18181B] ${
                    isPending
                      ? "bg-amber-50/70 hover:bg-amber-50"
                      : isApproved
                      ? "bg-emerald-50/50"
                      : "bg-rose-50/50 opacity-80"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    {/* ข้อมูลนักเรียน & ประเภทการลา */}
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] text-2xl ${
                          isSick ? "bg-amber-100" : "bg-sky-100"
                        }`}
                      >
                        {isSick ? "🤒" : "💼"}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-black text-[#18181B]">
                            {req.studentName}
                          </h4>
                          {req.studentNumber && (
                            <span className="rounded-lg bg-white border border-[#18181B] px-1.5 py-0.5 text-xs font-black text-[#18181B]">
                              เลขที่ {req.studentNumber}
                            </span>
                          )}
                          <span
                            className={`rounded-lg px-2 py-0.5 text-xs font-black border border-[#18181B] ${
                              isSick
                                ? "bg-amber-300 text-amber-950"
                                : "bg-sky-300 text-sky-950"
                            }`}
                          >
                            {formatLeaveKind(req.kind)}
                          </span>

                          {/* Status Badge */}
                          {isPending && (
                            <span className="rounded-lg bg-amber-400 text-amber-950 px-2 py-0.5 text-xs font-black border border-[#18181B]">
                              ⏳ รอตรวจสอบ
                            </span>
                          )}
                          {isApproved && (
                            <span className="rounded-lg bg-emerald-500 text-white px-2 py-0.5 text-xs font-black border border-[#18181B]">
                              ✓ อนุมัติแล้ว
                            </span>
                          )}
                          {isRejected && (
                            <span className="rounded-lg bg-rose-500 text-white px-2 py-0.5 text-xs font-black border border-[#18181B]">
                              ✕ ไม่อนุมัติ
                            </span>
                          )}
                        </div>

                        {/* วันที่และจำนวนวัน */}
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mt-1.5">
                          <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                          <span>
                            {req.startDate === req.endDate
                              ? `${formatThaiDate(req.startDate)} (1 วันเรียน)`
                              : `${formatThaiDate(req.startDate)} ถึง ${formatThaiDate(req.endDate)} (${req.schoolDays} วันเรียน)`}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* วันที่ส่งเรื่อง */}
                    <div className="text-left sm:text-right text-[11px] font-bold text-slate-500">
                      <span>ส่งเมื่อ {new Date(req.createdAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.</span>
                    </div>
                  </div>

                  {/* เหตุผลการลา */}
                  <div className="mt-3 rounded-xl bg-white/90 border-[1.5px] border-[#18181B] p-3 text-xs text-[#18181B]">
                    <span className="font-black text-slate-600 block mb-1">เหตุผลการลา:</span>
                    <p className="font-bold leading-relaxed whitespace-pre-wrap">{req.reason}</p>
                    {req.reviewerNote && (
                      <div className="mt-2 pt-2 border-t border-dashed border-slate-300 text-rose-700 font-bold">
                        หมายเหตุจากครู: {req.reviewerNote}
                      </div>
                    )}
                  </div>

                  {/* รูปถ่ายหลักฐานแนบ (ใบรับรองแพทย์ / รูปถ่าย) */}
                  {req.evidencePhotos && req.evidencePhotos.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[11px] font-black text-slate-600 mb-1.5 flex items-center gap-1">
                        <ImageIcon className="h-3.5 w-3.5 text-indigo-600" />
                        <span>หลักฐานแนบ ({req.evidencePhotos.length} รูป):</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {req.evidencePhotos.map((photo, pIdx) => (
                          <button
                            key={pIdx}
                            type="button"
                            onClick={() => setSelectedPhoto(photo)}
                            className="group relative h-16 w-16 overflow-hidden rounded-xl border-[2px] border-[#18181B] shadow-[2px_2px_0px_#18181B] bg-slate-100 cursor-pointer"
                          >
                            <img
                              src={photo}
                              alt="หลักฐาน"
                              className="h-full w-full object-cover transition-transform group-hover:scale-110"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                              <Eye className="h-4 w-4" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ผู้ปกครองผู้แจ้ง */}
                  {(req.parentName || req.parentPhone) && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
                      {req.parentName && (
                        <div className="flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-500" />
                          <span>ผู้แจ้ง: {req.parentName}</span>
                        </div>
                      )}
                      {req.parentPhone && (
                        <a
                          href={`tel:${req.parentPhone}`}
                          className="flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>{req.parentPhone}</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="mt-4 pt-3 border-t-[1.5px] border-slate-300 flex flex-wrap items-center justify-between gap-2">
                    {/* Left: Tools like copy LINE text */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyLineText(req)}
                        className="inline-flex items-center gap-1 rounded-xl border-[1.5px] border-[#18181B] bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-black text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] cursor-pointer"
                        title="คัดลอกข้อความสรุปเพื่อส่งตอบกลับใน LINE"
                      >
                        {copiedLineId === req.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-slate-600" />
                        )}
                        <span>{copiedLineId === req.id ? "คัดลอกแล้ว" : "คัดลอกข้อความ LINE"}</span>
                      </button>

                      <a
                        href={`/leave?leaveId=${req.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border-[1.5px] border-[#18181B] bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-black text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                        title="ดูใบลาและพิมพ์ฉบับเต็ม"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-600" />
                        <span>เปิดใบลา</span>
                      </a>
                    </div>

                    {/* Right: Approval Actions */}
                    <div className="flex items-center gap-2">
                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingLeaveId(req.id);
                              setRejectNote("");
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-rose-100 px-3 py-1.5 text-xs font-black text-rose-700 shadow-[2px_2px_0px_#18181B] cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>ไม่อนุมัติ</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleApprove(req)}
                            className="inline-flex items-center gap-1.5 rounded-xl border-[2px] border-[#18181B] bg-emerald-500 hover:bg-emerald-600 px-4 py-1.5 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition-transform active:scale-95 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>อนุมัติใบลา</span>
                          </button>
                        </>
                      )}

                      {!isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResetToPending(req)}
                            className="inline-flex items-center gap-1 rounded-xl border-[1.5px] border-[#18181B] bg-white hover:bg-amber-100 px-2.5 py-1.5 text-xs font-black text-amber-900 shadow-[1.5px_1.5px_0px_#18181B] cursor-pointer"
                            title="นำกลับมารอการตรวจสอบใหม่"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>ตรวจใหม่</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(req.id)}
                            className="p-1.5 rounded-xl border-[1.5px] border-[#18181B] bg-white hover:bg-rose-100 text-rose-700 shadow-[1.5px_1.5px_0px_#18181B] cursor-pointer"
                            title="ลบใบลานี้"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Reject Note Dialog Inline */}
                  {rejectingLeaveId === req.id && (
                    <div className="mt-3 pt-3 border-t-[2px] border-dashed border-rose-300 bg-rose-50/90 -mx-4 -mb-4 p-4 rounded-b-2xl animate-in fade-in">
                      <p className="text-xs font-black text-rose-900 mb-1.5">
                        ระบุเหตุผลที่ไม่อนุมัติ (จะแจ้งให้ผู้ปกครองทราบ):
                      </p>
                      <input
                        type="text"
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="เช่น เอกสารหลักฐานไม่ครบถ้วน หรือมีสอบเก็บคะแนนสำคัญ"
                        className="w-full px-3 py-2 text-xs font-bold bg-white border-[2px] border-[#18181B] rounded-xl focus:outline-none mb-2"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectingLeaveId(null)}
                          className="px-3 py-1 text-xs font-black text-slate-600 hover:bg-white rounded-lg cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmReject(req)}
                          className="px-3 py-1 text-xs font-black text-white bg-rose-600 hover:bg-rose-700 rounded-lg border border-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] cursor-pointer"
                        >
                          ยืนยันไม่อนุมัติ
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* ─── Footer ─── */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t-[3px] border-[#18181B] bg-[#FFF8E7]">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <span>💡 เมื่อครูกดอนุมัติ ระบบจะลงสถานะ &quot;ลา&quot; ในตารางเช็คชื่อและสมุด ปพ.5 ให้อัตโนมัติ</span>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onClose();
            }}
            className="rounded-xl border-[2px] border-[#18181B] bg-white hover:bg-slate-100 px-4 py-1.5 text-xs font-black text-[#18181B] shadow-[2px_2px_0px_#18181B] cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>

      {/* ─── Photo Lightbox Modal ─── */}
      {selectedPhoto && (
        <div
          onClick={() => setSelectedPhoto(null)}
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in cursor-zoom-out"
        >
          <div className="relative max-w-2xl max-h-[85vh] bg-white rounded-3xl border-[3px] border-[#18181B] p-2 overflow-hidden shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedPhoto(null)}
              className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={selectedPhoto}
              alt="หลักฐานฉบับเต็ม"
              className="max-h-[80vh] w-auto object-contain rounded-2xl mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
}
