"use client";

import React, { useState } from "react";
import { Check, Eye, EyeOff, Printer, Sparkles, Play } from "lucide-react";
import { type LessonPlanInput } from "@/lib/lesson-plan";
import { type ExamContent } from "@/lib/thai-curriculum-brain";
import {
  EXAM_STATUS_LABEL,
  interpretExamResponse,
  resolveExamForDisplay,
} from "@/lib/lesson-plan-generation-flow";
import { ClassroomQuizModal } from "./ClassroomQuizModal";
import { PendingSaveBanner } from "./PendingSaveBanner";
import { attachmentSaveNotice, type AttachmentSaveOutcome } from "@/lib/lesson-plan-attachment-save";
import { sound } from "@/lib/sound";

export interface TypedExamQuestion {
  questionNumber: number;
  questionText: string;
  choices: string[];
  correctAnswer: string;
  explanation?: string;
}

export interface TypedExam {
  title?: string;
  totalQuestions?: number;
  questions: TypedExamQuestion[];
}

interface ExamTabProps {
  input: LessonPlanInput;
  planId?: string | null;
  exam?: ExamContent;
  /** SYSTEM-7A: หน้าหลักบันทึกแล้วคืนผลจริง — แท็บแจ้งตามผลนี้เท่านั้น */
  onUpdateExam: (newExam: ExamContent, targetPlanId?: string | null) => AttachmentSaveOutcome;
  /** ผล AI ที่ยังบันทึกไม่ได้ (ข้อความสาเหตุ) — null = ไม่มีค้าง */
  pendingSaveMessage?: string | null;
  onRetrySave?: () => void;
  onPrint: () => void;
}

