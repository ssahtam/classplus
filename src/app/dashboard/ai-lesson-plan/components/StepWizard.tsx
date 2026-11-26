"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Layers,
  Sparkles,
  Target,
  Wand2,
} from "lucide-react";
import {
  GRADE_LEVELS,
  PEDAGOGIES,
  SUBJECTS,
  type LessonPlanInput,
} from "@/lib/lesson-plan";
import {
  CORE_COMPETENCIES,
  DESIRED_CHARACTERISTICS,
  SUBJECT_STANDARDS,
  SAMPLE_INDICATORS,
  DIRECTION_TAGS,
} from "@/lib/curriculum-standards";
import { resolveLessonPlanHours } from "@/lib/lesson-plan-directives";

interface StepWizardProps {
  input: LessonPlanInput;
  onChangeInput: (newInput: LessonPlanInput) => void;
  onFinish: (triggerAi: boolean) => void;
  onCancel: () => void;
  isLoading: boolean;
}

export function StepWizard({
  input,
  onChangeInput,
  onFinish,
  onCancel,
  isLoading,
}: StepWizardProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [standardSearch, setStandardSearch] = useState("");
  const [customIndicator, setCustomIndicator] = useState("");

  const update = <K extends keyof LessonPlanInput>(field: K, value: LessonPlanInput[K]) => {
    onChangeInput({ ...input, [field]: value });
  };
  // DOC-6: แก้หลายช่องพร้อมกันในครั้งเดียว (เรียก update ซ้อนกันจะทับค่าก่อนหน้าเพราะใช้ input ชุดเดิม)
  const updateMany = (patch: Partial<LessonPlanInput>) => {
    onChangeInput({ ...input, ...patch });
  };

  const steps = [
    { num: 1, title: "ข้อมูลทั่วไป" },
    { num: 2, title: "มาตรฐาน/ตัวชี้วัด" },
    { num: 3, title: "สาระและจุดประสงค์ KPA" },
    { num: 4, title: "กิจกรรมการเรียนรู้" },
    { num: 5, title: "สื่อและการวัดผล" },
  ];

  // Helper for Standards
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

  const toggleCompetency = (comp: string) => {
    const has = input.competencies.includes(comp);
    update("competencies", has ? input.competencies.filter((c) => c !== comp) : [...input.competencies, comp]);
  };

  const toggleCharacteristic = (ch: string) => {
    const has = input.characteristics.includes(ch);
    update("characteristics", has ? input.characteristics.filter((c) => c !== ch) : [...input.characteristics, ch]);
  };

  const toggleDirectionTag = (tag: string) => {
    const has = input.directionTags.includes(tag);
    update("directionTags", has ? input.directionTags.filter((t) => t !== tag) : [...input.directionTags, tag]);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      {/* ─── Top Header & Cancel Button ─── */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>เปลี่ยนวิธีกรอก</span>
        </button>
        <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-extrabold text-rose-600">
          ขั้นตอนที่ {currentStep} จาก 5
        </span>
      </div>

      {/* ─── Step Progress Bar ─── */}
      <div className="mt-4 flex items-center justify-between border-b border-slate-100 pb-4">
        {steps.map((s) => {
          const isDone = s.num < currentStep;
          const isCurrent = s.num === currentStep;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setCurrentStep(s.num)}
              className={`flex flex-col items-center gap-1 transition ${
                isCurrent
                  ? "text-rose-600"
                  : isDone
                  ? "text-emerald-600"
                  : "text-slate-300 hover:text-slate-500"
              }`}
            >
              <div
                className={`grid h-8 w-8 place-items-center rounded-full text-xs font-black transition ${
                  isCurrent
                    ? "bg-rose-600 text-white shadow-sm shadow-rose-600/30 ring-4 ring-rose-100"
                    : isDone
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                {isDone ? <Check className="h-4 w-4" /> : s.num}
              </div>
              <span className="hidden text-[11px] font-bold sm:inline">{s.title}</span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════
           STEP 1: ข้อมูลทั่วไป
      ══════════════════════════════════════════════════ */}
      {currentStep === 1 && (
        <div className="mt-6 space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
          <div>
            <h2 className="text-base font-black text-slate-900">1. ข้อมูลพื้นฐานและบริบทการสอน</h2>
            <p className="text-xs text-slate-500">ระบุหัวข้อเรื่อง รายวิชา และระดับชั้นที่ต้องการสอน</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700">
                เรื่องที่ต้องการสอน (Topic) <span className="text-rose-500">*</span>:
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
                placeholder="เช่น สัตว์โลก, มาตราตัวสะกด, แรงและการเคลื่อนที่..."
                className="mt-1 w-full rounded-2xl border border-slate-200 p-3 text-xs font-semibold text-slate-800 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-700">กลุ่มสาระการเรียนรู้ (วิชา):</label>
                <select
                  value={input.subject}
                  onChange={(e) => update("subject", e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800 outline-none focus:border-rose-400"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">ระดับชั้น:</label>
                <select
                  value={input.gradeLevel}
                  onChange={(e) => update("gradeLevel", e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800 outline-none focus:border-rose-400"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-700">หน่วยการเรียนรู้:</label>
                <input
                  type="text"
                  value={input.unit}
                  onChange={(e) => update("unit", e.target.value)}
                  placeholder="เช่น หน่วยการเรียนรู้ที่ 1 สิ่งมีชีวิตรอบตัว"
                  className="mt-1 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">เวลาเรียน:</label>
                <input
                  type="text"
                  value={input.timeLabel || "1 ชั่วโมง (50 นาที)"}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateMany({
                      timeLabel: value,
                      teachingDuration: value,
                      hours: resolveLessonPlanHours({ timeLabel: value, hours: input.hours }),
                    });
                  }}
                  className="mt-1 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
           STEP 2: มาตรฐานการเรียนรู้และตัวชี้วัด
      ══════════════════════════════════════════════════ */}
      {currentStep === 2 && (
        <div className="mt-6 space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
          <div>
            <h2 className="text-base font-black text-slate-900">2. มาตรฐานการเรียนรู้และตัวชี้วัด</h2>
            <p className="text-xs text-slate-500">
              เลือกมาตรฐานและตัวชี้วัดตามหลักสูตรแกนกลางฯ 2551 (ปรับปรุง 2560) สำหรับวิชา {input.subject}
            </p>
          </div>

          <div>
            <input
              type="search"
              value={standardSearch}
              onChange={(e) => setStandardSearch(e.target.value)}
              placeholder="ค้นหามาตรฐาน เช่น ว 1.1, ท 1.1, ค 1.1..."
              className="w-full rounded-2xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
            />
          </div>

          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {filteredStandards.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                ไม่พบมาตรฐานตรงคำค้น หรือท่านสามารถพิมพ์ตัวชี้วัดเองในกล่องด้านล่าง
              </p>
            ) : (
              filteredStandards.map((std) => {
                const active = input.standards.includes(std.code);
                return (
                  <button
                    key={std.code}
                    type="button"
                    onClick={() => toggleStandard(std.code)}
                    className={`flex w-full items-start gap-2 rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-rose-300 bg-rose-50/70"
                        : "border-slate-100 bg-white hover:border-rose-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className={`mt-0.5 text-xs ${active ? "font-black text-rose-600" : "text-slate-300"}`}>
                      {active ? "☑" : "◻"}
                    </span>
                    <div className="text-xs">
                      <span className="font-bold text-slate-900">{std.code}</span> - {std.description}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">ตัวชี้วัดที่เลือก / เพิ่มเติม:</label>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={customIndicator}
                onChange={(e) => setCustomIndicator(e.target.value)}
                placeholder="พิมพ์ตัวชี้วัด เช่น ว 1.1 ป.1/1 ระบุชื่อพืชและสัตว์..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-rose-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (customIndicator.trim()) {
                    toggleIndicator(customIndicator.trim());
                    setCustomIndicator("");
                  }
                }}
                className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                เพิ่ม
              </button>
            </div>

            {input.indicators.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {input.indicators.map((ind, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                  >
                    <span>{ind}</span>
                    <button
                      type="button"
                      onClick={() => toggleIndicator(ind)}
                      className="text-rose-400 hover:text-rose-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
           STEP 3: สาระสำคัญและจุดประสงค์ K-P-A
      ══════════════════════════════════════════════════ */}
      {currentStep === 3 && (
        <div className="mt-6 space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900">3. สาระสำคัญและจุดประสงค์การเรียนรู้ (K-P-A)</h2>
              <p className="text-xs text-slate-500">สามารถพิมพ์เอง หรือให้ AI ช่วยร่างตามหัวข้อที่เลือกได้</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const topic = input.topic || "บทเรียน";
                update(
                  "classroomVision",
                  `นักเรียนเข้าใจแนวคิดสำคัญเรื่อง ${topic} และสามารถนำไปปรับใช้ในชีวิตประจำวันได้อย่างถูกต้อง`
                );
                update(
                  "objectiveK",
                  `นักเรียนสามารถอธิบายความหมายและสาระสำคัญของ ${topic} ได้อย่างถูกต้อง`
                );
                update(
                  "objectiveP",
                  `นักเรียนสามารถฝึกปฏิบัติและทำใบงานสร้างสรรค์เกี่ยวกับ ${topic} ได้อย่างครบถ้วน`
                );
                update(
                  "objectiveA",
                  `นักเรียนเห็นคุณค่าและกระตือรือร้นในการมีส่วนร่วมในกิจกรรมการเรียนรู้เรื่อง ${topic}`
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-black text-rose-700 hover:bg-rose-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>เติมข้อความตัวอย่างอัตโนมัติ</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700">สาระสำคัญ / ความคิดรวบยอด:</label>
              <textarea
                rows={3}
                value={input.classroomVision}
                onChange={(e) => update("classroomVision", e.target.value)}
                placeholder="ระบุสาระสำคัญที่ต้องการให้นักเรียนเข้าใจ..."
                className="mt-1 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-black text-rose-700">K ด้านความรู้ (Knowledge):</label>
                <input
                  type="text"
                  value={input.objectiveK}
                  onChange={(e) => update("objectiveK", e.target.value)}
                  placeholder="เช่น นักเรียนสามารถบอกสภาพแวดล้อมที่เหมาะสมต่อสัตว์ได้..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
                />
              </div>

              <div>
                <label className="text-xs font-black text-rose-700">P ด้านทักษะ/กระบวนการ (Process/Skill):</label>
                <input
                  type="text"
                  value={input.objectiveP}
                  onChange={(e) => update("objectiveP", e.target.value)}
                  placeholder="เช่น นักเรียนสามารถเขียนเชื่อมโยงและทำใบงานจำลองบ้านให้สัตว์ได้..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
                />
              </div>

              <div>
                <label className="text-xs font-black text-rose-700">A ด้านเจตคติ (Attitude):</label>
                <input
                  type="text"
                  value={input.objectiveA}
                  onChange={(e) => update("objectiveA", e.target.value)}
                  placeholder="เช่น นักเรียนเห็นคุณค่าและร่วมมือในการทำกิจกรรมกลุ่ม..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
           STEP 4: กิจกรรมการเรียนรู้ (Active Learning)
      ══════════════════════════════════════════════════ */}
      {currentStep === 4 && (
        <div className="mt-6 space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
          <div>
            <h2 className="text-base font-black text-slate-900">4. รูปแบบและกิจกรรมการเรียนรู้</h2>
            <p className="text-xs text-slate-500">เลือกรูปแบบการสอนและระบุแนวทางกิจกรรม Active Learning</p>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">รูปแบบการจัดการเรียนรู้:</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {PEDAGOGIES.map((p) => {
                const active = input.pedagogy === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => update("pedagogy", p)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-rose-500 bg-rose-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-rose-200"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">สมรรถนะสำคัญของผู้เรียน (คลิกเลือก):</label>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {CORE_COMPETENCIES.map((comp) => {
                const active = input.competencies.includes(comp.name);
                return (
                  <button
                    key={comp.name}
                    type="button"
                    onClick={() => toggleCompetency(comp.name)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                      active
                        ? "border-rose-300 bg-rose-50/80 font-bold text-slate-900"
                        : "border-slate-100 bg-slate-50/50 text-slate-600 hover:border-rose-200"
                    }`}
                  >
                    <span className={active ? "text-rose-600" : "text-slate-300"}>
                      {active ? "☑" : "◻"}
                    </span>
                    <span>{comp.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">คุณลักษณะอันพึงประสงค์ (คลิกเลือก):</label>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {DESIRED_CHARACTERISTICS.map((ch) => {
                const active = input.characteristics.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleCharacteristic(ch)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left text-xs transition ${
                      active
                        ? "border-rose-300 bg-rose-50/80 font-bold text-slate-900"
                        : "border-slate-100 bg-slate-50/50 text-slate-600 hover:border-rose-200"
                    }`}
                  >
                    <span className={active ? "text-rose-600" : "text-slate-300"}>
                      {active ? "☑" : "◻"}
                    </span>
                    <span className="truncate">{ch}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
           STEP 5: สื่อและการประเมินผล
      ══════════════════════════════════════════════════ */}
      {currentStep === 5 && (
        <div className="mt-6 space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-soft sm:p-8">
          <div>
            <h2 className="text-base font-black text-slate-900">5. สื่อและการประเมินผล & คำสั่งพิเศษ</h2>
            <p className="text-xs text-slate-500">ขั้นตอนสุดท้าย: เพิ่มสื่อการสอนหรือสิ่งที่คุณครูต้องการเน้นย้ำ</p>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">คำสั่งหรือรีเควสพิเศษถึง AI (ถ้ามี):</label>
            <textarea
              rows={3}
              value={input.customRequest ?? input.extraDetails}
              onChange={(e) => {
                updateMany({ customRequest: e.target.value, extraDetails: e.target.value });
              }}
              placeholder="เช่น อยากเน้นเกมตอบคำถาม 5 นาทีแรก, มีใบงานจับคู่รูปภาพ, เน้นกิจกรรมกลุ่ม 4 คน..."
              className="mt-1.5 w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-800 outline-none focus:border-rose-400"
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold text-slate-700">ทางลัดคำสั่งพิเศษ:</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(DIRECTION_TAGS).map((tag) => {
                const active = input.directionTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleDirectionTag(tag)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                      active
                        ? "border-rose-500 bg-rose-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-rose-300"
                    }`}
                  >
                    {active ? "✓ " : "+ "}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── Wizard Footer Buttons ─── */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          {currentStep > 1 && (
            <button
              type="button"
              onClick={() => setCurrentStep((s) => s - 1)}
              className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>ย้อนกลับ</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentStep < 5 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((s) => s + 1)}
              className="flex items-center gap-1.5 rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-slate-800"
            >
              <span>ถัดไป</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onFinish(false)}
                className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <span>บันทึกแบบร่าง</span>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onFinish(true)}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 px-6 py-2.5 text-xs font-black text-white shadow-md shadow-rose-500/25 transition hover:brightness-105 active:scale-95 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>ให้ AI เรียบเรียงเป็นแผนสมบูรณ์ (10 หน้า)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
