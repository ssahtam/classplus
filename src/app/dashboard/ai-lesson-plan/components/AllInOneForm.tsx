"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  GRADE_LEVELS,
  PEDAGOGIES,
  SUBJECTS,
  buildMegaPrompt,
  formatGradeLevelLabel,
  getUnitSequenceRoadmap,
  type LessonPlanInput,
} from "@/lib/lesson-plan";
import {
  CLASSROOM_CONTEXTS,
  CROSS_INTEGRATIONS,
  DESIRED_CHARACTERISTICS,
  DIRECTION_TAGS,
  SAMPLE_INDICATORS,
  SKILLS_21ST,
  SUBJECT_STANDARDS,
} from "@/lib/curriculum-standards";
import { type AiModelProvider } from "./AiEngineModal";
import { AI_PROVIDER_INFO } from "@/lib/ai-provider-info";
import { resolveLessonPlanHours } from "@/lib/lesson-plan-directives";
import { sound } from "@/lib/sound";

interface AllInOneFormProps {
  input: LessonPlanInput;
  onChangeInput: (newInput: LessonPlanInput) => void;
  onGenerateAI: () => void;
  onSaveDraft: () => void;
  onCancel: () => void;
  onImportPlan?: (text: string) => boolean | void;
  isLoading: boolean;
  aiProvider?: AiModelProvider;
  onOpenAiEngineModal?: () => void;
  onSelectAiProvider?: (provider: AiModelProvider) => void;
}