export function ExamTab({
  input,
  planId = null,
  exam,
  onUpdateExam,
  pendingSaveMessage = null,
  onRetrySave,
  onPrint,
}: ExamTabProps) {
  const [showAnswers, setShowAnswers] = useState(false);
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationNotice, setGenerationNotice] = useState<string | null>(null);

  const topic = input.topic || input.title || "บทเรียน";
  const gradeLevel = input.gradeLevel || "ป.4";
  const subject = input.subject || "ภาษาไทย";

  // DOC-6A: ไม่มีข้อสอบใน record → แสดงเทมเพลตพร้อมป้ายชัดเจน, ข้อมูลเก่าไม่มีที่มา → ป้าย "ไม่ทราบที่มา"
  const { exam: currentExam, status: examStatus } = resolveExamForDisplay(
    exam,
    topic,
    subject,
    gradeLevel,
    input.customRequest || ""
  );
  const examStatusLabel = EXAM_STATUS_LABEL[examStatus];

  const questionsList = Array.isArray(currentExam.questions) ? currentExam.questions : [];

  const handleGenerateExamAI = async () => {
    const requestPlanId = planId;
    setIsGenerating(true);
    setGenerationNotice(null);
    sound.playPop();

    try {
      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-exam",
          input: {
            topic,
            subject,
            gradeLevel,
            customRequest: input.customRequest || input.extraDetails || "",
          },
        }),
      });

      const data = await res.json().catch(() => null);
      const outcome = interpretExamResponse(res.ok, data);
      if (!outcome.ok) {
        throw new Error(outcome.message);
      }

      const saved = onUpdateExam(outcome.exam, requestPlanId);
      if (saved.status === "stale") return;
      if (saved.status === "saved") sound.playSuccess();
      else sound.playError();
      // บันทึกไม่ได้ → แบนเนอร์ "ยังไม่ได้บันทึก" พร้อมปุ่มลองใหม่แสดงแทน (ไม่ซ้ำข้อความ)
      setGenerationNotice(
        saved.status === "failed"
          ? null
          : attachmentSaveNotice(saved, "ข้อสอบ", "✨ ออกแบบข้อสอบตรงตามเนื้อหาและระดับชั้น และบันทึกลงแผนนี้แล้ว")
      );
      if (saved.status === "saved") setTimeout(() => setGenerationNotice(null), 4000);
    } catch (err: any) {
      sound.playError();
      setGenerationNotice(`⚠️ ${err.message || "เกิดข้อผิดพลาดในการสร้างข้อสอบ"}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-28">
      {/* ─── Dedicated AI Exam Generator Bar ─── */}
      <div className="rounded-3xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-purple-50/70 to-rose-50/80 p-4 sm:p-5 shadow-soft print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-indigo-600 p-2.5 text-white shadow-soft-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                ✨ เจนข้อสอบตรงตามโจทย์ & ระดับชั้นด้วย AI
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                วิชา{subject} · ชั้น{gradeLevel} · เรื่อง "{topic}"
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateExamAI}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-black text-white shadow-soft transition active:scale-95 ${
              isGenerating
                ? "bg-slate-400 cursor-not-allowed"
                : "bg-gradient-to-r from-indigo-600 via-purple-600 to-rose-600 hover:brightness-110"
            }`}
          >
            {isGenerating ? (
              <>
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>กำลังออกข้อสอบตรงตามระดับชั้น...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>✨ กดเจนข้อสอบด้วย AI (ตรงตามโจทย์)</span>
              </>
            )}
          </button>
        </div>

        {generationNotice && (
          <div className="mt-3 rounded-xl bg-white/90 px-3.5 py-2 text-xs font-bold text-indigo-900 shadow-2xs border border-indigo-100 flex items-center gap-2">
            <span>{generationNotice}</span>
          </div>
        )}
      </div>

      {pendingSaveMessage && onRetrySave && (
        <PendingSaveBanner kind="exam" what="ข้อสอบ" message={pendingSaveMessage} onRetry={onRetrySave} />
      )}

      {/* ─── Exam Header ─── */}
      <div className="ai-exam-sheet rounded-3xl border border-rose-100 bg-white p-6 shadow-soft sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-black text-rose-600">
              📝 แบบทดสอบปรนัย (4 ตัวเลือก ก, ข, ค, ง)
            </span>
            <span
              data-testid="exam-source-status"
              data-status={examStatus}
              className={`ml-2 rounded-full px-3 py-1 text-xs font-black ${
                examStatus === "template"
                  ? "border border-amber-300 bg-amber-100 text-amber-900"
                  : examStatus === "legacy"
                  ? "border border-slate-300 bg-slate-100 text-slate-700"
                  : examStatus === "teacher"
                  ? "border border-sky-300 bg-sky-100 text-sky-900"
                  : "border border-emerald-300 bg-emerald-100 text-emerald-900"
              }`}
            >
              {examStatusLabel}
            </span>
            <h2 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">
              {currentExam.title || "แบบทดสอบวัดผลการเรียนรู้"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              ระดับชั้น {input.gradeLevel} · จำนวน {questionsList.length} ข้อ · เวลาทำ 15 นาที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateExamAI}
              className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 shadow-2xs hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span>{isGenerating ? "กำลังเจน..." : "เจนข้อสอบใหม่"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsQuizModalOpen(true);
                sound.playPop();
              }}
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-4 py-2 text-xs font-black text-white shadow-soft-sm hover:brightness-105 active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-white" />
              <span>🎮 เปิดเล่นเกมสดในห้องเรียน</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAnswers(!showAnswers)}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              {showAnswers ? <EyeOff className="h-3.5 w-3.5 text-rose-500" /> : <Eye className="h-3.5 w-3.5 text-slate-500" />}
              <span>{showAnswers ? "ซ่อนเฉลย" : "แสดงเฉลยสำหรับครู"}</span>
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>พิมพ์ข้อสอบ (A4)</span>
            </button>
          </div>
        </div>

        {/* Student Name Header for Printing */}
        <div className="mt-4 flex flex-wrap justify-between gap-4 border-b border-dashed border-slate-200 pb-4 text-xs font-bold text-slate-600">
          <div>ชื่อ-สกุล: ........................................................................</div>
          <div>เลขที่: ..........</div>
          <div>ชั้น: ..........</div>
          <div>คะแนนที่ได้: ........ / {questionsList.length}</div>
        </div>

        {/* Instructions */}
        <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/40 p-3.5 text-xs">
          <span className="font-black text-rose-800">📌 คำชี้แจง: </span>
          <span className="text-slate-700">ให้นักเรียนเลือกคำตอบที่ถูกต้องที่สุดเพียงข้อเดียว แล้วทำเครื่องหมายกากบาท (X) ลงในกระดาษคำตอบ</span>
        </div>

        {/* Question List */}
        <div className="mt-6 space-y-6">
          {questionsList.map((q, idx) => {
            const choices = Array.isArray(q.choices) ? q.choices : [];
            return (
              <div key={idx} className="ai-exam-question rounded-2xl border border-slate-200/90 p-5">
                <p className="text-xs font-black text-slate-900">
                  ข้อที่ {q.questionNumber || idx + 1}. {q.questionText}
                </p>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {choices.map((choice, cIdx) => {
                    const letter = String(choice).trim().slice(0, 1);
                    const isCorrect = showAnswers && q.correctAnswer?.includes(letter);
                    return (
                      <div
                        key={cIdx}
                        className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs transition ${
                          isCorrect
                            ? "border-emerald-300 bg-emerald-50/80 font-bold text-emerald-900"
                            : "border-slate-100 bg-slate-50/50 text-slate-700"
                        }`}
                      >
                        <span>{choice}</span>
                        {isCorrect && (
                          <span className="ml-auto rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                            ✓ เฉลย
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {showAnswers && q.explanation && (
                  <div className="mt-3 rounded-xl bg-amber-50/80 p-3 text-xs text-amber-900">
                    <span className="font-bold">💡 คำอธิบายเชิงวิชาการ: </span>
                    <span>{q.explanation}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── Classroom Live Quiz Modal ─── */}
      <ClassroomQuizModal
        isOpen={isQuizModalOpen}
        onClose={() => setIsQuizModalOpen(false)}
        title={currentExam.title || "แบบทดสอบวัดผลการเรียนรู้"}
        questions={questionsList}
      />
    </div>
  );
}
