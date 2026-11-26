"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  Printer,
  Sparkles,
  Award,
  Lock,
  Palette,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  Edit3,
  X,
} from "lucide-react";
import {
  type LessonPlanContent,
  type LessonPlanInput,
  buildActivityWorksheetDocumentHtml,
} from "@/lib/lesson-plan";
import {
  generateAuthenticWorksheet,
  isValidWorksheetResponse,
  isValidAiWorksheetContent,
} from "@/lib/thai-curriculum-brain";
import { sound } from "@/lib/sound";
import { BLANK_FILL_LINE, resolvePlanSchoolName } from "@/lib/lesson-plan-authorship";
import { PendingSaveBanner } from "./PendingSaveBanner";
import { attachmentSaveNotice, type AttachmentSaveOutcome } from "@/lib/lesson-plan-attachment-save";

export interface TypedWorksheet {
  title?: string;
  instructions?: string;
  conceptCheck?: {
    question?: string;
    answerPlaceholder?: string;
  };
  creativeTask?: {
    title?: string;
    scenario?: string;
    drawingBoxPrompt?: string;
  };
  reflectionQuestions?: string[];
  imagePrompt?: string;
  isTeacherEdited?: boolean;
  editedAt?: string;
  source?: string;
}

export interface DisplayWorksheetResult {
  ws: TypedWorksheet;
  isTemplateDraft: boolean;
  hasSubstantiveContent: boolean;
  isTeacherEdited: boolean;
}

export interface WorksheetDraft {
  title: string;
  instructions: string;
  conceptQuestion: string;
  conceptPlaceholder: string;
  creativeTitle: string;
  creativeScenario: string;
  creativePrompt: string;
  reflectionText: string;
}

/**
 * 📌 DOC-4B1a & DOC-4C1: เลือกและจัดเตรียมข้อมูลใบงานสำหรับแสดงผลให้ตรงกับผล AI และการแก้ไขของครู
 * หากผลลัพธ์ผ่าน guard หรือได้รับการแก้ไขจากครู (isTeacherEdited) จะต้องคงข้อความจริงไว้
 * และระบุสถานะแบบร่าง (isTemplateDraft) หรือใบงานที่ครูแก้ไข (isTeacherEdited) อย่างถูกต้อง
 */
export function resolveWorksheetForDisplay(
  worksheet: unknown,
  fallbackTopic = "บทเรียน",
  fallbackSubject = "ภาษาไทย",
  fallbackGrade = "ป.4",
  customRequest = ""
): DisplayWorksheetResult {
  const isExplicitTeacherEdited = Boolean(
    worksheet &&
      typeof worksheet === "object" &&
      !Array.isArray(worksheet) &&
      (((worksheet as any).isTeacherEdited) ||
        ((worksheet as any).activityWorksheet && (worksheet as any).activityWorksheet.isTeacherEdited) ||
        ((worksheet as any).worksheet && (worksheet as any).worksheet.isTeacherEdited))
  );

  if (isValidAiWorksheetContent(worksheet) || isExplicitTeacherEdited) {
    const rawObj = worksheet as Record<string, unknown>;
    const candidate = ((rawObj.activityWorksheet || rawObj.worksheet || rawObj) ?? {}) as TypedWorksheet;
    const isTeacherEdited = Boolean(candidate.isTeacherEdited || rawObj.isTeacherEdited);
    return {
      ws: {
        title: candidate.title?.trim() || `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${fallbackTopic} (${fallbackGrade})`,
        instructions: candidate.instructions?.trim() || "ให้นักเรียนสังเกต จำแนกข้อมูล และทำแบบฝึกหัดให้ถูกต้อง",
        conceptCheck: candidate.conceptCheck,
        creativeTask: candidate.creativeTask,
        reflectionQuestions: candidate.reflectionQuestions,
        imagePrompt: candidate.imagePrompt,
        isTeacherEdited,
        editedAt: candidate.editedAt || (rawObj.editedAt as string | undefined),
        source: candidate.source || (rawObj.source as string | undefined),
      },
      isTemplateDraft: false,
      hasSubstantiveContent: true,
      isTeacherEdited,
    };
  }

  const templateWs = generateAuthenticWorksheet(fallbackTopic, fallbackSubject, fallbackGrade, customRequest);
  return {
    ws: templateWs,
    isTemplateDraft: true,
    hasSubstantiveContent: false,
    isTeacherEdited: false,
  };
}

