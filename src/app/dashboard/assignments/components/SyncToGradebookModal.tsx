"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { sound } from "@/lib/sound";
import { useAuthUserId } from "@/lib/auth-identity";
import { launchConfetti } from "@/lib/confetti";
import {
  AssignmentItem,
  syncSingleAssignmentToPP5,
  getGradebookAssignments,
} from "@/lib/gradebook-sync";
import {
  Award,
  CheckCircle2,
  X,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Sliders,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import { GraduationCap } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

interface SyncToGradebookModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: AssignmentItem | null;
  totalStudents: number;
}

export default function SyncToGradebookModal({
  isOpen,
  onClose,
  assignment,
  totalStudents,
}: SyncToGradebookModalProps) {
  const userId = useAuthUserId();
  const [syncError, setSyncError] = useState<string | null>(null);
  const [weight, setWeight] = useState<number>(assignment?.maxScore || 10);
  const [syncedResult, setSyncedResult] = useState<{
    count: number;
    isNew: boolean;
    targetId: string;
  } | null>(null);

  // ตรวจสอบว่าชิ้นงานนี้เคยมีใน ปพ.5 แล้วหรือไม่
  const existingInfo = useMemo(() => {
    if (!assignment) return { exists: false, title: "" };
    const res = getGradebookAssignments(userId, assignment.classroomId);
    const currentPP5 = res.ok ? res.value : [];
    const found = currentPP5.find(
      (a) =>
        a.id === assignment.id ||
        a.title.trim().toLowerCase() === assignment.title.trim().toLowerCase()
    );
    return {
      exists: !!found,
      title: found?.title || "",
      weight: found?.weight || assignment.maxScore,
    };
  }, [assignment, userId]);

  // นับจำนวนนักเรียนที่มีคะแนนแล้ว
  const gradedCount = useMemo(() => {
    if (!assignment?.submissions) return 0;
    return Object.values(assignment.submissions).filter(
      (s) => s && s.score !== null && s.score !== undefined
    ).length;
  }, [assignment]);

  if (!isOpen || !assignment) return null;

  const handleExecuteSync = () => {
    // B5A: เขียนเฉพาะสมุดคะแนนของบัญชีนี้ — บันทึกไม่ได้ = แจ้ง ไม่แสดงว่าสำเร็จ
    const res = syncSingleAssignmentToPP5(userId, assignment, Number(weight) || assignment.maxScore);
    if (!res.ok) {
      setSyncError(`ซิงค์เข้า ปพ.5 ไม่สำเร็จ: ${res.message}`);
      return;
    }
    setSyncError(null);
    setSyncedResult({
      count: res.value.studentsSyncedCount,
      isNew: res.value.isNewColumn,
      targetId: res.value.targetColumnId,
    });
    sound.playWin();
    launchConfetti();
  };

  const handleResetAndClose = () => {
    setSyncedResult(null);
    setSyncError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)]">
        {/* Header */}
        <div className="relative flex items-center justify-between bg-gradient-to-r from-slate-900 via-sky-950 to-blue-950 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/15 p-1 backdrop-blur-md border border-white/25 shadow-soft-sm">
              <ThemeIcon icon={GraduationCap} tone="peach" size="md" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[var(--wc-wash-butter)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wc-warning)]">
                  SMART SYNC
                </span>
                <span className="text-xs font-bold text-sky-200">ระบบตัดเกรดมาตรฐาน</span>
              </div>
              <h3 className="text-base font-semibold tracking-tight text-white">
                ซิงค์คะแนนเข้าสมุดตัดเกรด ปพ.5
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {syncedResult ? (
            /* Success State */
            <div className="space-y-4 text-center py-2 animate-in zoom-in-95 duration-200">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--wc-success-soft)] text-[var(--wc-success)] shadow-soft-sm">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div>
                <h4 className="text-lg font-semibold text-[var(--wc-text-primary)]">
                  ซิงค์คะแนนเข้า ปพ.5 สำเร็จเรียบร้อย!
                </h4>
                <p className="mt-1 text-xs font-medium text-[var(--wc-text-secondary)]">
                  คะแนนของนักเรียนจำนวน{" "}
                  <strong className="text-[var(--wc-success)]">{syncedResult.count} คน</strong>{" "}
                  ถูกบันทึกลงในคอลัมน์{" "}
                  <strong>&quot;{assignment.title}&quot;</strong> ของสมุด ปพ.5 แล้ว
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--wc-paper-grain)] px-3 py-1 text-[11px] font-bold text-[var(--wc-text-secondary)]">
                  {syncedResult.isNew ? (
                    <span>✨ เพิ่มเป็นคอลัมน์ใหม่ใน ปพ.5</span>
                  ) : (
                    <span>🔄 อัปเดตทับคอลัมน์เดิม (ไม่เกิดคอลัมน์ซ้ำ)</span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#C9E3D3] bg-[var(--wc-success-soft)] p-3.5 text-left text-xs text-[var(--wc-success)] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[var(--wc-success)]" />
                  คุณครูสามารถแก้ไขคะแนนต่อได้ตลอดเวลา:
                </p>
                <p className="text-[11px] text-[var(--wc-success)]">
                  คะแนนที่ซิงค์เข้าไปยังคงสามารถคลิกแก้ตัวเลขได้ทันทีบนตาราง ปพ.5 และระบบจะคำนวณเกรดเฉลี่ย (GPA) ให้อัตโนมัติ
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="w-full sm:w-auto rounded-xl border border-[var(--wc-border)] px-4 py-2.5 text-xs font-bold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition"
                >
                  ตรวจงานชิ้นอื่นต่อ
                </button>
                <Link
                  href={`/dashboard/gradebook?classId=${assignment.classroomId}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-soft transition hover:from-emerald-500 hover:to-teal-500 btn-3d"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>📊 เปิดดูผลลัพธ์ใน ปพ.5</span>
                </Link>
              </div>
            </div>
          ) : (
            /* Confirm Form State */
            <>
              {/* Assignment Card Summary */}
              <div className="rounded-2xl border border-[var(--wc-border)] bg-[var(--wc-paper)] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase text-purple-700">
                      ชิ้นงานที่ต้องการซิงค์
                    </span>
                    <h4 className="text-sm font-semibold text-[var(--wc-text-primary)]">
                      {assignment.title}
                    </h4>
                  </div>
                  <span className="rounded-lg bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800 shrink-0">
                    เต็ม {assignment.maxScore} คะแนน
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--wc-text-secondary)]">
                  <span>ห้อง: <strong>{assignment.roomName}</strong></span>
                  <span>•</span>
                  <span>วิชา: <strong>{assignment.subjectName}</strong></span>
                </div>

                {/* Graded metric */}
                <div className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-[var(--wc-border)] text-xs">
                  <span className="font-bold text-[var(--wc-text-secondary)]">จำนวนนักเรียนที่มีคะแนนแล้ว:</span>
                  <span className="font-semibold text-[var(--wc-text-primary)]">
                    <strong className={gradedCount > 0 ? "text-[var(--wc-success)] text-sm" : "text-[var(--wc-danger)] text-sm"}>
                      {gradedCount}
                    </strong>{" "}
                    / {totalStudents} คน
                  </span>
                </div>
              </div>

              {/* Status indicator: New or Update existing */}
              <div className="rounded-2xl border border-[var(--wc-border)] bg-[var(--wc-primary-wash)] p-3.5 text-xs text-[var(--wc-primary)]">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-[var(--wc-primary)] shrink-0" />
                  <span className="font-semibold">สถานะการเชื่อมต่อ:</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--wc-primary)] leading-relaxed">
                  {existingInfo.exists ? (
                    <>
                      ตรวจพบชิ้นงานนี้ใน ปพ.5 แล้ว (<span className="font-bold">{existingInfo.title}</span>) — ระบบจะทำการ <strong>อัปเดตคะแนนล่าสุดในคอลัมน์เดิมโดยไม่สร้างคอลัมน์ซ้ำ</strong>
                    </>
                  ) : (
                    <>
                      ยังไม่มีชิ้นงานนี้ใน ปพ.5 — ระบบจะทำการ <strong>สร้างคอลัมน์คะแนนใหม่</strong> ให้โดยอัตโนมัติ
                    </>
                  )}
                </p>
              </div>

              {/* Weight configuration */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--wc-text-secondary)] flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5 text-purple-600" />
                    <span>น้ำหนักคะแนนใน ปพ.5 (Weight)</span>
                  </label>
                  <span className="text-[11px] font-bold text-[var(--wc-text-muted)]">
                    (ใช้คำนวณสัดส่วน 100%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={weight}
                    onChange={(e) => setWeight(Number(e.target.value))}
                    className="w-24 rounded-xl border border-[var(--wc-border)] px-3 py-2 text-xs font-semibold text-[var(--wc-text-primary)] focus:border-purple-500 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-[var(--wc-text-secondary)]">คะแนน</span>
                </div>
              </div>

              {syncError && (
                <p role="alert" data-sync-error className="rounded-xl border border-[#F3C9D0] bg-[var(--wc-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--wc-danger)]">
                  {syncError}
                </p>
              )}
              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--wc-border)] pt-4">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="rounded-xl px-4 py-2.5 text-xs font-bold text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleExecuteSync}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[var(--wc-success)] hover:bg-[var(--wc-success)] px-6 py-2.5 text-xs font-semibold text-white shadow-soft transition active:scale-[0.98] btn-3d"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>🚀 ยืนยันซิงค์คะแนนเข้า ปพ.5</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
