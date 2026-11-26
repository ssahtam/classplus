"use client";

// 📌 หน้าที่: คลังโครงสร้างหลักสูตรและหน่วยการเรียนรู้มาตรฐานหลักสูตรแกนกลาง & อจท. (Curriculum & Unit Hub)
// แสดงหน่วยการเรียนรู้จริง 1-10 พร้อมปุ่มเปิดดูแผน, ส่งให้ AI ต่อยอด, และสั่งการบ้านลงห้องเรียนทันที

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CURRICULUM_COURSES,
  type CurriculumCourse,
  type CurriculumUnit,
} from "@/lib/curriculum-data";
import { sound } from "@/lib/sound";
import {
  BookOpen,
  Search,
  Sparkles,
  ArrowRight,
  FileText,
  Download,
  Printer,
  X,
  CheckCircle2,
  Clock,
  Layers,
  GraduationCap,
  ListChecks,
  Compass,
  FileCheck2,
  ExternalLink,
  ChevronRight,
} from "lucide-react";

interface CurriculumHubProps {
  onSendToAi: (unit: CurriculumUnit, course: CurriculumCourse) => void;
}

export function CurriculumHub({ onSendToAi }: CurriculumHubProps) {
  const router = useRouter();
  const [selectedCourseId, setSelectedCourseId] = useState<string>("thai-p2-aksorn");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [inspectingUnit, setInspectingUnit] = useState<CurriculumUnit | null>(null);

  const selectedCourse =
    CURRICULUM_COURSES.find((c) => c.id === selectedCourseId) || CURRICULUM_COURSES[0];

  const filteredCourses = CURRICULUM_COURSES.filter((c) => {
    const matchCat = selectedCategory === "all" || c.category === selectedCategory;
    const matchSearch =
      !searchQuery.trim() ||
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.subject.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleDownloadWord = (unit: CurriculumUnit) => {
    sound.playSuccess();
    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>${unit.title}</title>
      <style>
        body { font-family: 'TH Sarabun PSK', 'TH Sarabun New', Angsana, sans-serif; font-size: 16pt; line-height: 1.5; padding: 2cm; }
        h1 { font-size: 20pt; text-align: center; font-weight: bold; }
        h2 { font-size: 18pt; font-weight: bold; margin-top: 15pt; border-bottom: 1px solid #000; }
        p, li { font-size: 16pt; }
      </style>
      </head>
      <body>
        <h1>แผนการจัดการเรียนรู้มาตรฐานหลักสูตรแกนกลาง & อจท.</h1>
        <p style="text-align: center;"><b>${selectedCourse.title} (${selectedCourse.code})</b></p>
        <p style="text-align: center;">กลุ่มสาระการเรียนรู้${selectedCourse.subject} ระดับชั้น${selectedCourse.grade} เวลา ${unit.hours} ชั่วโมง</p>
        <hr/>
        <h2>1. ชื่อหน่วยการเรียนรู้</h2>
        <p><b>${unit.title}</b> (${unit.subtitle})</p>
        <h2>2. มาตรฐานการเรียนรู้และตัวชี้วัด</h2>
        <ul>${unit.indicators.map((ind) => `<li>${ind}</li>`).join("")}</ul>
        <h2>3. สาระสำคัญ / ความคิดรวบยอด</h2>
        <p>${unit.keyConcept}</p>
        <h2>4. จุดประสงค์การเรียนรู้</h2>
        <ul>${unit.learningObjectives.map((obj) => `<li>${obj}</li>`).join("")}</ul>
        <h2>5. กิจกรรมการจัดการเรียนรู้ (Active Learning)</h2>
        <ol>${unit.sampleActivities.map((act) => `<li>${act}</li>`).join("")}</ol>
        <h2>6. สื่อและแหล่งการเรียนรู้</h2>
        <ul>${unit.worksheets.map((ws) => `<li>${ws}</li>`).join("")}</ul>
        <h2>7. การวัดและประเมินผล</h2>
        <ul>${unit.assessmentMethods.map((m) => `<li>${m}</li>`).join("")}</ul>
      </body>
      </html>
    `;
    const blob = new Blob([content], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `แผนการสอน_${selectedCourse.code}_${unit.title}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* ─── Hero Overview Card ─── */}
      <section className="relative overflow-hidden rounded-[2.5rem] border-2 border-rose-200/90 bg-gradient-to-br from-rose-500 via-rose-600 to-amber-500 p-6 sm:p-10 text-white shadow-soft-xl">
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-60 w-60 rounded-full bg-amber-300/20 blur-2xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1 text-xs font-black backdrop-blur-md">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span>คลังแผนการสอนและโครงสร้างรายวิชาอิงสำนักพิมพ์ อจท. & หลักสูตรแกนกลาง</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              คลังหลักสูตร & แผนการสอนมาตรฐาน 📚
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-rose-50/90">
              รวบรวมโครงสร้างรายวิชาและหน่วยการเรียนรู้จริงตามแบบเรียนมาตรฐานหลักสูตรและ อจท. (เช่น ภาษาไทย ป.2 ครบทั้ง 10 หน่วย) คุณครูสามารถเปิดดูแผน, ให้ AI ช่วยขยายกิจกรรม, หรือส่งเป็นการบ้านลงห้องเรียนได้ในคลิกเดียว
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-white/30 bg-white/15 px-4 py-3 backdrop-blur-md text-center min-w-[110px]">
              <span className="block text-2xl font-black text-amber-200">10 หน่วย</span>
              <span className="text-[11px] font-bold text-rose-100">ภาษาไทย ป.2 ครบ</span>
            </div>
            <div className="rounded-2xl border border-white/30 bg-white/15 px-4 py-3 backdrop-blur-md text-center min-w-[110px]">
              <span className="block text-2xl font-black text-amber-200">200 ชม.</span>
              <span className="text-[11px] font-bold text-rose-100">เวลาเรียนต่อปี</span>
            </div>
            <div className="rounded-2xl border border-white/30 bg-white/15 px-4 py-3 backdrop-blur-md text-center min-w-[110px]">
              <span className="block text-2xl font-black text-emerald-300">100%</span>
              <span className="text-[11px] font-bold text-rose-100">ตรงตัวชี้วัดหลักสูตร</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Search & Category Selector ─── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-soft-sm backdrop-blur-md">
        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "all", label: "ทุกกลุ่มสาระ" },
            { key: "thai", label: "ภาษาไทย 📖" },
            { key: "math", label: "คณิตศาสตร์ 🔢" },
            { key: "science", label: "วิทยาศาสตร์ & AI 🔬" },
            { key: "english", label: "ภาษาอังกฤษ 🇬🇧" },
            { key: "social", label: "สังคมศึกษา 🌏" },
          ].map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.key);
                sound.playPop();
              }}
              className={`rounded-2xl px-4 py-2 text-xs font-black transition ${
                selectedCategory === cat.key
                  ? "bg-rose-500 text-white shadow-soft"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาวิชา เช่น ภาษาไทย ป.2, ท12101..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-rose-400 focus:bg-white focus:outline-none transition shadow-2xs"
          />
        </div>
      </div>

      {/* ─── Course Horizontal Selector Cards ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredCourses.map((c) => {
          const isSelected = c.id === selectedCourseId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCourseId(c.id);
                sound.playPop();
              }}
              className={`group flex items-start gap-3.5 rounded-3xl border-2 p-4 text-left transition-all ${
                isSelected
                  ? "border-rose-500 bg-rose-50/70 shadow-md ring-2 ring-rose-300"
                  : "border-slate-200/90 bg-white hover:border-rose-200 hover:bg-slate-50"
              }`}
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white shadow-2xs p-1 border border-slate-100">
                <img src={c.coverImage} alt="" className="h-full w-full object-contain drop-shadow-xs" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-md bg-rose-100 px-1.5 py-0.2 text-[10px] font-black text-rose-800">
                    {c.code}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">{c.grade}</span>
                </div>
                <h4 className="mt-1 text-xs font-black text-slate-900 truncate group-hover:text-rose-600 transition">
                  {c.title}
                </h4>
                <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                  {c.units.length} หน่วยการเรียนรู้ • {c.totalHours} ชม.
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ─── Active Course Detail & Units Deck ─── */}
      <div className="rounded-[2.5rem] border border-slate-200/90 bg-white/95 p-6 sm:p-8 shadow-soft-sm backdrop-blur-md space-y-6">
        {/* Course Banner Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-rose-50 border border-rose-200/80 p-2 shadow-2xs">
              <img src={selectedCourse.coverImage} alt="" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-900">
                  {selectedCourse.title}
                </h2>
                <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-black text-emerald-800">
                  พร้อมใช้งาน
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                รหัสวิชา {selectedCourse.code} • ระดับชั้น{selectedCourse.grade} • อ้างอิง {selectedCourse.publisher}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600">
              รวม {selectedCourse.units.length} หน่วย ({selectedCourse.totalHours} ชม.)
            </span>
          </div>
        </div>

        {/* Units Cards Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Layers className="h-5 w-5 text-rose-500" />
              <span>รายการหน่วยการเรียนรู้ทั้งหมด ({selectedCourse.units.length} หน่วย)</span>
            </h3>
            <span className="text-xs text-slate-400">
              คลิกเพื่อดูรายละเอียด, ส่งให้ AI ต่อยอด, หรือสั่งการบ้าน
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {selectedCourse.units.map((unit) => (
              <div
                key={unit.unitNumber}
                className="group relative rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-rose-300 hover:shadow-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-lg bg-rose-100 text-xs font-black text-rose-800">
                        {unit.unitNumber}
                      </span>
                      <h4 className="text-sm font-black text-slate-900 group-hover:text-rose-600 transition">
                        {unit.title}
                      </h4>
                    </div>
                    <p className="mt-1 text-xs font-bold text-slate-500">
                      {unit.subtitle}
                    </p>
                  </div>

                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-600">
                    <Clock className="h-3 w-3 text-slate-400" />
                    <span>{unit.hours} ชม.</span>
                  </span>
                </div>

                {/* Key Concept Preview */}
                <p className="mt-3 text-xs leading-relaxed text-slate-600 line-clamp-2 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <span className="font-bold text-slate-700">สาระสำคัญ:</span> {unit.keyConcept}
                </p>

                {/* Indicators Pill */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {unit.indicators.map((ind, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900 line-clamp-1"
                    >
                      {ind}
                    </span>
                  ))}
                </div>

                {/* 3 Action Buttons */}
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectingUnit(unit);
                      sound.playPop();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-black text-slate-700 hover:bg-slate-50 transition active:scale-95"
                    title="เปิดดูแผนมาตรฐานและดาวน์โหลด"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                    <span>ดูแผน</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playSuccess();
                      onSendToAi(unit, selectedCourse);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 py-2 text-xs font-black text-white shadow-2xs hover:brightness-105 transition active:scale-95"
                    title="นำหน่วยนี้ไปให้ AI ขยายแผนและสร้างกิจกรรมแบบละเอียด"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-200" />
                    <span>AI เจนแผน</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playPop();
                      router.push(
                        `/dashboard/assignments?new=1&title=${encodeURIComponent(
                          `การบ้าน: ${unit.title}`
                        )}&instructions=${encodeURIComponent(
                          `ให้นักเรียนทำแบบฝึกหัดเรื่อง ${unit.subtitle} ตามมาตรฐาน ${unit.indicators.join(", ")}`
                        )}&category=homework`
                      );
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 py-2 text-xs font-black text-blue-700 hover:bg-blue-100 transition active:scale-95"
                    title="สั่งการบ้านจากหน่วยนี้เข้าห้องเรียนทันที"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>สั่งการบ้าน</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Unit Detail Modal / Dialog ─── */}
      {inspectingUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/65 backdrop-blur-md animate-fade-in">
          <div className="absolute inset-0" onClick={() => setInspectingUnit(null)} />

          <div
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2.5rem] border-2 border-rose-300 bg-white p-6 sm:p-8 shadow-2xl text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 mb-5">
              <div>
                <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-black text-rose-800">
                  {selectedCourse.code} • {selectedCourse.grade}
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-1">
                  {inspectingUnit.title}
                </h3>
                <p className="text-xs font-bold text-slate-500">
                  {inspectingUnit.subtitle} ({inspectingUnit.hours} ชั่วโมง)
                </p>
              </div>

              <button
                type="button"
                onClick={() => setInspectingUnit(null)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 text-xs leading-relaxed text-slate-700">
              <div>
                <h4 className="font-black text-slate-900 mb-1 text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>มาตรฐานการเรียนรู้และตัวชี้วัด</span>
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-600">
                  {inspectingUnit.indicators.map((ind, i) => (
                    <li key={i}>{ind}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-amber-50/80 p-3.5 border border-amber-200/80">
                <h4 className="font-black text-amber-950 mb-1">สาระสำคัญ / ความคิดรวบยอด</h4>
                <p className="text-amber-900">{inspectingUnit.keyConcept}</p>
              </div>

              <div>
                <h4 className="font-black text-slate-900 mb-1 text-sm">จุดประสงค์การเรียนรู้</h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-600">
                  {inspectingUnit.learningObjectives.map((obj, i) => (
                    <li key={i}>{obj}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-black text-slate-900 mb-1 text-sm">ตัวอย่างกิจกรรมการเรียนรู้ (Active Learning)</h4>
                <ol className="list-decimal pl-5 space-y-1 text-slate-600">
                  {inspectingUnit.sampleActivities.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h4 className="font-black text-slate-900 mb-1 text-sm">สื่อการเรียนรู้และใบงาน</h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-600">
                  {inspectingUnit.worksheets.map((ws, i) => (
                    <li key={i}>{ws}</li>
                  ))}
                </ul>
              </div>

              {inspectingUnit.testSampleQuestion && (
                <div className="rounded-2xl bg-blue-50/70 p-3.5 border border-blue-200/80 space-y-1.5">
                  <h4 className="font-black text-blue-950 text-xs">ตัวอย่างข้อสอบประจำหน่วย</h4>
                  <p className="font-bold text-blue-900">{inspectingUnit.testSampleQuestion.question}</p>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {inspectingUnit.testSampleQuestion.choices.map((ch, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                          idx === inspectingUnit.testSampleQuestion!.answer
                            ? "bg-emerald-100 text-emerald-800 font-bold border border-emerald-300"
                            : "bg-white text-slate-600 border border-slate-200"
                        }`}
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => handleDownloadWord(inspectingUnit)}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-800 hover:bg-slate-50 transition active:scale-95 shadow-2xs"
              >
                <Download className="h-4 w-4 text-blue-600" />
                <span>ดาวน์โหลดแผน (.doc Word)</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playSuccess();
                    setInspectingUnit(null);
                    onSendToAi(inspectingUnit, selectedCourse);
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-xs font-black text-white shadow-soft transition hover:brightness-105 active:scale-95"
                >
                  <Sparkles className="h-4 w-4 text-amber-200" />
                  <span>ให้ AI ขยายแผนฉบับเต็ม</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