/**
 * 📌 DOC-4B1: ตรวจสอบและประมวลผลผลลัพธ์จาก API สร้างใบงาน
 * ตรวจ HTTP status, success:true, โครงสร้าง worksheet และปฏิเสธ fallback/simulated หรือ template provider
 * ป้องกันการอัปเดตข้อมูลหรือแจ้งสำเร็จปลอมเมื่อเกิดข้อผิดพลาด
 */
export function validateAndApplyWorksheetResponse(
  resStatus: number,
  data: unknown,
  onSuccess: (ws: TypedWorksheet) => void,
  onError: (msg: string) => void
): boolean {
  if (resStatus < 200 || resStatus >= 300) {
    const errorMsg =
      (data && typeof data === "object" && ((data as any).message || (data as any).error)) ||
      "สร้างใบงานขัดข้อง กรุณาลองใหม่อีกครั้ง";
    onError(`⚠️ ${errorMsg}`);
    return false;
  }

  if (!isValidWorksheetResponse(data)) {
    const errorMsg =
      (data && typeof data === "object" && ((data as any).message || (data as any).error)) ||
      "ข้อมูลใบงานที่ได้รับจาก AI ไม่ถูกต้องหรือขาดเนื้อหาโจทย์ กรุณาลองใหม่อีกครั้ง";
    onError(`⚠️ ${errorMsg}`);
    return false;
  }

  onSuccess(data.worksheet);
  return true;
}

interface WorksheetTabProps {
  planId?: string | null;
  plan: LessonPlanContent;
  input: LessonPlanInput;
  worksheet?: any;
  /** SYSTEM-7A: หน้าหลักบันทึกแล้วคืนผลจริง — แท็บแจ้งตามผลนี้เท่านั้น */
  onUpdateWorksheet: (ws: any, targetPlanId: string | undefined, origin: "ai" | "teacher") => AttachmentSaveOutcome;
  /** ผล AI ที่ยังบันทึกไม่ได้ (ข้อความสาเหตุ) — null = ไม่มีค้าง */
  pendingSaveMessage?: string | null;
  onRetrySave?: () => void;
  onPrint: () => void;
}