export function AllInOneForm({
  input,
  onChangeInput,
  onGenerateAI,
  onSaveDraft,
  onCancel,
  onImportPlan,
  isLoading,
  aiProvider = "gemini",
  onOpenAiEngineModal,
  onSelectAiProvider,
}: AllInOneFormProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [standardSearch, setStandardSearch] = useState("");
  const [customIndicator, setCustomIndicator] = useState("");
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState("");
  const [showDocUploadModal, setShowDocUploadModal] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [isAnalyzingDoc, setIsAnalyzingDoc] = useState(false);
  const [docAnalysisError, setDocAnalysisError] = useState<string | null>(null);

  const update = <K extends keyof LessonPlanInput>(field: K, value: LessonPlanInput[K]) => {
    onChangeInput({ ...input, [field]: value });
  };
  // DOC-6: แก้หลายช่องพร้อมกันในครั้งเดียว (เรียก update ซ้อนกันจะทับค่าก่อนหน้าเพราะใช้ input ชุดเดิม)
  const updateMany = (patch: Partial<LessonPlanInput>) => {
    onChangeInput({ ...input, ...patch });
  };
  const providerInfo = AI_PROVIDER_INFO[aiProvider] || AI_PROVIDER_INFO.gemini;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildMegaPrompt(input));
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      alert("ไม่สามารถเข้าถึงคลิปบอร์ดได้ กรุณาลองใหม่อีกครั้ง");
    }
  };

  const handleResetForm = () => {
    if (confirm("ต้องการล้างข้อมูลที่กรอกทั้งหมดหรือไม่?")) {
      onChangeInput({
        ...input,
        topic: "",
        title: "",
        unit: "",
        standards: [],
        indicators: [],
        objectiveK: "",
        objectiveP: "",
        objectiveA: "",
        classroomVision: "",
        characteristics: [],
        skills21: [],
        customRequest: "",
        extraDetails: "",
      });
    }
  };

  const standardsForSubject = SUBJECT_STANDARDS[input.subject] || [];
  const filteredStandards = standardsForSubject.filter((s) => {
    if (!standardSearch.trim()) return true;
    const q = standardSearch.toLowerCase();
    return s.code.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
  });

  const toggleStandard = (code: string) => {
    const has = input.standards.includes(code);
    update("standards", has ? input.standards.filter((s) => s !== code) : [...input.standards, code]);
  };

  const toggleIndicator = (ind: string) => {
    const has = input.indicators.includes(ind);
    update("indicators", has ? input.indicators.filter((i) => i !== ind) : [...input.indicators, ind]);
  };

  const addCustomIndicator = () => {
    if (!customIndicator.trim()) return;
    if (!input.indicators.includes(customIndicator.trim())) {
      update("indicators", [...input.indicators, customIndicator.trim()]);
    }
    setCustomIndicator("");
  };

  const toggleCharacteristic = (ch: string) => {
    const has = input.characteristics.includes(ch);
    update("characteristics", has ? input.characteristics.filter((c) => c !== ch) : [...input.characteristics, ch]);
  };

  const toggleSkill21 = (name: string) => {
    const has = input.skills21?.includes(name);
    const curr = input.skills21 || [];
    update("skills21", has ? curr.filter((s) => s !== name) : [...curr, name]);
  };

  const toggleDirectionTag = (tag: string) => {
    const has = input.directionTags.includes(tag);
    update("directionTags", has ? input.directionTags.filter((t) => t !== tag) : [...input.directionTags, tag]);
  };

  const durationOptions = [
    "1 ชั่วโมง (50 นาที)",
    "2 คาบ (100 นาที)",
    "3 คาบ (รายสัปดาห์)",
  ];

  const canGenerate = Boolean(input.topic.trim() && input.gradeLevel && input.subject);

  const handleExecuteImport = () => {
    if (!importText.trim()) return;
    if (onImportPlan) {
      // DOC-6: ปิดหน้าต่างเฉพาะเมื่อนำเข้าสำเร็จ หากล้มเหลวคงข้อความไว้ให้แก้ไข
      const result = onImportPlan(importText);
      if (result === false) return;
      setShowImportModal(false);
      setImportText("");
    }
  };

  const handleAnalyzeDocument = async () => {
    if (!docFile) return;
    setIsAnalyzingDoc(true);
    setDocAnalysisError(null);

    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const res = reader.result as string;
          const base64 = res.split(",")[1] || "";
          resolve(base64);
        };
        reader.onerror = reject;
      });
      reader.readAsDataURL(docFile);
      const base64Data = await base64Promise;

      const res = await fetch("/api/ai-lesson-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze-doc",
          fileBase64: base64Data,
          mimeType: docFile.type || "application/pdf",
          filename: docFile.name,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "ไม่สามารถวิเคราะห์ไฟล์ได้");
      }

      const ext = data.extracted || {};
      onChangeInput({
        ...input,
        topic: ext.topic || input.topic,
        title: ext.topic ? `${ext.unit || "หน่วยการเรียนรู้"}: ${ext.topic}` : input.title,
        subject: ext.subject || input.subject,
        gradeLevel: ext.gradeLevel || input.gradeLevel,
        unit: ext.unit || input.unit,
        classroomVision: ext.keyConcept || input.classroomVision,
        indicators: Array.isArray(ext.indicators) && ext.indicators.length > 0 ? ext.indicators : input.indicators,
        objectiveK: ext.objectiveK || input.objectiveK,
        objectiveP: ext.objectiveP || input.objectiveP,
        objectiveA: ext.objectiveA || input.objectiveA,
        extraDetails: ext.sampleActivities
          ? `กิจกรรมที่สกัดจากเอกสาร: ${Array.isArray(ext.sampleActivities) ? ext.sampleActivities.join(", ") : ext.sampleActivities}`
          : input.extraDetails,
      });

      setShowDocUploadModal(false);
      setDocFile(null);
      alert("🎉 AI วิเคราะห์เอกสารและดึงข้อมูลใส่ฟอร์มเรียบร้อยแล้ว!");
    } catch (err: any) {
      setDocAnalysisError(err?.message || "เกิดข้อผิดพลาดในการวิเคราะห์เอกสาร");
    } finally {
      setIsAnalyzingDoc(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-28">
      {/* ─── Top Bar (ตรงตาม Reel 4) ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>← กลับคลังเครื่องมือ / เปลี่ยนวิธีกรอก</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-50 hover:text-rose-600"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>↺ ล้างข้อมูล</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E02874] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm shadow-pink-500/20 transition hover:bg-[#C91F64] active:scale-95"
          >
            {copiedPrompt ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>คัดลอกคำสั่งเรียบร้อยแล้ว!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>คัดลอกคำสั่ง AI</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ─── Top Magenta Gradient Banner (ตรงตาม Reel 4 Frame 4) ─── */}
      <div className="mt-5 overflow-hidden rounded-3xl bg-gradient-to-r from-[#D91B6B] via-[#E02874] to-[#F04299] p-6 text-white shadow-md shadow-pink-500/20 sm:p-7">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur-md">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <div className="flex-1">
            <h1 className="text-lg font-black tracking-tight sm:text-xl">
              สร้างคำสั่ง AI แผนการจัดการเรียนรู้
            </h1>
            <p className="mt-1 text-xs text-pink-100 sm:text-sm">
              กรอกข้อมูลตามขั้นตอนเพื่อสร้างชุดคำสั่ง โครงสร้างมาตรฐานตามหลักสูตรสำหรับนำไปใช้กับ AI
            </p>
          </div>
        </div>
      </div>

      {/* ─── 5 Main Sections ─── */}
      <div className="mt-8 space-y-6">
        {/* ══════════════════════════════════════════════════
             1. ข้อมูลพื้นฐานรายวิชาและบทเรียน
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#E02874] text-xs font-black text-white">
              1
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 sm:text-base">
                ข้อมูลพื้นฐานรายวิชาและบทเรียน
              </h2>
              <p className="text-xs text-slate-500">
                เลือกระดับชั้น รายวิชา และกำหนดหัวข้อที่ต้องการสอน
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-700">
                  ระดับชั้น <span className="text-[#E02874]">*</span>:
                </label>
                <select
                  value={input.gradeLevel}
                  onChange={(e) => update("gradeLevel", e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-800 outline-none transition focus:border-[#E02874] focus:ring-2 focus:ring-pink-100"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {formatGradeLevelLabel(g)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">
                  รายวิชา / กลุ่มสาระ <span className="text-[#E02874]">*</span>:
                </label>
                <select
                  value={input.subject}
                  onChange={(e) => update("subject", e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-800 outline-none transition focus:border-[#E02874] focus:ring-2 focus:ring-pink-100"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">หน่วยการเรียนรู้:</label>
                  <span className="text-[11px] text-slate-400">เว้นว่างได้</span>
                </div>
                <input
                  type="text"
                  value={input.unit}
                  onChange={(e) => update("unit", e.target.value)}
                  placeholder="เช่น หน่วยที่ 1 อักษรสามหมู่, หน่วยที่ 2 แรงในชีวิต, หน่วยสิ่งมีชีวิตรอบตัว..."
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none transition focus:border-[#E02874] focus:ring-2 focus:ring-pink-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">ลำดับแผนในหน่วย:</label>
                  <span className="text-[11px] font-bold text-[#E02874]">แผนที่ {input.planNumber || 1}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => {
                    const active = (input.planNumber || 1) === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => update("planNumber", num)}
                        className={`flex-1 rounded-xl border py-2.5 text-xs font-black transition cursor-pointer ${
                          active
                            ? "border-[#E02874] bg-[#E02874] text-white shadow-2xs"
                            : "border-slate-200 bg-white text-slate-700 hover:border-pink-300"
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={input.planNumber || 1}
                    onChange={(e) => update("planNumber", Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 rounded-xl border border-slate-200 p-2.5 text-center text-xs font-black text-slate-800 outline-none focus:border-[#E02874]"
                    title="ระบุเลขลำดับแผนการจัดการเรียนรู้"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">
                หัวข้อ/เรื่องที่ต้องการสอน <span className="text-[#E02874]">* ระบุหัวข้อ</span>:
              </label>
              <input
                type="text"
                value={input.topic}
                onChange={(e) => {
                  const value = e.target.value;
                  updateMany(
                    !input.title || input.title === input.topic
                      ? { topic: value, title: value }
                      : { topic: value }
                  );
                }}
                placeholder="เช่น มาตราตัวสะกดแม่กบ, การหา ค.ร.น., เซลล์พืชและเซลล์สัตว์, สัตว์โลก..."
                className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs font-bold text-slate-800 outline-none transition focus:border-[#E02874] focus:ring-2 focus:ring-pink-100"
              />

              {/* ผังแนะนำลำดับแผนการจัดการเรียนรู้ต่อเนื่องประจำหน่วย (Unit Sequence Quick-Picker) */}
              {input.topic.trim().length >= 2 && (
                <div className="mt-2.5 rounded-2xl border border-pink-100 bg-pink-50/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-black text-[#E02874]">
                    <span>🗺️ แนะนำลำดับแผนต่อเนื่องในหน่วยเดียวกัน (คลิกเพื่อเลือกแผนลำดับที่ต้องการสอน):</span>
                    <span className="text-[10px] font-bold text-slate-500">รองรับการสร้างต่อเนื่อง แผนที่ 1 → 5</span>
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {getUnitSequenceRoadmap(
                      input.topic,
                      input.subject || "วิทยาศาสตร์และเทคโนโลยี",
                      input.gradeLevel || "ป.4",
                      input.planNumber || 1
                    )
                      .slice(0, 4)
                      .map((step) => {
                        const isSelected = (input.planNumber || 1) === step.planNumber;
                        return (
                          <button
                            key={step.planNumber}
                            type="button"
                            onClick={() => {
                              onChangeInput({
                                ...input,
                                planNumber: step.planNumber,
                                topic: step.topicTitle,
                                title: step.topicTitle,
                                pedagogy: input.pedagogy || step.recommendedPedagogy,
                              });
                            }}
                            className={`flex items-start gap-2 rounded-xl border p-2 text-left text-[11px] transition cursor-pointer ${
                              isSelected
                                ? "border-[#E02874] bg-white font-bold text-slate-900 shadow-2xs"
                                : "border-pink-100/80 bg-white/70 text-slate-600 hover:border-pink-300 hover:bg-white"
                            }`}
                          >
                            <span
                              className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black ${
                                isSelected ? "bg-[#E02874] text-white" : "bg-pink-100 text-[#E02874]"
                              }`}
                            >
                              แผนที่ {step.planNumber}
                            </span>
                            <span className="line-clamp-1 flex-1">{step.topicTitle}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">จำนวนเวลาสอน:</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {durationOptions.map((opt) => {
                  const active = input.timeLabel === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        updateMany({
                          timeLabel: opt,
                          teachingDuration: opt,
                          hours: resolveLessonPlanHours({ timeLabel: opt, hours: input.hours }),
                        });
                      }}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                        active
                          ? "bg-[#E02874] text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-pink-300"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════
             2. มาตรฐานการเรียนรู้และตัวชี้วัด (ตามหลักสูตรแกนกลางฯ 2551)
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-[#E02874] text-xs font-black text-white">
                2
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900 sm:text-base">
                  มาตรฐานการเรียนรู้และตัวชี้วัด (ตามหลักสูตรแกนกลางฯ 2551)
                </h2>
                <p className="text-xs text-slate-500">
                  เลือกมาตรฐานการเรียนรู้ก่อน เพื่อแสดงและเลือกตัวชี้วัดที่เกี่ยวข้อง
                </p>
              </div>
            </div>
            <span className="rounded-full bg-pink-50 px-3 py-1 text-[11px] font-bold text-[#E02874]">
              {input.standards.length} มาตรฐาน | {input.indicators.length} ตัวชี้วัด
            </span>
          </div>

          {/* Search Box */}
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={standardSearch}
              onChange={(e) => setStandardSearch(e.target.value)}
              placeholder="🔍 ค้นหามาตรฐาน..."
              className="w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>

          {/* Standard Cards */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {filteredStandards.map((std) => {
              const selected = input.standards.includes(std.code);
              return (
                <div
                  key={std.code}
                  onClick={() => toggleStandard(std.code)}
                  className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                    selected
                      ? "border-[#E02874] bg-pink-50/40 shadow-2xs ring-1 ring-[#E02874]"
                      : "border-slate-200 bg-white hover:border-pink-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">{std.title}</span>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => {}}
                      className="mt-0.5 accent-[#E02874]"
                    />
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                    {std.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Indicators Section */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <label className="text-xs font-bold text-slate-700">
              ตัวชี้วัดที่เลือก ({input.indicators.length} รายการ):
            </label>

            {/* Selected Chips */}
            {input.indicators.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {input.indicators.map((ind) => (
                  <span
                    key={ind}
                    className="inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50/70 px-3 py-1 text-[11px] font-bold text-[#E02874]"
                  >
                    <span>{ind}</span>
                    <button
                      type="button"
                      onClick={() => toggleIndicator(ind)}
                      className="hover:opacity-75"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Indicators matching current standards */}
            <div className="mt-3 space-y-2">
              {SAMPLE_INDICATORS.filter(
                (item) =>
                  input.standards.includes(item.standardCode) &&
                  (item.gradeLevel === input.gradeLevel || item.gradeLevel === "all")
              ).map((item) => {
                const checked = input.indicators.includes(item.code);
                return (
                  <label
                    key={item.code}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                      checked
                        ? "border-[#E02874] bg-pink-50/30"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIndicator(item.code)}
                      className="mt-0.5 accent-[#E02874]"
                    />
                    <div>
                      <span className="font-black text-slate-800">{item.code}: </span>
                      <span className="text-slate-600">{item.description}</span>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Custom Indicator Input */}
            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={customIndicator}
                onChange={(e) => setCustomIndicator(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustomIndicator()}
                placeholder="หรือพิมพ์ตัวชี้วัดกำหนดเอง เช่น ท 1.1 ป.1/3, ว 1.1 ม.2/1..."
                className="w-full rounded-2xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-[#E02874]"
              />
              <button
                type="button"
                onClick={addCustomIndicator}
                className="inline-flex shrink-0 items-center gap-1 rounded-2xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>เพิ่ม</span>
              </button>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════
             3. จุดประสงค์การเรียนรู้ (K-P-A) และภาพในชั้นเรียน (เว้นว่างได้)
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#E02874] text-xs font-black text-white">
              3
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 sm:text-base">
                จุดประสงค์การเรียนรู้ (K-P-A) และภาพในชั้นเรียน
              </h2>
              <p className="text-xs text-slate-500">
                ระบุเป้าหมายการเรียนรู้แยกตามด้านความรู้ ทักษะ เจตคติ (เว้นว่างได้)
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  <span className="font-black text-blue-600">K</span> ด้านความรู้ (Knowledge):
                </label>
                <span className="text-[11px] text-slate-400">เว้นว่างได้</span>
              </div>
              <input
                type="text"
                value={input.objectiveK}
                onChange={(e) => update("objectiveK", e.target.value)}
                placeholder="เช่น อธิบายลักษณะของคำในมาตราแม่กมได้ถูกต้อง, ระบุชื่อพืชและสัตว์รอบตัว..."
                className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-[#E02874]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  <span className="font-black text-emerald-600">P</span> ด้านทักษะ/กระบวนการ (Practice/Process):
                </label>
                <span className="text-[11px] text-slate-400">เว้นว่างได้</span>
              </div>
              <input
                type="text"
                value={input.objectiveP}
                onChange={(e) => update("objectiveP", e.target.value)}
                placeholder="เช่น สามารถจำแนกและเขียนสะกดคำในมาตราแม่กมได้ถูกต้อง, ทำการทดลองและบันทึกผล..."
                className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-[#E02874]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  <span className="font-black text-amber-600">A</span> ด้านเจตคติ/คุณลักษณะ (Attitude):
                </label>
                <span className="text-[11px] text-slate-400">เว้นว่างได้</span>
              </div>
              <input
                type="text"
                value={input.objectiveA}
                onChange={(e) => update("objectiveA", e.target.value)}
                placeholder="เช่น มีความกระตือรือร้น ใฝ่เรียนรู้ และให้ความร่วมมือในการทำงานกลุ่ม..."
                className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-[#E02874]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  สิ่งที่ครูอยากให้เกิดขึ้นในห้องเรียน (โปรดระบุถ้ามี):
                </label>
                <span className="text-[11px] text-slate-400">เว้นว่างได้</span>
              </div>
              <textarea
                rows={2}
                value={input.classroomVision}
                onChange={(e) => update("classroomVision", e.target.value)}
                placeholder="เช่น นักเรียนได้ลงมือปฏิบัติจริง กล้าคิดกล้าซักถาม บรรยากาศสนุกสนาน ทุกคนมีส่วนร่วมในการสร้างชิ้นงานนวัตกรรมแก้ปัญหา..."
                className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-[#E02874]"
              />
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════
             4. คุณลักษณะอันพึงประสงค์ & แนวทางการจัดการเรียนรู้
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#E02874] text-xs font-black text-white">
              4
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 sm:text-base">
                คุณลักษณะอันพึงประสงค์ & แนวทางการจัดการเรียนรู้
              </h2>
              <p className="text-xs text-slate-500">
                เลือกรูปแบบกิจกรรมและคุณลักษณะเพื่อให้ AI จัดลำดับขั้นตอนตามแนวทางนั้น
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700">คุณลักษณะอันพึงประสงค์ (8 ประการ):</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {DESIRED_CHARACTERISTICS.map((ch) => {
                  const active = input.characteristics.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleCharacteristic(ch)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        active
                          ? "bg-[#E02874] text-white shadow-2xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-pink-300"
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">เลือกรูปแบบแนวการจัดการเรียนรู้:</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {PEDAGOGIES.map((p) => {
                  const active = input.pedagogy === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => update("pedagogy", p)}
                      className={`rounded-2xl border px-4 py-2 text-xs font-bold transition ${
                        active
                          ? "border-[#E02874] bg-[#E02874] text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-pink-300"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════
             5. บริบทห้องเรียน การบูรณาการ & ทักษะศตวรรษที่ 21
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#E02874] text-xs font-black text-white">
              5
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 sm:text-base">
                บริบทห้องเรียน การบูรณาการ & ทักษะศตวรรษที่ 21
              </h2>
              <p className="text-xs text-slate-500">
                ข้อมูลสภาพแวดล้อมเพื่อช่วยให้ AI วางแผนกิจกรรมได้อย่างสมจริง
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-700">บริบทของห้องเรียนและอุปกรณ์:</label>
                <select
                  value={input.classroomContext}
                  onChange={(e) => update("classroomContext", e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-800 outline-none focus:border-[#E02874]"
                >
                  <option value="">— ไม่ระบุ (AI จะไม่ได้รับข้อมูลบริบทห้อง) —</option>
                  {CLASSROOM_CONTEXTS.map((ctx) => (
                    <option key={ctx} value={ctx}>{ctx}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">การบูรณาการกับวิชาอื่น:</label>
                <select
                  value={input.integrationSubject}
                  onChange={(e) => update("integrationSubject", e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-800 outline-none focus:border-[#E02874]"
                >
                  <option value="">— ไม่ระบุ —</option>
                  {CROSS_INTEGRATIONS.map((ci) => (
                    <option key={ci} value={ci}>{ci}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">ทักษะในศตวรรษที่ 21 ที่เน้น (ถ้ามี):</label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {SKILLS_21ST.map((sk) => {
                  const active = input.skills21?.includes(sk.name);
                  return (
                    <label
                      key={sk.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs transition ${
                        active
                          ? "border-[#E02874] bg-pink-50/40 text-[#E02874] font-bold"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleSkill21(sk.name)}
                        className="mt-0.5 accent-[#E02874]"
                      />
                      <span>{sk.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════
             6. ชิปแนวทางการจัดทำแผน & รีเควสพิเศษ
        ══════════════════════════════════════════════════ */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-7">
          <h2 className="text-sm font-black text-slate-900 sm:text-base">
            6. แนวทางเฉพาะเจาะจง & รีเควสพิเศษถึง AI
          </h2>
          <p className="text-xs text-slate-500">เลือกชิปแนวทาง หรือพิมพ์สั่งงานเพิ่มเติมได้ตามสะดวก</p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.keys(DIRECTION_TAGS).map((tag) => {
              const active = input.directionTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleDirectionTag(tag)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                    active
                      ? "border-[#E02874] bg-[#E02874] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-pink-300"
                  }`}
                >
                  {active ? "✓ " : "+ "}
                  {tag}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <textarea
              rows={2}
              value={input.customRequest ?? input.extraDetails}
              onChange={(e) => {
                updateMany({ customRequest: e.target.value, extraDetails: e.target.value });
              }}
              placeholder="เช่น อยากเน้นเกม Active Learning, เพิ่มใบงานระบายสี, จัดกลุ่มแบบ 4 คน..."
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-[#E02874]"
            />
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════
           BOTTOM MASTER ACTION CARD (ตรงตาม Reel 4 Frame 7 เป๊ะๆ)
      ══════════════════════════════════════════════════ */}
      <div className="mt-8 rounded-3xl border-2 border-pink-200 bg-white p-6 shadow-md shadow-pink-500/10 sm:p-8">
        {/* Model Switcher Banner */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3 border border-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black text-slate-700 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-rose-500" />
              <span>โหมด AI:</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-black text-rose-800">
              {providerInfo.label}
            </span>
            <span
              data-testid="ai-provider-access"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800"
            >
              ✓ {providerInfo.access}
            </span>
            <p data-testid="ai-provider-route" className="basis-full text-[10px] text-slate-500">
              เส้นทางจริง: {providerInfo.route}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {(["gemini", "deepseek", "pollinations"] as const).map((m) => {
              const active = aiProvider === m;
              const labels = {
                gemini: "⚡ Gemini",
                deepseek: "🧠 DeepSeek",
                pollinations: "☁️ Pollinations",
              };
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    sound.playPop();
                    onSelectAiProvider?.(m);
                  }}
                  className={`rounded-xl px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                    active
                      ? "bg-rose-500 text-white shadow-2xs"
                      : "bg-white text-slate-600 hover:bg-slate-200/80 border border-slate-200"
                  }`}
                >
                  {labels[m]}
                </button>
              );
            })}
            {onOpenAiEngineModal && (
              <button
                type="button"
                onClick={onOpenAiEngineModal}
                className="ml-1 text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                ⚙️ รายละเอียด
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <h2 className="text-base font-black text-slate-900 sm:text-lg">
              พร้อมสร้างแผนการจัดการเรียนรู้แล้วหรือยัง?
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              กดคัดลอกคำสั่ง AI ด้านล่าง แล้วนำไปวางใน ChatGPT, Claude หรือ Gemini ได้ทันที หรือให้ระบบสร้างให้ทันที!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#E02874] px-5 py-3 text-xs font-black text-white shadow-md shadow-pink-500/25 transition hover:bg-[#C91F64] active:scale-95"
            >
              {copiedPrompt ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>คัดลอกคำสั่งเรียบร้อยแล้ว!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>คัดลอกคำสั่ง AI</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isLoading || !canGenerate}
              onClick={onGenerateAI}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-[#E02874] px-5 py-3 text-xs font-black text-white shadow-md shadow-rose-600/25 transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>กำลังร่างแผน 10 หน้า...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>⚡ สร้างทันทีด้วย AI ในระบบ</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* AI Direct Links & Import (ตรงตาม Reel 4 Frame 7) */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500">เปิดไปยัง AI เพื่อวางคำสั่งได้ทันที:</span>
            <a
              href="https://chatgpt.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-emerald-600"
            >
              <span>ChatGPT</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://claude.ai"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-amber-600"
            >
              <span>Claude</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://gemini.google.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-blue-600"
            >
              <span>Gemini</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDocUploadModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>📎 สกัดจากไฟล์แผน/คู่มือ อจท. (PDF, ภาพ)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-pink-200 bg-pink-50/60 px-3.5 py-1.5 text-xs font-bold text-[#E02874] transition hover:bg-pink-100"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>📥 นำเข้าแผนจาก ChatGPT / วางข้อความ</span>
            </button>
            <button
              type="button"
              onClick={onSaveDraft}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              💾 บันทึกแบบร่าง
            </button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
           DOCUMENT UPLOAD & ANALYSIS MODAL
      ══════════════════════════════════════════════════ */}
      {showDocUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-blue-100 text-blue-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    📎 สกัดข้อมูลจากไฟล์แผน / คู่มือครู อจท.
                  </h3>
                  <p className="text-xs text-slate-500">
                    อัปโหลดไฟล์ PDF โครงสร้างหน่วย หรือภาพชีทการสอน เพื่อให้ AI ดึงตัวชี้วัดและสาระสำคัญใส่ฟอร์มให้อัตโนมัติ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDocUploadModal(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <label className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-6 text-center cursor-pointer hover:bg-blue-50/70 transition">
                <Upload className="h-8 w-8 text-blue-500 mb-2" />
                <span className="text-xs font-black text-slate-700">
                  {docFile ? docFile.name : "คลิกเพื่อเลือกไฟล์ หรือลากไฟล์มาวางที่นี่"}
                </span>
                <span className="mt-1 text-[11px] text-slate-400">
                  รองรับไฟล์ PDF, Word (.docx), หรือรูปภาพชีทเรียน (PNG, JPG)
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setDocFile(file);
                  }}
                />
              </label>

              {docFile && (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-2.5 border border-slate-200">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-700 truncate">{docFile.name}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      ({(docFile.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocFile(null)}
                    className="text-xs text-rose-500 hover:underline"
                  >
                    ลบไฟล์
                  </button>
                </div>
              )}

              {docAnalysisError && (
                <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700 border border-rose-200">
                  ⚠️ {docAnalysisError}
                </p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowDocUploadModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!docFile || isAnalyzingDoc}
                onClick={handleAnalyzeDocument}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-black text-white shadow-sm hover:bg-blue-700 disabled:opacity-40"
              >
                {isAnalyzingDoc ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Gemini กำลังอ่านไฟล์...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>วิเคราะห์และกรอกลงฟอร์มทันที</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
           IMPORT MODAL
      ══════════════════════════════════════════════════ */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  📥 นำเข้าแผนการจัดการเรียนรู้จาก ChatGPT / Claude
                </h3>
                <p className="text-xs text-slate-500">
                  วางข้อความที่ได้จาก AI ลงในช่องด้านล่าง ระบบจะจัดเป็น 10 การ์ดมาตรฐาน พร้อมเข้าสู่โหมดแก้ไขและส่งออก Word ได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <textarea
                rows={10}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="วางข้อความแผนการจัดการเรียนรู้ที่คัดลอกมาจาก ChatGPT ที่นี่... (เช่น 1. มาตรฐานการเรียนรู้..., 2. สาระสำคัญ...)"
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-[#E02874]"
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!importText.trim()}
                onClick={handleExecuteImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E02874] px-5 py-2 text-xs font-black text-white shadow-sm hover:bg-[#C91F64] disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>แปลงเป็นแผน 10 การ์ดทันที</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
