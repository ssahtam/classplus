"use client";

import React, { useState, useMemo } from "react";
import { sound } from "@/lib/sound";
import { AssignmentItem } from "../page";
import {
  X,
  Copy,
  Check,
  Send,
  Sparkles,
  AlertCircle,
  Users,
  MessageCircle,
  Calendar,
  Clock,
} from "lucide-react";

interface MissingWorkAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: AssignmentItem | null;
  students: Array<{ id: string; number: number; name: string; avatar: string }>;
  teacherName: string;
}

export default function MissingWorkAlertModal({
  isOpen,
  onClose,
  assignment,
  students,
  teacherName,
}: MissingWorkAlertModalProps) {
  const [templateType, setTemplateType] = useState<"friendly" | "formal" | "urgent">("friendly");
  const [copied, setCopied] = useState(false);

  // Filter missing students
  const missingStudents = useMemo(() => {
    if (!assignment) return [];
    return students.filter((st) => {
      const sub = assignment.submissions[st.id];
      return !sub || sub.status === "missing" || (sub.status !== "on_time" && sub.status !== "late");
    });
  }, [assignment, students]);

  // Generate message based on template
  const generatedMessage = useMemo(() => {
    if (!assignment) return "";
    const namesList = missingStudents
      .map((s, idx) => `${idx + 1}. ${s.name} (เลขที่ ${s.number})`)
      .join("\n");

    if (templateType === "friendly") {
      return `🌟 แจ้งเตือนงานและการบ้าน: ${assignment.title}
วิชา: ${assignment.subjectName} (${assignment.roomName})
⏰ กำหนดส่ง: ${assignment.dueDate} เวลา ${assignment.dueTime} น. (คะแนนเต็ม ${assignment.maxScore} คะแนน)

น้องๆ ที่ยังไม่ได้ส่งงาน (${missingStudents.length} คน):
${namesList}

ใครทำเสร็จแล้ว นำมาส่งครู${teacherName} ที่โต๊ะหรือส่งในระบบได้เลยนะครับ/ค่ะ รักษาสิทธิ์คะแนนเก็บกันนะลูกๆ ✌️✨`;
    }

    if (templateType === "formal") {
      return `เรียน ท่านผู้ปกครองนักเรียนชั้น ${assignment.roomName}
เรื่อง ติดตามการส่งงานมอบหมาย: ${assignment.title}
รายวิชา: ${assignment.subjectName}

ตามที่ได้มอบหมายงานให้นักเรียน โดยมีกำหนดส่งในวันที่ ${assignment.dueDate} เวลา ${assignment.dueTime} น. (คะแนนเก็บ ${assignment.maxScore} คะแนน)
จากการตรวจสอบข้อมูล ยังมีนักเรียนที่ยังไม่ได้นำส่งงาน จำนวน ${missingStudents.length} คน ดังรายชื่อต่อไปนี้:
${namesList}

จึงใคร่ขอความอนุเคราะห์ท่านผู้ปกครองช่วยติดตามให้นักเรียนนำส่งงานตามกำหนด เพื่อให้มีคะแนนเก็บครบถ้วนตามเกณฑ์การประเมิน
ขอขอบพระคุณเป็นอย่างยิ่ง
ครู${teacherName} (ครูประจำวิชา)`;
    }

    // Urgent
    return `🚨 [แจ้งเตือนครั้งสุดท้าย!] งานค้างส่งใกล้หมดเขต: ${assignment.title}
วิชา: ${assignment.subjectName} (${assignment.roomName})
⚠️ กำหนดส่งเส้นตาย: วันที่ ${assignment.dueDate} เวลา ${assignment.dueTime} น. (เต็ม ${assignment.maxScore} คะแนน)

รายชื่อนักเรียนที่ต้องรีบส่งงานด่วน (${missingStudents.length} คน):
${namesList}

*หมายเหตุ: หากพ้นกำหนดส่งนี้ ระบบจะทำการตัดคะแนนเก็บและบันทึกลงสมุด ปพ.5 กรุณาติดต่อครู${teacherName} ทันที`;
  }, [assignment, missingStudents, templateType, teacherName]);

  if (!isOpen || !assignment) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedMessage);
    sound.playPop();
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="relative flex items-center justify-between bg-gradient-to-r from-rose-600 via-rose-700 to-amber-600 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/25">
              <MessageCircle className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                  ศูนย์ติดตามงานค้างส่ง
                </span>
                <span className="text-xs font-bold text-rose-200">
                  ค้าง {missingStudents.length} จาก {students.length} คน
                </span>
              </div>
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                แจ้งเตือนงานค้างส่ง (LINE / แชทกลุ่ม)
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Missing Count Alert */}
          {missingStudents.length === 0 ? (
            <div className="rounded-2xl bg-[var(--wc-success-soft)] border border-[#C9E3D3] p-6 text-center space-y-2">
              <p className="text-4xl">🎉</p>
              <h3 className="text-base font-semibold text-[var(--wc-success)]">
                สุดยอดมาก! นักเรียนส่งงานครบทุกคนแล้ว
              </h3>
              <p className="text-xs font-medium text-[var(--wc-success)]">
                ไม่มีนักเรียนค้างส่งในชิ้นงานนี้ คุณครูพร้อมซิงค์คะแนนเข้า ปพ.5 ได้เลย
              </p>
            </div>
          ) : (
            <>
              {/* Template Style Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--wc-text-secondary)]">
                  เลือกสไตล์ข้อความสำหรับส่งใน LINE หรือแชทห้องเรียน:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplateType("friendly")}
                    className={`rounded-xl p-3 text-left border-2 transition ${
                      templateType === "friendly"
                        ? "border-[var(--wc-border)] bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] shadow-xs"
                        : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper)]"
                    }`}
                  >
                    <p className="text-xs font-semibold">😊 สไตล์เป็นกันเอง</p>
                    <p className="text-[10px] text-[var(--wc-text-muted)] mt-0.5">เน้นให้กำลังใจ เด็กๆ อ่านเข้าใจง่าย</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTemplateType("formal")}
                    className={`rounded-xl p-3 text-left border-2 transition ${
                      templateType === "formal"
                        ? "border-[var(--wc-border)] bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] shadow-xs"
                        : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper)]"
                    }`}
                  >
                    <p className="text-xs font-semibold">🏛️ สไตล์ทางการ</p>
                    <p className="text-[10px] text-[var(--wc-text-muted)] mt-0.5">สุภาพ ส่งเข้าไลน์กลุ่มผู้ปกครอง</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTemplateType("urgent")}
                    className={`rounded-xl p-3 text-left border-2 transition ${
                      templateType === "urgent"
                        ? "border-rose-500 bg-[var(--wc-danger-soft)] text-[var(--wc-danger)] shadow-xs"
                        : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper)]"
                    }`}
                  >
                    <p className="text-xs font-semibold">🚨 สไตล์เร่งด่วน</p>
                    <p className="text-[10px] text-[var(--wc-text-muted)] mt-0.5">เตือนครั้งสุดท้ายก่อนตัดรอบ</p>
                  </button>
                </div>
              </div>

              {/* Message Preview Box */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-[var(--wc-text-secondary)]">ตัวอย่างข้อความที่พร้อมคัดลอก:</span>
                  <span className="text-[10px] text-[var(--wc-text-muted)]">แก้ไขข้อความเพิ่มเติมก่อนส่งได้</span>
                </div>
                <textarea
                  readOnly
                  value={generatedMessage}
                  rows={8}
                  className="w-full rounded-2xl border border-[var(--wc-border)] bg-[var(--wc-paper)] p-4 text-xs font-medium text-[var(--wc-text-primary)] focus:outline-none focus:border-[#F3C9D0] leading-relaxed font-sans"
                />
              </div>

              {/* Missing Students Avatars Chips */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-[var(--wc-text-secondary)]">
                  รายชื่อนักเรียนที่ค้างส่ง ({missingStudents.length} คน):
                </span>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
                  {missingStudents.map((st) => (
                    <div
                      key={st.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-2.5 py-1 text-xs text-[var(--wc-danger)]"
                    >
                      <img
                        src={st.avatar}
                        alt=""
                        className="h-5 w-5 rounded-full object-cover bg-white"
                      />
                      <span className="font-semibold">#{st.number}</span>
                      <span>{st.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[var(--wc-border)] bg-[var(--wc-paper)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--wc-border)] bg-white px-4 py-2 text-xs font-bold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition"
          >
            ปิดหน้าต่าง
          </button>

          {missingStudents.length > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:from-rose-700 hover:to-amber-700 active:scale-95 btn-3d"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-300" />
                  <span>✓ คัดลอกข้อความสำเร็จแล้ว!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>คัดลอกข้อความไปวางใน LINE</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
