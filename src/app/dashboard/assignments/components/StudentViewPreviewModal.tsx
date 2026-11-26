"use client";

import React, { useState } from "react";
import { AssignmentItem } from "../page";
import {
  X,
  Smartphone,
  Star,
  CheckCircle2,
  Clock,
  Sparkles,
  Award,
  ChevronLeft,
  Bell,
  BookOpen,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { computeClassroomPin } from "@/lib/classroom-pins";
import { generateAssignmentSubmissionLink } from "@/lib/assignments-data";
import { sound } from "@/lib/sound";

interface StudentViewPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: AssignmentItem | null;
  students: Array<{ id: string; number: number; name: string; avatar: string; points: number }>;
  teacherName: string;
  roomPin?: string;
}

export default function StudentViewPreviewModal({
  isOpen,
  onClose,
  assignment,
  students,
  teacherName,
  roomPin,
}: StudentViewPreviewModalProps) {
  // Let teacher select which student's perspective to preview
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || "");
  const [copiedLink, setCopiedLink] = useState(false);

  if (!isOpen || !assignment) return null;

  const currentStudent = students.find((s) => s.id === selectedStudentId) || students[0];
  const submission = assignment.submissions[currentStudent?.id || ""] || {
    status: "missing",
    score: null,
  };

  const isSubmitted = submission.status === "on_time" || submission.status === "late";

  const effectivePin = roomPin || computeClassroomPin(assignment.roomName, assignment.classroomId);
  const directLink = generateAssignmentSubmissionLink(effectivePin, assignment.id);

  const handleCopyLink = () => {
    sound.playStar();
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(directLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleOpenLiveStudentPortal = () => {
    sound.playPop();
    if (typeof window !== "undefined") {
      window.open(directLink, "_blank");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)] flex flex-col max-h-[92vh]">
        {/* Modal Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--wc-primary-hover)]/20 text-blue-400">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold">ตัวอย่างมุมมองนักเรียน (Student Mobile View)</p>
              <p className="text-[10px] text-[var(--wc-text-muted)]">
                จำลองหน้าจอสมาร์ตโฟนที่นักเรียนและผู้ปกครองจะเห็นเมื่อเข้ามาส่งงานหรือตรวจผลคะแนน
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EED9A8] bg-[var(--wc-wash-butter)] hover:bg-[var(--wc-wash-butter)] px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-primary)] shadow-xs transition active:scale-95 cursor-pointer"
              title="คัดลอกลิงก์ส่งงานไปวางใน LINE หรือแชร์ให้นักเรียน"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--wc-text-primary)] stroke-[3]" />
                  <span>คัดลอกลิงก์แล้ว!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[var(--wc-text-primary)]" />
                  <span>คัดลอกลิงก์ส่งงาน</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenLiveStudentPortal}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--wc-border)] bg-[var(--wc-primary)] hover:bg-[var(--wc-primary-hover)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition active:scale-95 cursor-pointer"
              title="เปิดดูหน้าเว็บนักเรียนจริงในแท็บใหม่"
            >
              <ExternalLink className="h-3.5 w-3.5 text-white" />
              <span className="hidden sm:inline">เปิดหน้านักเรียนจริง</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/10 p-1.5 text-white/70 hover:bg-white/20 hover:text-white cursor-pointer ml-1"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Student Selector Switcher */}
        <div className="border-b border-[var(--wc-border)] bg-[var(--wc-paper)] p-3 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-bold text-[var(--wc-text-muted)] whitespace-nowrap">
            สลับดูผลของนักเรียน:
          </span>
          <div className="flex gap-1.5">
            {students.slice(0, 8).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStudentId(st.id)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition whitespace-nowrap ${
                  (currentStudent?.id === st.id)
                    ? "bg-[var(--wc-primary)] text-white shadow-xs"
                    : "bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)] border border-[var(--wc-border)]"
                }`}
              >
                <img src={st.avatar} alt="" className="h-4 w-4 rounded-full object-cover" />
                <span>#{st.number} {st.name.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Simulated Phone Viewport */}
        <div className="flex-1 overflow-y-auto p-6 bg-[var(--wc-paper-grain)] flex justify-center">
          <div className="w-[360px] rounded-[2.8rem] bg-white border-8 border-slate-800 shadow-2xl overflow-hidden flex flex-col min-h-[580px]">
            {/* Phone Speaker Notch */}
            <div className="bg-slate-800 h-5 flex justify-center items-center">
              <div className="w-16 h-3 bg-slate-900 rounded-b-xl" />
            </div>

            {/* Mobile Web App Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-4 text-white">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-1">
                  <BookOpen className="h-4 w-4 text-amber-300" />
                  <span>Class+ Student</span>
                </span>
                <span className="flex items-center gap-1 bg-white/20 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  <Bell className="h-3 w-3" />
                  <span>แจ้งเตือน 1</span>
                </span>
              </div>

              {/* Student Profile Quick View */}
              <div className="mt-4 flex items-center gap-3">
                <img
                  src={currentStudent.avatar}
                  alt=""
                  className="h-12 w-12 rounded-2xl border-2 border-white/50 object-cover bg-white"
                />
                <div>
                  <h3 className="text-sm font-semibold">{currentStudent.name}</h3>
                  <p className="text-[11px] text-blue-100 font-medium">
                    เลขที่ {currentStudent.number} • {assignment.roomName}
                  </p>
                  <p className="text-[10px] font-bold text-amber-300 flex items-center gap-1 mt-0.5">
                    <Star className="h-3 w-3 fill-amber-300" />
                    <span>สะสม {currentStudent.points} ดาวความดี</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Mobile Body Content */}
            <div className="p-4 space-y-3.5 flex-1 bg-[var(--wc-paper)]">
              {/* Assignment Detail Card */}
              <div className="rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-2xs space-y-2.5">
                <div className="flex items-start justify-between">
                  <span className="rounded-md bg-[var(--wc-primary-wash)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wc-primary)]">
                    {assignment.subjectName}
                  </span>
                  <span className="text-[10px] text-[var(--wc-text-muted)] font-bold">
                    กำหนด: {assignment.dueDate}
                  </span>
                </div>

                <h4 className="text-sm font-semibold text-[var(--wc-text-primary)] leading-snug">
                  {assignment.title}
                </h4>

                <p className="text-[11px] text-[var(--wc-text-muted)] leading-relaxed">
                  {assignment.description || "ส่งงานตามโจทย์ในใบงานกิจกรรม"}
                </p>

                {/* Score & Status Highlight */}
                <div className="mt-3 rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 border border-[#EED9A8] p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[var(--wc-warning)] block">
                      คะแนนที่ได้รับ
                    </span>
                    <span className="text-2xl font-semibold text-[var(--wc-warning)]">
                      {submission.score !== null ? submission.score : "รอตรวจ"}
                      <span className="text-xs text-[var(--wc-warning)] font-bold ml-1">
                        / {assignment.maxScore} คะแนน
                      </span>
                    </span>
                  </div>

                  <div>
                    {submission.status === "on_time" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-success-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--wc-success)] border border-[#C9E3D3]">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>ส่งตรงเวลา</span>
                      </span>
                    )}
                    {submission.status === "late" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-warning-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--wc-warning)] border border-[#EED9A8]">
                        <Clock className="h-3 w-3" />
                        <span>ส่งช้า</span>
                      </span>
                    )}
                    {submission.status === "missing" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-danger-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--wc-danger)] border border-[#F3C9D0]">
                        <span>✕ ยังไม่ส่ง</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Teacher's Feedback Box */}
                {submission.feedback ? (
                  <div className="rounded-xl bg-purple-50/80 border border-purple-200 p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-purple-900">
                      <span>💬 ข้อเสนอแนะจากคุณครู:</span>
                    </div>
                    <p className="text-xs text-purple-950 font-medium leading-relaxed pl-1">
                      "{submission.feedback}"
                    </p>
                    <span className="text-[9px] text-purple-600 block text-right">
                      ตรวจโดย ครู{teacherName}
                    </span>
                  </div>
                ) : (
                  <p className="text-[10px] text-[var(--wc-text-muted)] text-center italic py-1">
                    ยังไม่มีข้อเสนอแนะเพิ่มเติมจากคุณครู
                  </p>
                )}
              </div>

              {/* Verified Gradebook Badge */}
              <div className="rounded-xl bg-white border border-[var(--wc-border)] p-3 text-center space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--wc-primary)]">
                  <Award className="h-3.5 w-3.5 text-[var(--wc-primary)]" />
                  <span>บันทึกลงสมุด ปพ.5 เรียบร้อยแล้ว</span>
                </span>
                <p className="text-[10px] text-[var(--wc-text-muted)]">
                  คะแนนนี้ได้รับการคำนวณเข้าเป็นคะแนนเก็บระหว่างภาคเรียนอัตโนมัติ
                </p>
              </div>
            </div>

            {/* Mobile Bottom Navigation Bar */}
            <div className="border-t border-[var(--wc-border)] bg-white px-4 py-2 flex justify-around text-center text-[10px] text-[var(--wc-text-muted)] font-bold">
              <div className="text-[var(--wc-primary)] font-semibold">🏠 การบ้าน</div>
              <div>⭐ คะแนนสะสม</div>
              <div>📅 ตารางเรียน</div>
            </div>

            {/* Home Indicator */}
            <div className="h-4 bg-white flex justify-center items-center pb-1">
              <div className="w-24 h-1 bg-slate-300 rounded-full" />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="border-t border-[var(--wc-border)] bg-white px-6 py-3 flex flex-wrap justify-between items-center gap-3 text-xs">
          <span className="text-[var(--wc-text-secondary)] font-bold flex items-center gap-1.5">
            <span className="text-base">🔗</span>
            <span>ลิงก์ห้องเรียนเดียวจบ: นักเรียนเปิดลิงก์นี้เพื่อส่งงาน, เช็กชื่อสด, และดูผลคะแนน ปพ.5 ได้ทันที</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="rounded-xl border border-[var(--wc-border-hover)] bg-white hover:bg-[var(--wc-paper)] px-3 py-1.5 text-xs font-semibold text-[var(--wc-text-secondary)] transition cursor-pointer"
            >
              {copiedLink ? "✓ คัดลอกแล้ว" : "คัดลอกลิงก์"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-white font-semibold hover:bg-slate-800 transition cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