export function WorksheetTab({
  planId,
  plan,
  input,
  worksheet,
  onUpdateWorksheet,
  pendingSaveMessage = null,
  onRetrySave,
  onPrint,
}: WorksheetTabProps) {
  const [showDraft, setShowDraft] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationNotice, setGenerationNotice] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<WorksheetDraft | null>(null);

  const activePlanIdRef = useRef(planId);
  const activeRequestIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isEditingRef = useRef(false);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  // 📌 DOC-4B2a & DOC-4C1: ติดตาม activePlanId และยกเลิกคำขอที่ค้างอยู่เมื่อเปลี่ยนแผนหรือ unmount (ไม่พา draft ข้ามแผน)
  useEffect(() => {
    activePlanIdRef.current = planId;
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      activeRequestIdRef.current = null;
      setIsGenerating(false);
      setGenerationNotice(null);
      isEditingRef.current = false;
      setIsEditing(false);
      setDraft(null);
    };
  }, [planId]);

  const topic = input.topic || input.title || "บทเรียน";
  const gradeLevel = input.gradeLevel || "ป.4";
  const subject = input.subject || "ภาษาไทย";
  // DOC-6C: โรงเรียนเดียวกับแผน ไม่มี → ว่าง (ไฟล์ส่งออกเป็นเส้นให้เขียน)
  const schoolName = resolvePlanSchoolName(input, plan);

  const handleGenerateWorksheetAI = async () => {
    // 📌 DOC-4C1: ป้องกันการสร้าง AI ใหม่ระหว่างอยู่ในโหมดแก้ไข
    if (isEditingRef.current) return;

    // 📌 DOC-4B2a: หากมีคำขอเดิมค้างอยู่ ให้ยกเลิกก่อน
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const currentPlanId = planId || activePlanIdRef.current || null;
    const requestId = `${currentPlanId || "plan"}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const controller = new AbortController();

    abortControllerRef.current = controller;
    activeRequestIdRef.current = requestId;
    activePlanIdRef.current = currentPlanId;

    setIsGenerating(true);
    setGenerationNotice(null);
    sound.playPop();

    try {
      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action: "generate-worksheet",
          input: {
            topic,
            subject,
            gradeLevel,
            customRequest: input.customRequest || input.extraDetails || "",
          },
        }),
      });

      // 📌 DOC-4B2a & DOC-4C1: ตรวจสอบสถานะ lifecycle และโหมดแก้ไขก่อน parse และก่อน apply
      if (
        controller.signal.aborted ||
        activeRequestIdRef.current !== requestId ||
        activePlanIdRef.current !== currentPlanId ||
        isEditingRef.current
      ) {
        return;
      }

      const data = await res.json().catch(() => null);

      if (
        controller.signal.aborted ||
        activeRequestIdRef.current !== requestId ||
        activePlanIdRef.current !== currentPlanId ||
        isEditingRef.current
      ) {
        return;
      }

      validateAndApplyWorksheetResponse(
        res.status,
        data,
        (validWs) => {
          if (
            controller.signal.aborted ||
            activeRequestIdRef.current !== requestId ||
            activePlanIdRef.current !== currentPlanId ||
            isEditingRef.current
          ) {
            return;
          }
          const saved = onUpdateWorksheet(validWs, currentPlanId || undefined, "ai");
          if (saved.status === "stale") return;
          setShowDraft(true);
          if (saved.status === "saved") sound.playSuccess();
          else sound.playError();
          // บันทึกไม่ได้ → แบนเนอร์ "ยังไม่ได้บันทึก" พร้อมปุ่มลองใหม่แสดงแทน (ไม่ซ้ำข้อความ)
          setGenerationNotice(
            saved.status === "failed"
              ? null
              : attachmentSaveNotice(saved, "ใบงาน", "✨ ออกแบบโครงร่างใบงานตรงตามโจทย์ และบันทึกลงแผนนี้แล้ว")
          );
          if (saved.status === "saved") {
            setTimeout(() => {
              if (activeRequestIdRef.current === requestId) {
                setGenerationNotice(null);
              }
            }, 4000);
          }
        },
        (errorMsg) => {
          if (
            controller.signal.aborted ||
            activeRequestIdRef.current !== requestId ||
            activePlanIdRef.current !== currentPlanId ||
            isEditingRef.current
          ) {
            return;
          }
          sound.playError();
          setGenerationNotice(errorMsg);
        }
      );
    } catch (err: any) {
      if (err?.name === "AbortError" || controller.signal.aborted) {
        return;
      }
      if (
        activeRequestIdRef.current !== requestId ||
        activePlanIdRef.current !== currentPlanId ||
        isEditingRef.current
      ) {
        return;
      }
      sound.playError();
      setGenerationNotice(`⚠️ ${err.message || "เกิดข้อผิดพลาดในการสร้างใบงาน กรุณาลองใหม่อีกครั้ง"}`);
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setIsGenerating(false);
      }
    }
  };

  const { ws, isTemplateDraft, isTeacherEdited } = resolveWorksheetForDisplay(
    worksheet,
    topic,
    subject,
    gradeLevel,
    input.customRequest || input.extraDetails || ""
  );

  const handleStartEdit = () => {
    // 📌 DOC-4C1: เมื่อเข้า edit mode ให้ยกเลิก/เพิกเฉยคำขอ AI เก่าทันที
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    activeRequestIdRef.current = null;
    setIsGenerating(false);
    setGenerationNotice(null);

    isEditingRef.current = true;
    setIsEditing(true);
    setDraft({
      title: ws.title || "",
      instructions: ws.instructions || "",
      conceptQuestion: ws.conceptCheck?.question || "",
      conceptPlaceholder: ws.conceptCheck?.answerPlaceholder || "",
      creativeTitle: ws.creativeTask?.title || "ตอนที่ 2: กิจกรรมลงมือปฏิบัติ",
      creativeScenario: ws.creativeTask?.scenario || "",
      creativePrompt: ws.creativeTask?.drawingBoxPrompt || "",
      reflectionText: Array.isArray(ws.reflectionQuestions)
        ? ws.reflectionQuestions.join("\n")
        : "",
    });
  };

  const handleCancelEdit = () => {
    sound.playPop();
    isEditingRef.current = false;
    setIsEditing(false);
    setDraft(null);
  };

  const handleSaveEdit = () => {
    if (!draft) return;

    const currentPlanId = planId || activePlanIdRef.current || undefined;

    // 📌 DOC-4C1: แยกคำถามสะท้อนคิดหนึ่งคำถามต่อหนึ่งบรรทัด กรองบรรทัดว่างออก
    const reflectionQuestions = draft.reflectionText
      .split("\n")
      .map((q) => q.trim())
      .filter((q) => q.length > 0);

    const updatedWs: TypedWorksheet = {
      title: draft.title.trim() || `ใบงานกิจกรรมการเรียนรู้ เรื่อง ${topic} (${gradeLevel})`,
      instructions: draft.instructions.trim() || "ให้นักเรียนสังเกต จำแนกข้อมูล และทำแบบฝึกหัดให้ถูกต้อง",
      isTeacherEdited: true,
      editedAt: new Date().toISOString(),
      source: isTemplateDraft ? "template_edited" : "ai_edited",
    };

    if (draft.conceptQuestion.trim()) {
      updatedWs.conceptCheck = {
        question: draft.conceptQuestion.trim(),
        answerPlaceholder: draft.conceptPlaceholder.trim() || undefined,
      };
    }

    if (draft.creativeScenario.trim() || draft.creativePrompt.trim()) {
      updatedWs.creativeTask = {
        title: draft.creativeTitle.trim() || "ตอนที่ 2: กิจกรรมลงมือปฏิบัติ",
        scenario: draft.creativeScenario.trim() || undefined,
        drawingBoxPrompt: draft.creativePrompt.trim() || undefined,
      };
    }

    if (reflectionQuestions.length > 0) {
      updatedWs.reflectionQuestions = reflectionQuestions;
    }

    // SYSTEM-7A: บันทึกไม่ได้ → คงร่างและโหมดแก้ไขไว้ให้กดบันทึกใหม่ ไม่แจ้งสำเร็จ
    const saved = onUpdateWorksheet(updatedWs, currentPlanId, "teacher");
    if (saved.status === "stale") return;
    if (saved.status === "failed") {
      sound.playError();
      setGenerationNotice(`⚠️ บันทึกการแก้ไขใบงานไม่สำเร็จ: ${saved.message} — ร่างยังอยู่ กด "บันทึกใบงาน" เพื่อลองใหม่`);
      return;
    }
    sound.playSuccess();
    isEditingRef.current = false;
    setIsEditing(false);
    setDraft(null);
    setGenerationNotice(attachmentSaveNotice(saved, "ใบงาน", "💾 บันทึกการแก้ไขใบงานเรียบร้อยแล้ว"));
    if (saved.status === "saved") {
      setTimeout(() => {
        setGenerationNotice(null);
      }, 3000);
    }
  };

  const handleDownloadWord = () => {
    if (isEditing) {
      setGenerationNotice("⚠️ กรุณาบันทึกหรือยกเลิกการแก้ไขก่อนส่งออก Word");
      return;
    }
    sound.playSuccess();
    const content = buildActivityWorksheetDocumentHtml(ws, {
      schoolName,
      subject,
      gradeLevel,
      topic,
      planNumber: plan?.planNumber || input?.planNumber || 1,
      isTemplateDraft,
      isTeacherEdited,
    });
    const blob = new Blob(["\ufeff", content], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const cleanTopic = (topic || "กิจกรรมการเรียนรู้").replace(/[\\/:*?"<>|]/g, "_");
    const cleanSubject = (subject || "วิชา").replace(/[\\/:*?"<>|]/g, "_");
    a.download = `ใบงาน_${cleanSubject}_${cleanTopic}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-28">
      {/* ─── ✨ Active Worksheet & Visual Studio Banner (ซ่อนเมื่อพิมพ์) ─── */}
      <div className="print:hidden relative overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-teal-50/50 to-white p-6 shadow-soft sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-soft shadow-emerald-600/30">
              <Palette className="h-6 w-6" />
            </div>
            <div>
              {isTeacherEdited ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-100/80 px-3 py-1 text-xs font-black text-sky-900">
                  <span>✏️ ใบงานที่ครูแก้ไข</span>
                  <span className="text-[10px] opacity-85">(บันทึกข้อมูลปรับแต่งเรียบร้อยแล้ว)</span>
                </div>
              ) : isTemplateDraft ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100/80 px-3 py-1 text-xs font-black text-amber-900">
                  <span>📋 แบบร่างเทมเพลตมาตรฐาน (ยังไม่ได้เจนด้วย AI)</span>
                  <span className="text-[10px] opacity-85">(กดปุ่ม &ldquo;เจนใบงานใหม่ด้วย AI&rdquo; เพื่อสร้างโจทย์ตรงตามแผน)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100/80 px-3 py-1 text-xs font-black text-emerald-900">
                  <span>✨ ใบงานพร้อมตรวจทาน</span>
                  <span className="text-[10px] opacity-85">(พร้อมตรวจทานและปรับปรุง)</span>
                </div>
              )}
              <h2 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">
                ใบงานกิจกรรมประกอบแผนการจัดการเรียนรู้ที่ {plan?.planNumber || input?.planNumber || 1}
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                รายวิชา {subject} · ระดับชั้น {gradeLevel} · เรื่อง &ldquo;{topic}&rdquo;
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGenerating || isEditing}
              onClick={handleGenerateWorksheetAI}
              title={
                isEditing
                  ? "กรุณาบันทึกหรือยกเลิกการแก้ไขก่อนสร้างใหม่ด้วย AI"
                  : isGenerating
                  ? "กำลังเจนใบงานใหม่..."
                  : "สร้างโจทย์และกิจกรรมใบงานใหม่ด้วย AI"
              }
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black text-white shadow-soft transition active:scale-95 cursor-pointer ${
                isGenerating || isEditing
                  ? "bg-slate-400 cursor-not-allowed opacity-60"
                  : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105"
              }`}
            >
              {isGenerating ? (
                <>
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>กำลังเจนใบงานใหม่...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>✨ เจนใบงานใหม่ด้วย AI</span>
                </>
              )}
            </button>
            <a
              href="/dashboard/ai-worksheet"
              className="inline-flex items-center gap-1.5 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-black text-indigo-800 shadow-soft-sm transition hover:bg-indigo-100 active:scale-95"
            >
              <Palette className="h-4 w-4 text-indigo-600" />
              <span>🎨 เปิด Visual Worksheet Studio (มีกรอบการ์ตูน/พิมยกห้อง)</span>
            </a>
          </div>
        </div>

        {generationNotice && (
          <div className="mt-3 rounded-xl bg-white/90 px-3.5 py-2 text-xs font-bold text-emerald-950 shadow-2xs border border-emerald-200 flex items-center gap-2">
            <span>{generationNotice}</span>
          </div>
        )}
      </div>

      {pendingSaveMessage && onRetrySave && (
        <PendingSaveBanner kind="worksheet" what="ใบงาน" message={pendingSaveMessage} onRetry={onRetrySave} />
      )}

      {/* ─── Document View & Printable A4 Sheet ─── */}
      {showDraft && (
        <div className="ai-worksheet-sheet rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-8 animate-in fade-in duration-300">
          <div className="ai-worksheet-header flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="w-full sm:w-auto">
              {/* Header Label: In print, clearly display draft notice if template draft */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-500 ai-worksheet-source-tag">
                  {isTeacherEdited
                    ? "✏️ เอกสารใบงานที่ครูแก้ไข"
                    : isTemplateDraft
                    ? "📋 แบบร่างเทมเพลตมาตรฐาน (ยังไม่ได้ผ่านการเจนด้วย AI)"
                    : "📄 เอกสารใบงานกิจกรรมการเรียนรู้"}
                </span>
                <span className="text-xs font-semibold text-slate-500 hidden print:inline-block">
                  สถานศึกษา: {schoolName || BLANK_FILL_LINE}
                </span>
                {isEditing && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800 print:hidden animate-pulse">
                    โหมดแก้ไข
                  </span>
                )}
              </div>
              {isEditing ? (
                <div className="mt-2 space-y-1 w-full max-w-xl">
                  <label className="text-[11px] font-bold text-slate-500">ชื่อใบงาน:</label>
                  <input
                    type="text"
                    value={draft?.title ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, title: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    placeholder="ระบุชื่อใบงาน..."
                  />
                </div>
              ) : (
                <h1 className="mt-1 text-lg font-black text-slate-900 ai-worksheet-title sm:text-xl">{ws.title}</h1>
              )}
              <p className="text-xs text-slate-500 hidden print:block text-center mt-1">
                รายวิชา {subject} · ระดับชั้น {gradeLevel} · เรื่อง &ldquo;{topic}&rdquo;
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {isEditing ? (
                <>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    title="ยกเลิกการแก้ไขและคืนค่าเดิม"
                    className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition active:scale-95 shadow-sm cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5 text-slate-500" />
                    <span>ยกเลิก</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    title="บันทึกการแก้ไขใบงาน"
                    className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 transition active:scale-95 shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>บันทึกใบงาน</span>
                  </button>
                  <button
                    type="button"
                    disabled
                    title="กรุณาบันทึกหรือยกเลิกการแก้ไขก่อนส่งออก Word"
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-bold text-slate-400 cursor-not-allowed opacity-60"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                    <span>ส่งออก Word (.doc)</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    title="แก้ไขเนื้อหาใบงานด้วยตนเอง"
                    className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-400 transition active:scale-95 shadow-sm cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-slate-600" />
                    <span>แก้ไขใบงาน</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadWord}
                    title="ดาวน์โหลดเอกสารใบงานในรูปแบบ Word (.doc)"
                    className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-400 transition active:scale-95 shadow-sm cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-600" />
                    <span>ส่งออก Word (.doc)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onPrint}
                    title="พิมพ์ใบงานกิจกรรม A4 เฉพาะเอกสาร"
                    className="flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition active:scale-95 cursor-pointer shadow-sm"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>พิมพ์ใบงาน (A4)</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Student Info Line */}
          <div className="ai-worksheet-student-info mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-2 text-xs font-bold text-slate-700">
              <div>ชื่อ-สกุล: ............................................................................................</div>
              <div className="flex gap-6">
                <span>เลขที่: ..........</span>
                <span>ชั้น: {gradeLevel}</span>
                <span>วันที่: ......................................</span>
              </div>
            </div>
            <div className="ai-worksheet-score-box rounded-xl border border-dashed border-rose-300 bg-white p-3 text-center">
              <div className="text-[11px] font-black text-slate-500">คะแนนประเมิน</div>
              <div className="mt-0.5 text-lg font-black text-rose-600">........... / 10</div>
              <div className="mt-1 flex items-center justify-center gap-2 text-[10px] text-slate-500">
                <span>[ ] ผ่าน</span>
                <span>[ ] ไม่ผ่าน</span>
              </div>
            </div>
          </div>

          {/* Instructions */}
          {isEditing ? (
            <div className="ai-worksheet-instructions mt-4 rounded-2xl border border-rose-200 bg-rose-50/40 p-4 text-xs">
              <label className="block font-black text-rose-800 mb-1">📌 คำชี้แจง:</label>
              <textarea
                rows={2}
                value={draft?.instructions ?? ""}
                onChange={(e) => setDraft((d) => (d ? { ...d, instructions: e.target.value } : null))}
                className="w-full rounded-xl border border-rose-300 bg-white p-2.5 text-xs text-slate-800 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-300/30 font-medium"
                placeholder="ระบุคำชี้แจงสำหรับนักเรียน..."
              />
            </div>
          ) : (
            <div className="ai-worksheet-instructions mt-4 rounded-2xl border border-rose-100 bg-rose-50/40 p-4 text-xs">
              <span className="font-black text-rose-800">📌 คำชี้แจง: </span>
              <span className="text-slate-700">{ws.instructions}</span>
            </div>
          )}

          {/* Task 1: Concept Check */}
          {isEditing ? (
            <div className="ai-worksheet-task ai-worksheet-concept mt-6 rounded-2xl border border-slate-200 p-5 bg-white shadow-2xs">
              <div className="ai-worksheet-task-header flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-[11px] font-black text-rose-700">1</span>
                  <h3 className="text-xs font-black text-slate-900">
                    ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด
                  </h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400">(เว้นว่างหากไม่ต้องการมีตอนที่ 1)</span>
              </div>
              <div className="mt-3 space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">คำถามตรวจสอบความเข้าใจ:</label>
                  <textarea
                    rows={2}
                    value={draft?.conceptQuestion ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, conceptQuestion: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium"
                    placeholder="พิมพ์คำถามตรวจสอบความเข้าใจ..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">ข้อความในช่องตอบ (Placeholder):</label>
                  <input
                    type="text"
                    value={draft?.conceptPlaceholder ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, conceptPlaceholder: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    placeholder="เช่น เขียนอธิบายตามหลักฐานการทดลองที่สังเกตได้..."
                  />
                </div>
              </div>
            </div>
          ) : ws.conceptCheck && ws.conceptCheck.question ? (
            <div className="ai-worksheet-task ai-worksheet-concept mt-6 rounded-2xl border border-slate-200 p-5">
              <div className="ai-worksheet-task-header flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-[11px] font-black text-rose-700 print:bg-slate-100 print:text-black">1</span>
                <h3 className="text-xs font-black text-slate-900">
                  ตอนที่ 1: ตรวจสอบความเข้าใจรวบยอด
                </h3>
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-800 whitespace-pre-line">{ws.conceptCheck.question}</p>
              <div className="ai-worksheet-answer-box mt-3 min-h-[70px] rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3 text-xs text-slate-600">
                {ws.conceptCheck.answerPlaceholder || "เขียนคำตอบลงในช่องนี้..."}
              </div>
            </div>
          ) : null}

          {/* Task 2: Creative Task */}
          {isEditing ? (
            <div className="ai-worksheet-task ai-worksheet-creative mt-6 rounded-2xl border border-slate-200 p-5 bg-white shadow-2xs">
              <div className="ai-worksheet-task-header flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-[11px] font-black text-amber-700">2</span>
                  <h3 className="text-xs font-black text-slate-900">ตอนที่ 2: กิจกรรมลงมือปฏิบัติ / สร้างสรรค์</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400">(เว้นว่างหากไม่ต้องการมีตอนที่ 2)</span>
              </div>
              <div className="mt-3 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">ชื่อตอนที่ 2:</label>
                  <input
                    type="text"
                    value={draft?.creativeTitle ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, creativeTitle: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold"
                    placeholder="เช่น ตอนที่ 2: กิจกรรมลงมือปฏิบัติ"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">สถานการณ์ / คำสั่งกิจกรรม (Scenario):</label>
                  <textarea
                    rows={2}
                    value={draft?.creativeScenario ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, creativeScenario: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium"
                    placeholder="ระบุสถานการณ์จำลองหรือคำสั่งกิจกรรม..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">ข้อความในกรอบผลงาน (Drawing Box Prompt):</label>
                  <textarea
                    rows={2}
                    value={draft?.creativePrompt ?? ""}
                    onChange={(e) => setDraft((d) => (d ? { ...d, creativePrompt: e.target.value } : null))}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    placeholder="เช่น [ กรอบสำหรับวาดภาพ สรุปแผนผังความคิด หรือบันทึกผลการปฏิบัติ ]..."
                  />
                </div>
              </div>
            </div>
          ) : ws.creativeTask && (ws.creativeTask.scenario?.trim() || ws.creativeTask.drawingBoxPrompt?.trim()) ? (
            <div className="ai-worksheet-task ai-worksheet-creative mt-6 rounded-2xl border border-slate-200 p-5">
              <div className="ai-worksheet-task-header flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-[11px] font-black text-amber-700 print:bg-slate-100 print:text-black">2</span>
                <h3 className="text-xs font-black text-slate-900">{ws.creativeTask.title || "ตอนที่ 2: กิจกรรมลงมือปฏิบัติ"}</h3>
              </div>
              {ws.creativeTask.scenario && (
                <p className="mt-2 text-xs text-slate-700 whitespace-pre-line">{ws.creativeTask.scenario}</p>
              )}
              <div className="ai-worksheet-drawing-box mt-3 flex min-h-[160px] items-start justify-start rounded-2xl border-2 border-dashed border-slate-300 bg-white p-5 text-left text-xs text-slate-600">
                <span className="whitespace-pre-line leading-relaxed">
                  {ws.creativeTask.drawingBoxPrompt || "กรอบวาดภาพ / ออกแบบผลงาน / บันทึกผล"}
                </span>
              </div>
            </div>
          ) : null}

          {/* Task 3: Reflection */}
          {isEditing ? (
            <div className="ai-worksheet-task ai-worksheet-reflection mt-6 rounded-2xl border border-slate-200 p-5 bg-white shadow-2xs">
              <div className="ai-worksheet-task-header flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-black text-blue-700">3</span>
                  <h3 className="text-xs font-black text-slate-900">ตอนที่ 3: แบบสะท้อนคิดและการนำไปใช้</h3>
                </div>
                <span className="text-[10px] font-medium text-slate-400">(พิมพ์ 1 คำถามต่อ 1 บรรทัด, เว้นว่างหากไม่มี)</span>
              </div>
              <div className="mt-3 space-y-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">คำถามสะท้อนคิด (หนึ่งคำถามต่อบรรทัด):</label>
                <textarea
                  rows={4}
                  value={draft?.reflectionText ?? ""}
                  onChange={(e) => setDraft((d) => (d ? { ...d, reflectionText: e.target.value } : null))}
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium"
                  placeholder="เช่น หากโลกของเราไม่มีพืชสีเขียว จะเกิดผลอย่างไร?&#10;นักเรียนจะนำความรู้ไปใช้ดูแลต้นไม้อย่างไร?"
                />
              </div>
            </div>
          ) : ws.reflectionQuestions && ws.reflectionQuestions.length > 0 ? (
            <div className="ai-worksheet-task ai-worksheet-reflection mt-6 rounded-2xl border border-slate-200 p-5">
              <div className="ai-worksheet-task-header flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-black text-blue-700 print:bg-slate-100 print:text-black">3</span>
                <h3 className="text-xs font-black text-slate-900">ตอนที่ 3: แบบสะท้อนคิดและการนำไปใช้</h3>
              </div>
              <div className="mt-3 space-y-4">
                {ws.reflectionQuestions.map((q, idx) => (
                  <div key={idx} className="ai-worksheet-reflection-item space-y-1.5">
                    <p className="text-xs font-medium text-slate-800 whitespace-pre-line">{q}</p>
                    <div className="min-h-[36px] rounded-lg border-b border-dotted border-slate-300 bg-slate-50/40 p-2 text-xs text-slate-400">
                      ตอบ: ....................................................................................................
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Rubric Table */}
          <div className="ai-worksheet-rubric mt-6 rounded-2xl border border-slate-200 bg-slate-50/50 p-5">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
              <Award className="h-4 w-4 text-amber-500 print:hidden" />
              <span>เกณฑ์การประเมินใบงาน (Rubrics เกณฑ์มาตรฐาน)</span>
            </div>
            <div className="mt-3 overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[500px] border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-slate-600">
                    <th className="p-2 font-black">ประเด็นการประเมิน</th>
                    <th className="p-2 font-black text-emerald-600 print:text-black">ดีมาก (4)</th>
                    <th className="p-2 font-black text-blue-600 print:text-black">ดี (3)</th>
                    <th className="p-2 font-black text-amber-600 print:text-black">พอใช้ (2)</th>
                    <th className="p-2 font-black text-rose-600 print:text-black">ปรับปรุง (1)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  <tr>
                    <td className="p-2 font-bold">1. ความถูกต้องของเนื้อหา</td>
                    <td className="p-2">ถูกต้องสมบูรณ์ 90-100%</td>
                    <td className="p-2">ถูกต้อง 70-89%</td>
                    <td className="p-2">ถูกต้อง 50-69%</td>
                    <td className="p-2">ต่ำกว่า 50% ต้องแก้ไข</td>
                  </tr>
                  <tr>
                    <td className="p-2 font-bold">2. การลงมือปฏิบัติ/ชิ้นงาน</td>
                    <td className="p-2">ผลงานประณีต ครบถ้วน</td>
                    <td className="p-2">ผลงานเรียบร้อยเป็นส่วนใหญ่</td>
                    <td className="p-2">ทำได้บางส่วน มีครูช่วย</td>
                    <td className="p-2">ต้องช่วยอย่างใกล้ชิด</td>
                  </tr>
                  <tr>
                    <td className="p-2 font-bold">3. การส่งงานและระเบียบวินัย</td>
                    <td className="p-2">ส่งตรงเวลา สะอาดเรียบร้อย</td>
                    <td className="p-2">ส่งตรงเวลา สะอาด</td>
                    <td className="p-2">ส่งช้ากว่ากำหนดเล็กน้อย</td>
                    <td className="p-2">ไม่ส่งงานตามกำหนด</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-4 hidden print:block text-right text-[13pt] pt-2">
              ลงชื่อครูผู้สอน .............................................................. ผู้ประเมิน
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
