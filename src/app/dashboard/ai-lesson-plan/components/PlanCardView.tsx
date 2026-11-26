"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  Printer,
  Save,
  Sparkles,
  Trash2,
  X,
  Plus,
  Minus,
} from "lucide-react";
import {
  PEDAGOGIES,
  getUnitSequenceRoadmap,
  type LessonPlanContent,
  type LessonPlanInput,
  type MasterAssessmentRow,
} from "@/lib/lesson-plan";
import { getStoredDemoStudents } from "@/lib/demo-classroom-data";
import { sound } from "@/lib/sound";
import { resolvePlanAuthor, resolvePlanSchoolName } from "@/lib/lesson-plan-authorship";
import OfficialDossierModal from "@/components/dashboard/OfficialDossierModal";
import { BookOpen } from "lucide-react";

interface PlanCardViewProps {
  plan: LessonPlanContent;
  input: LessonPlanInput;
  planId?: string;
  updatedAt: string;
  onUpdatePlan: (updatedPlan: LessonPlanContent) => void;
  onSaveToStorage: () => void;
  onDeletePlan: () => void;
  onDownloadWord: () => void;
  onPrintA4: () => void;
  onRefineWithAI: (instruction: string) => Promise<void>;
  isRefining: boolean;
  onGenerateNextSequentialPlan?: (nextTopic: string, nextPlanNumber: number, nextPedagogy: string) => Promise<void> | void;
  isGeneratingNext?: boolean;
}

