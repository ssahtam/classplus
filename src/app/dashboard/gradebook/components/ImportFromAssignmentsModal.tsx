"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { sound } from "@/lib/sound";
import { useAuthUserId } from "@/lib/auth-identity";
import { launchConfetti } from "@/lib/confetti";
import { PP5Assignment } from "@/lib/export-pp5";
import {
  getAllAssignments,
  AssignmentItem,
  syncSingleAssignmentToPP5,
  syncAllAssignmentsToPP5,
  pushGradebookScoresToAssignments,
} from "@/lib/gradebook-sync";
import {
  X,
  Sparkles,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  Calendar,
  Clock,
  ArrowRight,
  BookOpenCheck,
  Check,
  AlertCircle,
  Layers,
} from "lucide-react";
import { ClipboardList } from "lucide-react";
import { ThemeIcon } from "@/components/ui/ThemeIcon";

interface ImportFromAssignmentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  classId: string;
  classroomName: string;
  currentAssignments: PP5Assignment[];
  currentScores: Record<string, Record<string, number | null>>;
  onAssignmentsUpdated: (assignments: PP5Assignment[]) => void;
  onScoresUpdated: (scores: Record<string, Record<string, number | null>>) => void;
  onAuditLogAdded: (entry: {
    studentName: string;
    assignmentTitle: string;
    oldScore: number | null;
    newScore: number | null;
  }) => void;
}

export default function ImportFromAssignmentsModal({
  isOpen,
  onClose,
  classId,
  classroomName,
  currentAssignments,
  currentScores,
  onAssignmentsUpdated,
  onScoresUpdated,
  onAuditLogAdded,
}: ImportFromAssignmentsModalProps) {
  const userId = useAuthUserId();
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // B5A: งานมอบหมายของห้องนี้ "ในบัญชีนี้" เท่านั้น — อ่านไม่ได้ = แจ้ง ไม่ใช่รายการว่าง
  const loadedAssignments = useMemo(() => {
    if (!isOpen) return { list: [] as AssignmentItem[], error: null as string | null };
    const all = getAllAssignments(userId);
    if (!all.ok) return { list: [], error: `อ่านงานมอบหมายของบัญชีนี้ไม่สำเร็จ: ${all.message}` };
    return { list: all.value.filter((a) => a.classroomId === classId), error: null };
  }, [isOpen, classId, userId]);
  const availableAssignments = loadedAssignments.list;

  const fail = (message: string) => {
    setSuccessBanner(null);
    setErrorBanner(message);
  };

  // ตรวจสอบสถานะของแต่ละงานว่าอยู่ใน ปพ.5 หรือยัง
  const assignmentStatusList = useMemo(() => {
    return availableAssignments.map((a) => {
      const existing = currentAssignments.find(
        (ca) => ca.id === a.id || ca.title.trim().toLowerCase() === a.title.trim().toLowerCase()
      );

      const gradedCount = Object.values(a.submissions || {}).filter(
        (s) => s && s.score !== null && s.score !== undefined
      ).length;

      return {
        assignment: a,
        isImported: !!existing,
        existingPP5Id: existing?.id,
        gradedCount,
      };
    });
  }, [availableAssignments, currentAssignments]);

  const totalGradable = useMemo(() => {
    return assignmentStatusList.filter((item) => item.gradedCount > 0).length;
  }, [assignmentStatusList]);

  if (!isOpen) return null;

  // นำเข้าเฉพาะ 1 งาน
  const handleImportSingle = (item: AssignmentItem) => {
    const res = syncSingleAssignmentToPP5(userId, item);
    if (!res.ok) return fail(`นำเข้าไม่สำเร็จ: ${res.message}`);
    setErrorBanner(null);
    onAssignmentsUpdated(res.value.updatedAssignments);
    onScoresUpdated(res.value.updatedScores);

    onAuditLogAdded({
      studentName: "ทุกคนในห้อง",
      assignmentTitle: item.title,
      oldScore: null,
      newScore: item.maxScore,
    });

    sound.playWin();
    launchConfetti();
    setSuccessBanner(
      `✓ นำเข้าคะแนนของ "${item.title}" (${res.value.studentsSyncedCount} คน) เข้า ปพ.5 สำเร็จเรียบร้อย!`
    );
  };

  // ดึงคะแนนทุกงานที่ตรวจแล้วทั้งหมดในคลิกเดียว (Batch Import)
  const handleBatchImportAll = () => {
    const out = syncAllAssignmentsToPP5(userId, classId);
    if (!out.ok) return fail(`นำเข้าไม่สำเร็จ: ${out.message}`);
    setErrorBanner(null);
    const res = out.value;
    onAssignmentsUpdated(res.updatedAssignments);
    onScoresUpdated(res.updatedScores);

    onAuditLogAdded({
      studentName: "นำเข้าคะแนนรวม",
      assignmentTitle: `${res.totalAssignmentsSynced} ชิ้นงาน`,
      oldScore: null,
      newScore: 100,
    });

    sound.playWin();
    launchConfetti();
    setSuccessBanner(
      `🎉 ดึงคะแนนจากการบ้านและใบงานสำเร็จ ${res.totalAssignmentsSynced} ชิ้นงาน (${res.totalStudentsSynced} คะแนน)!`
    );
  };

  // 2-Way Sync: ผลักคะแนนจาก ปพ.5 กลับไปยังการบ้าน
  const handlePushBackToAssignments = () => {
    const out = pushGradebookScoresToAssignments(userId, classId, currentScores);
    if (!out.ok) return fail(`ซิงค์กลับไม่สำเร็จ: ${out.message}`);
    setErrorBanner(null);
    const res = out.value;
    sound.playWin();
    launchConfetti();
    setSuccessBanner(
      `✓ ซิงค์คะแนน 2-Way สำเร็จ! ปรับปรุงข้อมูลในการบ้านแล้ว ${res.assignmentsAffectedCount} งาน (${res.scoresPushedCount} คะแนน)`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[20px] bg-white shadow-2xl border border-[var(--wc-border)] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-6 py-5 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/15 p-1 backdrop-blur-md border border-white/25 shadow-soft-sm">
              <ThemeIcon icon={ClipboardList} tone="peach" size="md" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[var(--wc-wash-butter)]/90 px-2.5 py-0.5 text-[10px] font-semibold text-[var(--wc-warning)]">
                  2-WAY GRADEBOOK LOOP
                </span>
                <span className="text-xs font-bold text-sky-100">ห้อง: {classroomName}</span>
              </div>
              <h3 className="text-base font-semibold tracking-tight text-white">
                ดึงคะแนนจากการบ้าน & งานมอบหมายเข้า ปพ.5
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(errorBanner || loadedAssignments.error) && (
          <div role="alert" data-sync-error className="bg-[var(--wc-danger-soft)] border-b border-[#F3C9D0] px-6 py-3 text-xs font-semibold text-[var(--wc-danger)]">
            {errorBanner || loadedAssignments.error}
          </div>
        )}
        {/* Success Banner if triggered */}
        {successBanner && (
          <div className="bg-[var(--wc-success-soft)] border-b border-[#C9E3D3] px-6 py-3 text-xs font-semibold text-[var(--wc-success)] flex items-center justify-between animate-in slide-in-from-top-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[var(--wc-success)] shrink-0" />
              {successBanner}
            </span>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-[var(--wc-success)] hover:text-[var(--wc-success)] text-xs font-bold underline"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Action Controls & Top Bar */}
        <div className="border-b border-[var(--wc-border)] bg-[var(--wc-paper)] p-4 px-6 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-xs font-semibold text-[var(--wc-text-primary)]">
              พบงานมอบหมายในระบบ:{" "}
              <strong className="text-[var(--wc-primary)]">{availableAssignments.length} งาน</strong>
            </p>
            <p className="text-[11px] font-medium text-[var(--wc-text-muted)]">
              มีคะแนนพร้อมนำเข้า {totalGradable} งาน • สามารถแก้ไขต่อในตารางได้ตลอดเวลา
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBatchImportAll}
              disabled={totalGradable === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:from-emerald-500 hover:to-teal-500 btn-3d disabled:opacity-40"
              title="ดึงคะแนนทุกงานที่มีการตรวจแล้วเข้า ปพ.5 ทันที"
            >
              <Download className="h-3.5 w-3.5" />
              <span>⚡ ดึงคะแนนทุกงาน ({totalGradable})</span>
            </button>

            <button
              type="button"
              onClick={handlePushBackToAssignments}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wc-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--wc-primary)] hover:bg-[var(--wc-primary-wash)] transition shadow-2xs"
              title="บันทึกคะแนนที่แก้ใน ปพ.5 กลับไปอัปเดตระบบการบ้าน"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--wc-primary)]" />
              <span>ซิงค์กลับไปการบ้าน</span>
            </button>
          </div>
        </div>

        {/* Assignment List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {assignmentStatusList.length === 0 ? (
            <div className="rounded-[20px] border-2 border-dashed border-[var(--wc-border)] p-8 text-center space-y-2">
              <BookOpenCheck className="mx-auto h-10 w-10 text-[var(--wc-text-muted)]" />
              <p className="text-xs font-bold text-[var(--wc-text-secondary)]">
                ยังไม่มีรายการการบ้านในห้องเรียนนี้
              </p>
              <Link
                href="/dashboard/assignments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--wc-primary)] hover:text-[var(--wc-primary)]"
              >
                <span>ไปยังระบบงานมอบหมายเพื่อสร้างการบ้าน</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            assignmentStatusList.map(({ assignment, isImported, gradedCount }) => (
              <div
                key={assignment.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--wc-border)] bg-white p-4 shadow-soft-sm hover:border-[var(--wc-border)] transition"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[var(--wc-primary-wash)] px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                      {assignment.category === "worksheet"
                        ? "📄 ใบงาน"
                        : assignment.category === "homework"
                        ? "📚 การบ้าน"
                        : assignment.category === "project"
                        ? "🎨 ชิ้นงาน/โครงงาน"
                        : "✏️ แบบฝึกหัด"}
                    </span>
                    <h4 className="text-xs font-semibold text-[var(--wc-text-primary)] line-clamp-1">
                      {assignment.title}
                    </h4>
                  </div>

                  <p className="text-[11px] font-medium text-[var(--wc-text-muted)] line-clamp-1">
                    {assignment.description || "ไม่มีคำอธิบายเพิ่มเติม"}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[var(--wc-text-muted)]">
                    <span className="text-[var(--wc-warning)]">
                      กำหนดส่ง: {assignment.dueDate}
                    </span>
                    <span>•</span>
                    <span className="text-purple-700">
                      เต็ม {assignment.maxScore} คะแนน
                    </span>
                    <span>•</span>
                    <span className={gradedCount > 0 ? "text-[var(--wc-success)]" : "text-[var(--wc-text-muted)]"}>
                      ตรวจแล้ว {gradedCount} คน
                    </span>
                  </div>
                </div>

                {/* Right Action */}
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {isImported ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-success-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--wc-success)] border border-[#C9E3D3]">
                      <Check className="h-3 w-3" />
                      <span>มีใน ปพ.5 แล้ว</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wc-paper-grain)] px-2.5 py-1 text-[11px] font-bold text-[var(--wc-text-secondary)]">
                      <span>ยังไม่นำเข้า</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleImportSingle(assignment)}
                    disabled={gradedCount === 0}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition shadow-xs ${
                      isImported
                        ? "bg-[var(--wc-primary-wash)] text-sky-800 border border-[var(--wc-border)] hover:bg-[var(--wc-primary-wash)]"
                        : "bg-[var(--wc-primary)] text-white hover:bg-[var(--wc-primary-hover)]"
                    } disabled:opacity-30 disabled:cursor-not-allowed`}
                    title={gradedCount === 0 ? "ยังไม่มีนักเรียนที่มีคะแนน" : "นำเข้าหรืออัปเดตคะแนน"}
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{isImported ? "🔄 อัปเดตคะแนน" : "📥 นำเข้าคะแนน"}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[var(--wc-border)] bg-[var(--wc-paper)] p-4 px-6 flex items-center justify-between shrink-0">
          <Link
            href="/dashboard/assignments"
            className="text-xs font-bold text-[var(--wc-primary)] hover:text-[var(--wc-primary)] flex items-center gap-1"
          >
            <span>ไปยังโต๊ะตรวจการบ้าน</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--wc-border)] bg-white px-5 py-2 text-xs font-semibold text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] transition shadow-2xs"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