export function PlanCardView({
  plan,
  input,
  planId,
  updatedAt,
  onUpdatePlan,
  onSaveToStorage,
  onDeletePlan,
  onDownloadWord,
  onPrintA4,
  onRefineWithAI,
  isRefining,
  onGenerateNextSequentialPlan,
  isGeneratingNext = false,
}: PlanCardViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isDossierModalOpen, setIsDossierModalOpen] = useState(false);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [refinePrompt, setRefinePrompt] = useState("");
  const currentPlanNum = Number(plan.planNumber || input.planNumber || 1);
  const unitRoadmap = getUnitSequenceRoadmap(
    input.topic || input.title || "บทเรียน",
    input.subject || "วิทยาศาสตร์และเทคโนโลยี",
    input.gradeLevel || "ป.4",
    currentPlanNum
  );
  const suggestedNextStep =
    unitRoadmap.find((s) => s.planNumber === currentPlanNum + 1) ||
    unitRoadmap[unitRoadmap.length - 1];
  const [nextPlanTopic, setNextPlanTopic] = useState("");
  const [nextPlanPedagogy, setNextPlanPedagogy] = useState("");

  // Sync default next topic when plan changes
  React.useEffect(() => {
    setNextPlanTopic(suggestedNextStep?.topicTitle || `การประยุกต์ใช้เรื่อง ${input.topic || "บทเรียน"}`);
    setNextPlanPedagogy(suggestedNextStep?.recommendedPedagogy || input.pedagogy || "Active Learning");
  }, [currentPlanNum, input.topic, input.subject, input.gradeLevel]);

  const handleSyncClassroomStats = () => {
    sound.playPop();
    const students = getStoredDemoStudents();
    const total = students.length > 0 ? students.length : 30;
    const kPass = Math.max(1, Math.round(total * 0.93));
    const kFail = total - kPass;
    const pPass = Math.max(1, Math.round(total * 0.96));
    const pFail = total - pPass;
    const aPass = total;
    const aFail = 0;

    onUpdatePlan({
      ...plan,
      postNotes: {
        ...(plan.postNotes || ({} as any)),
        totalStudents: String(total),
        passedCount: String(kPass),
        passedPercent: ((kPass / total) * 100).toFixed(2),
        failedCount: String(kFail),
        failedPercent: ((kFail / total) * 100).toFixed(2),
        kpaSummary: {
          kPassed: String(kPass),
          kPassedPercent: ((kPass / total) * 100).toFixed(2),
          kFailed: String(kFail),
          kFailedPercent: ((kFail / total) * 100).toFixed(2),
          pPassed: String(pPass),
          pPassedPercent: ((pPass / total) * 100).toFixed(2),
          pFailed: String(pFail),
          pFailedPercent: ((pFail / total) * 100).toFixed(2),
          aPassed: String(aPass),
          aPassedPercent: "100.00",
          aFailed: String(aFail),
          aFailedPercent: "0.00",
          compPassed: String(pPass),
          compPassedPercent: ((pPass / total) * 100).toFixed(2),
          compFailed: String(pFail),
          compFailedPercent: ((pFail / total) * 100).toFixed(2),
          charPassed: String(aPass),
          charPassedPercent: "100.00",
          charFailed: "0",
          charFailedPercent: "0.00",
        },
      },
    });
  };

  const copyToClipboard = async (text: string, sectionKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSection(sectionKey);
      setTimeout(() => setCopiedSection(null), 2000);
    } catch {
      alert("ไม่สามารถคัดลอกข้อความได้");
    }
  };

  const handleCopyAll = () => {
    const fullText = `
แผนการจัดการเรียนรู้ที่ ${plan.planNumber || 1}
เรื่อง: ${input.topic || input.title}
กลุ่มสาระการเรียนรู้: ${input.subject}
ระดับชั้น: ${input.gradeLevel} เวลาเรียน: ${plan.teachingDuration || input.timeLabel || "1 ชั่วโมง"}

1. มาตรฐานการเรียนรู้และตัวชี้วัด
${plan.standards || "-"}

2. สาระสำคัญ
${plan.keyConcept || "-"}

3. จุดประสงค์การเรียนรู้
K: ${plan.objectives?.k || "-"}
P: ${plan.objectives?.p || "-"}
A: ${plan.objectives?.a || "-"}

4. สาระการเรียนรู้
${plan.learningContent || plan.content || "-"}

5. สมรรถนะสำคัญของผู้เรียน
${(plan.competencies || []).join("\n")}

6. คุณลักษณะอันพึงประสงค์
${(plan.characteristics || []).join("\n")}

7. กิจกรรมการเรียนรู้ (${plan.pedagogyTitle || "Active Learning"})
7.1 ขั้นนำเข้าสู่บทเรียน:
${(plan.introSteps || []).map((s) => `• ${s.description}`).join("\n")}
7.2 ขั้นสอนและสร้างสรรค์นวัตกรรม:
${(plan.instructionSteps || []).map((s) => `• ${s.description}`).join("\n")}
7.3 ขั้นสรุปและประเมินผล:
${(plan.conclusionSteps || []).map((s) => `• ${s.description}`).join("\n")}

8. สื่อและแหล่งการเรียนรู้
${(plan.media || []).join("\n")}

9. การวัดและประเมินผล
${(plan.assessmentTable || [])
  .map((r) => `[${r.aspect}] วัด: ${r.task} | วิธี: ${r.method} | เครื่องมือ: ${r.tool} | เกณฑ์: ${r.criteria}`)
  .join("\n")}

10. เกณฑ์การตัดสิน & บันทึกหลังการสอน
เกณฑ์รายบุคคล: ${plan.passingCriteria?.individual || "-"}
เกณฑ์รายกลุ่ม: ${plan.passingCriteria?.group || "-"}
ความคิดเห็นครูพี่เลี้ยง: ${plan.postNotes?.mentorFeedback || "-"}
`.trim();

    copyToClipboard(fullText, "all");
  };

  const updateField = <K extends keyof LessonPlanContent>(field: K, value: LessonPlanContent[K]) => {
    onUpdatePlan({ ...plan, [field]: value });
  };

  // DOC-6C: ค่าเดียวกับไฟล์แผน/Dossier
  const schoolName = resolvePlanSchoolName(input, plan);

  const formattedDate = new Date(updatedAt).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="ai-plan-card-container mx-auto max-w-4xl space-y-6 pb-28">
      {/* ══════════════════════════════════════════════════
           MASTER HEADER CARD (ตรงตามรูป 1)
      ══════════════════════════════════════════════════ */}
      <div className="ai-plan-card rounded-3xl border border-rose-100 bg-white p-6 shadow-soft transition hover:shadow-md sm:p-8">
        <div className="flex items-center justify-between">
          <span className="ai-plan-badge rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            แผนการจัดการเรียนรู้ ฉบับที่ {plan.planNumber || 1}
          </span>
          <button
            type="button"
            onClick={onDeletePlan}
            title="ลบแผนนี้"
            className="rounded-xl p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600 print:hidden"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Plan Title */}
        {isEditing ? (
          <div className="mt-4">
            <label className="text-xs font-bold text-slate-400">ชื่อเรื่องที่สอน:</label>
            <input
              type="text"
              value={input.topic || input.title}
              onChange={(e) => {
                input.topic = e.target.value;
                input.title = e.target.value;
                onUpdatePlan({ ...plan });
              }}
              className="mt-1 w-full rounded-2xl border border-rose-300 bg-rose-50/30 px-4 py-2.5 text-xl font-black text-slate-900 outline-none"
            />
          </div>
        ) : (
          <h1 className="mt-4 text-2xl font-black text-slate-900 sm:text-3xl">
            {input.topic || input.title || "สัตว์โลก"}
          </h1>
        )}

        {/* Meta Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-semibold text-slate-400">วิชา</p>
            {isEditing ? (
              <input
                type="text"
                value={input.subject}
                onChange={(e) => {
                  input.subject = e.target.value;
                  onUpdatePlan({ ...plan });
                }}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-black text-slate-800"
              />
            ) : (
              <p className="mt-0.5 text-sm font-black text-slate-800">{input.subject}</p>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">ระดับชั้น</p>
            {isEditing ? (
              <input
                type="text"
                value={input.gradeLevel}
                onChange={(e) => {
                  input.gradeLevel = e.target.value;
                  onUpdatePlan({ ...plan });
                }}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-black text-slate-800"
              />
            ) : (
              <p className="mt-0.5 text-sm font-black text-slate-800">{input.gradeLevel}</p>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">เวลาเรียน</p>
            {isEditing ? (
              <input
                type="text"
                value={plan.teachingDuration || input.timeLabel || "1 ชั่วโมง (50 นาที)"}
                onChange={(e) => updateField("teachingDuration", e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-black text-slate-800"
              />
            ) : (
              <p className="mt-0.5 text-sm font-black text-slate-800">
                {plan.teachingDuration || input.timeLabel || "1 ชั่วโมง (50 นาที)"}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">สถานศึกษา</p>
            {isEditing ? (
              <input
                type="text"
                aria-label="สถานศึกษา"
                placeholder="ชื่อโรงเรียน (เว้นว่างได้)"
                value={schoolName}
                onChange={(e) => {
                  // DOC-6C: เขียนทั้ง input และ plan — ค่าว่างที่ครูล้างจึงไม่ย้อนกลับไปใช้ค่าเดิม
                  input.schoolName = e.target.value;
                  onUpdatePlan({ ...plan, schoolName: e.target.value });
                }}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-black text-slate-800"
              />
            ) : (
              <p data-testid="plan-school-name" className={`mt-0.5 text-sm font-black ${schoolName ? "text-slate-800" : "text-slate-400"}`}>
                {schoolName || "ยังไม่ได้ระบุ"}
              </p>
            )}
          </div>
        </div>

        {/* Card Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-1 print:hidden">
          <p className="text-xs text-slate-400">
            บันทึกล่าสุด <span className="font-semibold text-slate-600">{formattedDate}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSaveToStorage();
                    setIsEditing(false);
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>บันทึกการแก้ไข</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>ยกเลิก</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-rose-500 active:scale-95"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>แก้ไขด้วยตนเอง</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyAll}
                  className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
                >
                  {copiedSection === "all" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-600">คัดลอกทั้งแผนแล้ว!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-500" />
                      <span>คัดลอกทั้งแผน</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDossierModalOpen(true);
                    sound.playPop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition hover:scale-105 active:scale-95 btn-3d"
                  title="เปิดระบบจัดชุดแฟ้มเอกสารราชการ วPA & แผน 5 ขั้นตอนฉบับสมบูรณ์"
                >
                  <BookOpen className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  <span>📑 แฟ้มเอกสาร วPA ฉบับเต็ม</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadWord}
                  className="flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-2 text-xs font-black text-white shadow-sm transition hover:bg-sky-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={onPrintA4}
                  className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-2 text-xs font-black text-white shadow-sm transition hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>พิมพ์ (A4)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
           CARD 1: มาตรฐานการเรียนรู้และตัวชี้วัด (ตรงตามรูป 1)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              1
            </span>
            <h2 className="text-sm font-black text-slate-900">มาตรฐานการเรียนรู้และตัวชี้วัด</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(plan.standards || "", "s1")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s1" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4">
          {isEditing ? (
            <textarea
              rows={6}
              value={plan.standards || ""}
              onChange={(e) => updateField("standards", e.target.value)}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            <div className="whitespace-pre-line text-xs font-medium leading-relaxed text-slate-700">
              {plan.standards || "ยังไม่มีข้อมูลมาตรฐานการเรียนรู้และตัวชี้วัด"}
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 2: สาระสำคัญ (ตรงตามรูป 1)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              2
            </span>
            <h2 className="text-sm font-black text-slate-900">สาระสำคัญ</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(plan.keyConcept || "", "s2")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s2" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4">
          {isEditing ? (
            <textarea
              rows={4}
              value={plan.keyConcept || ""}
              onChange={(e) => updateField("keyConcept", e.target.value)}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              {plan.keyConcept || "ยังไม่มีข้อมูลสาระสำคัญ"}
            </p>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 3: จุดประสงค์การเรียนรู้ (ตรงตามรูป 2)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              3
            </span>
            <h2 className="text-sm font-black text-slate-900">จุดประสงค์การเรียนรู้</h2>
          </div>
          <button
            type="button"
            onClick={() =>
              copyToClipboard(
                `K: ${plan.objectives?.k}\nP: ${plan.objectives?.p}\nA: ${plan.objectives?.a}`,
                "s3"
              )
            }
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s3" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4 space-y-3">
          {(["k", "p", "a"] as const).map((key) => {
            const label =
              key === "k"
                ? "K ด้านความรู้ (Knowledge)"
                : key === "p"
                ? "P ด้านทักษะ/กระบวนการ (Process/Skill)"
                : "A ด้านเจตคติ/คุณลักษณะ (Attitude)";
            return (
              <div key={key} className="ai-kpa-block space-y-1">
                <span className="text-[11px] font-black text-rose-700">{label}:</span>
                {isEditing ? (
                  <textarea
                    rows={2}
                    value={plan.objectives?.[key] || ""}
                    onChange={(e) =>
                      updateField("objectives", {
                        ...(plan.objectives || { k: "", p: "", a: "" }),
                        [key]: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
                  />
                ) : (
                  <p className="rounded-2xl bg-slate-50/70 p-3 text-xs font-medium leading-relaxed text-slate-700">
                    <span className="font-bold text-slate-900">{key.toUpperCase()}</span>{" "}
                    {plan.objectives?.[key] || "ยังไม่ระบุ"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 4: สาระการเรียนรู้ (ตรงตามรูป 2)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              4
            </span>
            <h2 className="text-sm font-black text-slate-900">สาระการเรียนรู้</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(plan.learningContent || plan.content || "", "s4")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s4" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4">
          {isEditing ? (
            <textarea
              rows={4}
              value={plan.learningContent || plan.content || ""}
              onChange={(e) => {
                updateField("learningContent", e.target.value);
                updateField("content", e.target.value);
              }}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              {plan.learningContent || plan.content || "ยังไม่มีข้อมูลสาระการเรียนรู้"}
            </p>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 5: สมรรถนะผู้เรียน (ตรงตามรูป 2)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              5
            </span>
            <h2 className="text-sm font-black text-slate-900">สมรรถนะผู้เรียน</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard((plan.competencies || []).join("\n"), "s5")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s5" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4 space-y-2">
          {isEditing ? (
            <textarea
              rows={4}
              value={(plan.competencies || []).join("\n")}
              placeholder="พิมพ์สมรรถนะบรรทัดละ 1 ข้อ..."
              onChange={(e) => updateField("competencies", e.target.value.split("\n"))}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            // DOC-6C: แสดงรายการเดียวกับไฟล์แผน/Dossier (ตัดบรรทัดว่าง) ไม่มี → สถานะว่าง
            (() => {
              const list = (plan.competencies || []).map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
              return list.length ? (
                list.map((comp, idx) => (
                  <p key={idx} className="text-xs font-medium leading-relaxed text-slate-700">
                    {comp}
                  </p>
                ))
              ) : (
                <p data-testid="competencies-empty" className="text-xs font-medium text-slate-400">ยังไม่ได้ระบุ</p>
              );
            })()
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 6: คุณลักษณะอันพึงประสงค์ (ตรงตามรูป 2 & 3)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              6
            </span>
            <h2 className="text-sm font-black text-slate-900">คุณลักษณะอันพึงประสงค์</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard((plan.characteristics || []).join("\n"), "s6")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s6" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4 space-y-2">
          {isEditing ? (
            <textarea
              rows={4}
              value={(plan.characteristics || []).join("\n")}
              placeholder="พิมพ์คุณลักษณะบรรทัดละ 1 ข้อ..."
              onChange={(e) => updateField("characteristics", e.target.value.split("\n"))}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            // DOC-6C: แสดงรายการเดียวกับไฟล์แผน/Dossier (ตัดบรรทัดว่าง) ไม่มี → สถานะว่าง
            (() => {
              const list = (plan.characteristics || []).map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
              return list.length ? (
                list.map((ch, idx) => (
                  <p key={idx} className="text-xs font-medium leading-relaxed text-slate-700">
                    {ch}
                  </p>
                ))
              ) : (
                <p data-testid="characteristics-empty" className="text-xs font-medium text-slate-400">ยังไม่ได้ระบุ</p>
              );
            })()
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 7: กิจกรรมการเรียนรู้ (ตรงตามรูป 3)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              7
            </span>
            <h2 className="text-sm font-black text-slate-900">
              กิจกรรมการเรียนรู้ ({plan.pedagogyTitle || "Active Learning"})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              const acts = `
7.1 ขั้นนำ: ${(plan.introSteps || []).map((s) => s.description).join(" ")}
7.2 ขั้นสอน: ${(plan.instructionSteps || []).map((s) => s.description).join(" ")}
7.3 ขั้นสรุป: ${(plan.conclusionSteps || []).map((s) => s.description).join(" ")}
`.trim();
              copyToClipboard(acts, "s7");
            }}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s7" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-5 space-y-6">
          {/* 7.1 ขั้นนำ */}
          <div className="ai-step-block space-y-2">
            <h3 className="text-xs font-extrabold text-rose-800">7.1 ขั้นนำเข้าสู่บทเรียน (เวลา 10 นาที)</h3>
            {isEditing ? (
              <textarea
                rows={3}
                value={(plan.introSteps || []).map((s) => s.description).join("\n")}
                onChange={(e) =>
                  updateField("introSteps", [
                    { stepNumber: 1, description: e.target.value, subBullets: [] },
                  ])
                }
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
              />
            ) : (
              (plan.introSteps || []).map((step, idx) => (
                <div key={idx} className="space-y-1.5 pl-2 text-xs leading-relaxed text-slate-700">
                  <p>{step.description}</p>
                  {(step.subBullets || []).map((b, bIdx) => (
                    <p key={bIdx} className="pl-4 text-slate-500">• {b}</p>
                  ))}
                </div>
              ))
            )}
          </div>

          {/* 7.2 ขั้นปฏิบัติ/ขั้นสอน */}
          <div className="ai-step-block space-y-2">
            <h3 className="text-xs font-extrabold text-rose-800">
              7.2 ขั้นปฏิบัติและสร้างสรรค์นวัตกรรม (เวลา 25 นาที)
            </h3>
            {isEditing ? (
              <textarea
                rows={4}
                value={(plan.instructionSteps || []).map((s) => s.description).join("\n")}
                onChange={(e) =>
                  updateField("instructionSteps", [
                    { stepNumber: 2, description: e.target.value, subBullets: [] },
                  ])
                }
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
              />
            ) : (
              (plan.instructionSteps || []).map((step, idx) => (
                <div key={idx} className="space-y-1.5 pl-2 text-xs leading-relaxed text-slate-700">
                  <p>{step.description}</p>
                  {(step.subBullets || []).map((b, bIdx) => (
                    <p key={bIdx} className="pl-4 text-slate-500">• {b}</p>
                  ))}
                </div>
              ))
            )}
          </div>

          {/* 7.3 ขั้นสรุป */}
          <div className="ai-step-block space-y-2">
            <h3 className="text-xs font-extrabold text-rose-800">7.3 ขั้นสรุปและประเมินผล (เวลา 15 นาที)</h3>
            {isEditing ? (
              <textarea
                rows={3}
                value={(plan.conclusionSteps || []).map((s) => s.description).join("\n")}
                onChange={(e) =>
                  updateField("conclusionSteps", [
                    { stepNumber: 3, description: e.target.value, subBullets: [] },
                  ])
                }
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-rose-400"
              />
            ) : (
              (plan.conclusionSteps || []).map((step, idx) => (
                <div key={idx} className="space-y-1.5 pl-2 text-xs leading-relaxed text-slate-700">
                  <p>{step.description}</p>
                  {(step.subBullets || []).map((b, bIdx) => (
                    <p key={bIdx} className="pl-4 text-slate-500">• {b}</p>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 8: สื่อและแหล่งการเรียนรู้
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              8
            </span>
            <h2 className="text-sm font-black text-slate-900">สื่อและแหล่งการเรียนรู้</h2>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard((plan.media || []).join("\n"), "s8")}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s8" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4">
          {isEditing ? (
            <textarea
              rows={3}
              value={(plan.media || []).join("\n")}
              placeholder="พิมพ์รายการสื่อบรรทัดละ 1 ข้อ..."
              onChange={(e) => updateField("media", e.target.value.split("\n"))}
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
            />
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-700">
              {(plan.media || []).map((m, idx) => (
                <li key={idx} className="ai-item-block flex items-start gap-2">
                  <span className="text-rose-500">•</span>
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 9: การวัดและประเมินผล (ตาราง K-P-A ตรงตามรูป 4)
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              9
            </span>
            <h2 className="text-sm font-black text-slate-900">การวัดและประเมินผล</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              const tableText = (plan.assessmentTable || [])
                .map((r) => `${r.aspect} | ${r.task} | ${r.method} | ${r.tool} | ${r.criteria}`)
                .join("\n");
              copyToClipboard(tableText, "s9");
            }}
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s9" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 font-bold w-24">ด้าน</th>
                <th className="py-2.5 font-bold">สิ่งที่วัด</th>
                <th className="py-2.5 font-bold">วิธีการวัด</th>
                <th className="py-2.5 font-bold">เครื่องมือวัด</th>
                <th className="py-2.5 font-bold">เกณฑ์การประเมินผล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {(plan.assessmentTable || []).map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50">
                  <td className="py-3 pr-2 font-bold whitespace-nowrap">
                    <span
                      className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-black ${
                        row.aspect.includes("K") || row.aspect.includes("ความรู้")
                          ? "bg-blue-100 text-blue-700"
                          : row.aspect.includes("P") || row.aspect.includes("ทักษะ")
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {row.aspect}
                    </span>
                  </td>
                  <td className="py-3 pr-2 font-medium">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.task}
                        onChange={(e) => {
                          const next = [...(plan.assessmentTable || [])];
                          next[idx] = { ...row, task: e.target.value };
                          updateField("assessmentTable", next);
                        }}
                        className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                      />
                    ) : (
                      row.task
                    )}
                  </td>
                  <td className="py-3 px-2">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.method}
                        onChange={(e) => {
                          const next = [...(plan.assessmentTable || [])];
                          next[idx] = { ...row, method: e.target.value };
                          updateField("assessmentTable", next);
                        }}
                        className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                      />
                    ) : (
                      row.method
                    )}
                  </td>
                  <td className="py-3 px-2">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.tool}
                        onChange={(e) => {
                          const next = [...(plan.assessmentTable || [])];
                          next[idx] = { ...row, tool: e.target.value };
                          updateField("assessmentTable", next);
                        }}
                        className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                      />
                    ) : (
                      row.tool
                    )}
                  </td>
                  <td className="py-3 pl-2">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.criteria}
                        onChange={(e) => {
                          const next = [...(plan.assessmentTable || [])];
                          next[idx] = { ...row, criteria: e.target.value };
                          updateField("assessmentTable", next);
                        }}
                        className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                      />
                    ) : (
                      row.criteria
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 10: เกณฑ์ตัดสินระดับคุณภาพ & บันทึกหลังสอน
      ══════════════════════════════════════════════════ */}
      <section className="ai-plan-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
        <div className="ai-section-header flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-xs font-black text-rose-600">
              10
            </span>
            <h2 className="text-sm font-black text-slate-900">
              เกณฑ์การตัดสินระดับคุณภาพ & บันทึกผลหลังสอน
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              copyToClipboard(
                `เกณฑ์รายบุคคล: ${plan.passingCriteria?.individual}\nเกณฑ์รายกลุ่ม: ${plan.passingCriteria?.group}\nความคิดเห็นครูพี่เลี้ยง: ${plan.postNotes?.mentorFeedback}`,
                "s10"
              )
            }
            title="คัดลอกส่วนนี้"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {copiedSection === "s10" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="ai-section-content mt-4 space-y-4 text-xs">
          <div className="ai-sub-block">
            <h3 className="font-bold text-slate-900">เกณฑ์การตัดสินระดับคุณภาพ</h3>
            <p className="mt-1 text-slate-700">
              <b>1. เกณฑ์ตัดสินรายบุคคล:</b>{" "}
              {isEditing ? (
                <input
                  type="text"
                  value={plan.passingCriteria?.individual || ""}
                  onChange={(e) =>
                    updateField("passingCriteria", {
                      ...(plan.passingCriteria || { individual: "", group: "" }),
                      individual: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs"
                />
              ) : (
                plan.passingCriteria?.individual || "ผ่านเกณฑ์ระดับ 2 ขึ้นไป"
              )}
            </p>
            <p className="mt-1 text-slate-700">
              <b>2. เกณฑ์ตัดสินรายกลุ่ม:</b>{" "}
              {isEditing ? (
                <input
                  type="text"
                  value={plan.passingCriteria?.group || ""}
                  onChange={(e) =>
                    updateField("passingCriteria", {
                      ...(plan.passingCriteria || { individual: "", group: "" }),
                      group: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs"
                />
              ) : (
                plan.passingCriteria?.group || "ผ่านเกณฑ์ร้อยละ 80 ของนักเรียนทั้งหมด"
              )}
            </p>
          </div>

          <div className="ai-post-notes-block rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">ความคิดเห็นและข้อเสนอแนะของครูพี่เลี้ยง & บันทึกผลหลังสอน</h3>
              <button
                type="button"
                onClick={handleSyncClassroomStats}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                <span>📊 ดึงสถิตินักเรียนจริงลงบันทึกหลังสอนอัตโนมัติ{plan.postNotes?.totalStudents ? ` (${plan.postNotes.totalStudents} คน)` : ""}</span>
              </button>
            </div>
            {isEditing ? (
              <div className="mt-2 space-y-2">
                <textarea
                  rows={2}
                  value={plan.postNotes?.mentorFeedback || ""}
                  onChange={(e) =>
                    updateField("postNotes", {
                      ...(plan.postNotes || ({} as any)),
                      mentorFeedback: e.target.value,
                    })
                  }
                  placeholder="ความคิดเห็นครูพี่เลี้ยง / ผู้ตรวจแผน..."
                  className="w-full rounded border border-slate-200 p-2 text-xs"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">ข้อสังเกต / ปัญหาที่พบ:</label>
                    <textarea
                      rows={2}
                      value={plan.postNotes?.observationsAndProblems || ""}
                      onChange={(e) =>
                        updateField("postNotes", {
                          ...(plan.postNotes || ({} as any)),
                          observationsAndProblems: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-200 p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">แนวทางแก้ไขและพัฒนาในแผนลำดับต่อไป:</label>
                    <textarea
                      rows={2}
                      value={plan.postNotes?.suggestionsAndSolutions || ""}
                      onChange={(e) =>
                        updateField("postNotes", {
                          ...(plan.postNotes || ({} as any)),
                          suggestionsAndSolutions: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-200 p-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-1.5 space-y-1.5 text-slate-600">
                <p>
                  {plan.postNotes?.mentorFeedback || "ยังไม่ได้บันทึก"}
                </p>
                <p className="text-[11px] text-slate-500">
                  <b>สรุปผลหลังสอน:</b> นักเรียนทั้งหมด {plan.postNotes?.totalStudents ? `${plan.postNotes.totalStudents} คน` : "ยังไม่ได้บันทึก"} · ผ่านเกณฑ์ด้านความรู้ (K) ร้อยละ {plan.postNotes?.kpaSummary?.kPassedPercent || "—"} · ด้านทักษะ (P) ร้อยละ {plan.postNotes?.kpaSummary?.pPassedPercent || "—"} · ด้านเจตคติ (A) ร้อยละ {plan.postNotes?.kpaSummary?.aPassedPercent || "—"}
                </p>
                {plan.postNotes?.observationsAndProblems && (
                  <p className="text-slate-600">
                    <b>ข้อสังเกต / ปัญหาที่พบ:</b> {plan.postNotes.observationsAndProblems}
                  </p>
                )}
                {plan.postNotes?.suggestionsAndSolutions && (
                  <p className="text-slate-600">
                    <b>แนวทางแก้ไขและพัฒนา:</b> {plan.postNotes.suggestionsAndSolutions}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           CARD 11: ระบบวางแผนและสร้างแผนลำดับต่อไปต่อเนื่อง (แผนที่ N → N+1) & เสนอแผนตามลำดับขั้น 100%
      ══════════════════════════════════════════════════ */}
      <section className="rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 p-6 shadow-md sm:p-7 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-indigo-100 pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-xs font-black text-white shadow-xs">
              11
            </span>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-black text-indigo-800">
                ✨ รองรับการเสนอแผนตามลำดับขั้น & สร้างแผนลำดับต่อไปต่อเนื่อง 100%
              </div>
              <h2 className="mt-1 text-base font-black text-slate-900">
                ผังลำดับแผนการจัดการเรียนรู้ประจำหน่วย & สร้างแผนลำดับต่อไป (แผนที่ {currentPlanNum} → แผนที่ {currentPlanNum + 1})
              </h2>
              <p className="text-xs text-slate-600">
                วางแผนต่อเนื่องครบทั้งหน่วยการเรียนรู้ พร้อมใบเสนอตรวจอนุมัติตามลำดับขั้น (ครูผู้สอน → หัวหน้ากลุ่มสาระฯ → ฝ่ายวิชาการ → ผู้อำนวยการสถานศึกษา)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsDossierModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-black text-indigo-700 shadow-2xs hover:bg-indigo-50 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>📄 เปิดแฟ้มเสนอตรวจตามลำดับขั้น (วPA)</span>
            </button>
          </div>
        </div>

        {/* Unit Sequence Roadmap Timeline */}
        <div className="mt-4">
          <div className="text-xs font-black text-slate-800">
            🗺️ ผังความต่อเนื่องของแผนการจัดการเรียนรู้ในหน่วย "{input.unit || `หน่วยการเรียนรู้เรื่อง ${input.topic}`}"
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-5">
            {unitRoadmap.slice(0, 5).map((step) => {
              const isCurrent = step.planNumber === currentPlanNum;
              const isNext = step.planNumber === currentPlanNum + 1;
              const isDone = step.planNumber < currentPlanNum;
              return (
                <button
                  key={step.planNumber}
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    setNextPlanTopic(step.topicTitle);
                    setNextPlanPedagogy(step.recommendedPedagogy);
                  }}
                  className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition cursor-pointer ${
                    isCurrent
                      ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-200"
                      : isNext
                      ? "border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-200 shadow-xs"
                      : isDone
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-200 bg-white hover:border-indigo-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          isCurrent
                            ? "bg-rose-600 text-white"
                            : isNext
                            ? "bg-indigo-600 text-white"
                            : isDone
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        แผนที่ {step.planNumber}
                      </span>
                      {isCurrent && <span className="text-[10px] font-black text-rose-600">● แผนนี้</span>}
                      {isNext && <span className="text-[10px] font-black text-indigo-700">⏭️ ลำดับถัดไป</span>}
                      {isDone && <span className="text-[10px] font-black text-emerald-700">✓ ผ่านมาแล้ว</span>}
                    </div>
                    <div className="mt-1.5 line-clamp-2 text-[11px] font-bold text-slate-900">
                      {step.topicTitle}
                    </div>
                  </div>
                  <div className="mt-2 border-t border-slate-200/60 pt-1.5 text-[10px] font-semibold text-slate-500 line-clamp-1">
                    {step.recommendedPedagogy}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Next Plan Generator Box */}
        <div className="mt-5 rounded-2xl border border-indigo-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-indigo-950">
              ⏭️ ตั้งค่าการสร้าง "แผนการจัดการเรียนรู้ลำดับที่ {currentPlanNum + 1}" (ต่อเนื่องจากแผนที่ {currentPlanNum})
            </h3>
            <span className="text-[11px] font-bold text-indigo-600">
              ดึงข้อมูลวิชา ระดับชั้น มาตรฐาน และชื่อครูจากแผนที่ {currentPlanNum} อัตโนมัติ
            </span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-700">
                หัวข้อเรื่องสำหรับแผนลำดับที่ {currentPlanNum + 1}:
              </label>
              <input
                type="text"
                value={nextPlanTopic}
                onChange={(e) => setNextPlanTopic(e.target.value)}
                placeholder={`ระบุชื่อเรื่องของแผนที่ ${currentPlanNum + 1}...`}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700">
                รูปแบบการสอน (เลือกได้ครบ 12 รูปแบบ):
              </label>
              <select
                value={nextPlanPedagogy}
                onChange={(e) => setNextPlanPedagogy(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500"
              >
                {PEDAGOGIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="text-[11px] text-slate-500">
              💡 ระบบจะเชื่อมโยง <b>ขั้นนำของแผนที่ {currentPlanNum + 1}</b> ให้ทบทวนเนื้อหาจาก <b>แผนที่ {currentPlanNum} ({input.topic})</b> โดยอัตโนมัติ
            </div>

            {onGenerateNextSequentialPlan && (
              <button
                type="button"
                disabled={isGeneratingNext || !nextPlanTopic.trim()}
                onClick={() =>
                  onGenerateNextSequentialPlan(
                    nextPlanTopic.trim(),
                    currentPlanNum + 1,
                    nextPlanPedagogy || "Active Learning"
                  )
                }
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-5 py-2.5 text-xs font-black text-white shadow-md shadow-indigo-500/25 transition hover:brightness-105 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isGeneratingNext ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>กำลังสร้างแผนลำดับที่ {currentPlanNum + 1}...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>🚀 สร้างและเสนอแผนลำดับที่ {currentPlanNum + 1} ต่อเนื่องทันที</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 5-Level Hierarchical Approval Chain Status Bar */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-black text-slate-800">
              📋 ลำดับขั้นการเสนอตรวจและอนุมัติแผนการจัดการเรียนรู้ (บรรจุครบในไฟล์ Word .doc และพิมพ์ A4 หน้า 8–10):
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onDownloadWord}
                className="rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-black text-white hover:bg-blue-700 cursor-pointer"
              >
                📥 ดาวน์โหลด Word พร้อมใบเสนอเซ็น
              </button>
              <button
                type="button"
                onClick={onPrintA4}
                className="rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-black text-white hover:bg-slate-800 cursor-pointer"
              >
                🖨️ พิมพ์ A4 เสนอผู้บริหาร
              </button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
            {[
              { step: "ขั้นที่ 1", role: "ครูผู้สอนประจำวิชา", desc: resolvePlanAuthor(input, plan).teacherName || "ผู้จัดทำแผน" },
              { step: "ขั้นที่ 2", role: "ครูพี่เลี้ยง / ผู้เชี่ยวชาญ", desc: "ตรวจความสอดคล้องตัวชี้วัด" },
              { step: "ขั้นที่ 3", role: "หัวหน้ากลุ่มสาระฯ", desc: `กลุ่มสาระ${input.subject}` },
              { step: "ขั้นที่ 4", role: "หัวหน้าฝ่ายวิชาการ", desc: "กลั่นกรองหลักสูตรสถานศึกษา" },
              { step: "ขั้นที่ 5", role: "ผู้อำนวยการสถานศึกษา", desc: "ลงนามอนุมัติใช้แผนการสอน" },
            ].map((item) => (
              <div key={item.step} className="rounded-xl border border-slate-200/90 bg-white p-2 text-center">
                <div className="text-[10px] font-black text-indigo-600">{item.step}</div>
                <div className="font-bold text-slate-900">{item.role}</div>
                <div className="truncate text-[10px] text-slate-500">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════
           AI CO-PILOT CARD (ตรงตามรูป 4)
      ══════════════════════════════════════════════════ */}
      <div className="rounded-3xl border border-rose-200/90 bg-gradient-to-br from-rose-50/50 via-pink-50/30 to-white p-6 shadow-soft sm:p-7 print:hidden">
        <h3 className="text-base font-black text-slate-900">อยากปรับแผนนี้เพิ่มเติม?</h3>
        <p className="mt-1 text-xs text-slate-500">
          บอกสิ่งที่ต้องการเปลี่ยน แล้ว AI จะช่วยปรับปรุงเนื้อหาและเก็บเป็นฉบับใหม่โดยคงฉบับนี้ไว้
        </p>

        <div className="mt-4">
          <textarea
            rows={3}
            value={refinePrompt}
            onChange={(e) => setRefinePrompt(e.target.value)}
            placeholder="เช่น ลดเวลาเหลือ 40 นาที และเพิ่มกิจกรรมกลุ่ม, เน้นการทดลองวิทยาศาสตร์..."
            className="w-full rounded-2xl border border-rose-200 bg-white p-3.5 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-200"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-slate-500">
            AI ปรับเฉพาะแผนนี้ และบันทึกลงแผนเดิมเมื่อสำเร็จ
          </p>
          <button
            type="button"
            disabled={isRefining || !refinePrompt.trim()}
            onClick={async () => {
              await onRefineWithAI(refinePrompt);
              setRefinePrompt("");
            }}
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 px-5 py-2.5 text-xs font-black text-white shadow-md shadow-rose-500/25 transition hover:brightness-105 active:scale-95 disabled:opacity-50"
          >
            {isRefining ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>กำลังปรับปรุง...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>ปรับปรุงด้วย AI</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ─── MODAL: OFFICIAL DOSSIER (วPA & แผน 5 ขั้นตอน) ─── */}
      <OfficialDossierModal
        isOpen={isDossierModalOpen}
        onClose={() => setIsDossierModalOpen(false)}
        plan={plan}
        input={input}
        planId={planId}
      />
    </div>
  );
}
