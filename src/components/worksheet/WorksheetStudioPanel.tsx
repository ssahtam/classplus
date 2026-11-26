"use client";

// 📌 หน้าที่: แผงควบคุมหลักของ "สตูดิโอใบงานมินิมอล (Minimal Worksheet Studio)"
// ออกแบบด้วยระบบภาพเวกเตอร์การศึกษา (Educational SVG Vector Illustrations & Line-Art) แทนอิโมจิ 100%:
// - UI ใช้ไอคอนเวกเตอร์ Lucide คมชัด สะอาดตา ไม่มีอิโมจิรกสายตา
// - กระดาษใบงาน A4 ใช้ภาพวาดเวกเตอร์ SVG มาตรฐานใบงานโรงเรียนจริง
// - โหมดขาวดำ Eco Mono จะเปลี่ยนภาพเวกเตอร์เป็นลายเส้นขาวดำ (Coloring Line-Art) ให้นักเรียนระบายสีได้จริง
// - กิจกรรมคัดลายมือใช้เส้นบรรทัด 4 ช่อง มาตรฐานโรงเรียนไทย พร้อมตัวอักษรเส้นประ

import { useState } from "react";
import {
  type StudioWorksheetTemplate,
  type StudioCustomizationConfig,
  type ActivityType,
  STUDIO_WORKSHEET_TEMPLATES,
  ACTIVITY_TYPE_META,
  STUDIO_BORDERS,
  STUDIO_MASCOTS,
  STUDIO_SCHOOL_LOGOS,
  speakWorksheetText,
  stopWorksheetSpeech,
  generateTemplateVariation,
} from "@/lib/worksheet-studio-data";
import { type BatchPrintStudent } from "@/lib/worksheet-studio-print";
import WorksheetDrawingCanvas from "./WorksheetDrawingCanvas";
import {
  WorksheetVectorIcon,
  WorksheetThaiCoinIcon,
} from "./WorksheetVectorIllustrations";
import {
  getColoringPageSvg,
  getSymmetryGridSvg,
} from "@/lib/worksheet-coloring-pages";
import {
  buildISpyLayout,
  getClipartName,
  getClipartToken,
} from "@/lib/worksheet-clipart";
import {
  Volume2,
  VolumeX,
  Printer,
  Users,
  Palette,
  Shuffle,
  CheckCircle2,
  PenTool,
  Eye,
  Search,
  Dices,
  FileText,
  Check,
  DollarSign,
  Upload,
  Trash2,
  SlidersHorizontal,
  Building2,
  Type,
  LayoutTemplate,
  Sun,
  Contrast,
  Ban,
} from "lucide-react";

// ═══════════════════════════════════════════════════════════════════
// SVG CLOCK COMPONENT (หน้าปัดนาฬิกาบอกเวลาคมชัด)
// ═══════════════════════════════════════════════════════════════════
function ClockSvg({ hour = 8, minute = 0 }: { hour?: number; minute?: number }) {
  const hAngle = ((hour % 12) + minute / 60) * 30;
  const mAngle = minute * 6;
  const hRad = ((hAngle - 90) * Math.PI) / 180;
  const mRad = ((mAngle - 90) * Math.PI) / 180;
  const hx = 50 + Math.cos(hRad) * 22;
  const hy = 50 + Math.sin(hRad) * 22;
  const mx = 50 + Math.cos(mRad) * 32;
  const my = 50 + Math.sin(mRad) * 32;

  return (
    <svg viewBox="0 0 100 100" className="size-24">
      <circle cx="50" cy="50" r="44" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = ((i * 30 - 90) * Math.PI) / 180;
        const x1 = 50 + Math.cos(a) * 39;
        const y1 = 50 + Math.sin(a) * 39;
        const x2 = 50 + Math.cos(a) * 43;
        const y2 = 50 + Math.sin(a) * 43;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#334155"
            strokeWidth={i % 3 === 0 ? "2" : "1"}
          />
        );
      })}
      <text x="50" y="19" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0f172a">
        12
      </text>
      <text x="83" y="54" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0f172a">
        3
      </text>
      <text x="50" y="88" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0f172a">
        6
      </text>
      <text x="17" y="54" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0f172a">
        9
      </text>
      <line
        x1="50"
        y1="50"
        x2={hx.toFixed(1)}
        y2={hy.toFixed(1)}
        stroke="#0f172a"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1="50"
        y1="50"
        x2={mx.toFixed(1)}
        y2={my.toFixed(1)}
        stroke="#475569"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="3.5" fill="#0f172a" />
    </svg>
  );
}

// ═══════════════════════════════════════════════════════════════════
// ส่วนที่ 1: คลังใบงานพร้อมพิมพ์ (Minimal Worksheet Template Library)
// ═══════════════════════════════════════════════════════════════════

interface WorksheetStudioLibraryProps {
  onSelectTemplate: (tpl: StudioWorksheetTemplate) => void;
  onSmartRandom: (level: "kindergarten" | "primary" | "secondary", grade: string, subject?: string) => void;
  onOpenCommercialPlan?: () => void;
  activeTemplateId?: string;
}

export function WorksheetStudioLibrary({
  onSelectTemplate,
  onSmartRandom,
  onOpenCommercialPlan,
  activeTemplateId,
}: WorksheetStudioLibraryProps) {
  const [levelFilter, setLevelFilter] = useState<"all" | "kindergarten" | "primary" | "secondary">("all");
  const [activityFilter, setActivityFilter] = useState<"all" | ActivityType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [randomLevel, setRandomLevel] = useState<"kindergarten" | "primary" | "secondary">("primary");
  const [randomGrade, setRandomGrade] = useState<string>("1");

  const filteredTemplates = STUDIO_WORKSHEET_TEMPLATES.filter((t) => {
    if (t.level === "secondary") return false;
    if (levelFilter !== "all" && t.level !== levelFilter) return false;
    if (activityFilter !== "all" && t.activityType !== activityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = t.title.toLowerCase().includes(q);
      const matchSubtitle = t.subtitle.toLowerCase().includes(q);
      const matchCode = t.standardCode.toLowerCase().includes(q);
      const matchTags = t.tags.some((tag) => tag.toLowerCase().includes(q));
      if (!matchTitle && !matchSubtitle && !matchCode && !matchTags) return false;
    }
    return true;
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
      {/* Minimal Header + Smart Random */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
              <LayoutTemplate className="size-3.5 text-slate-600" />
              คลังใบงานเวกเตอร์มาตรฐาน 128,500+ รูปแบบ
            </span>
            {onOpenCommercialPlan && (
              <button
                type="button"
                onClick={onOpenCommercialPlan}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-medium transition-colors"
              >
                <DollarSign className="size-3" />
                เปรียบเทียบฟีเจอร์
              </button>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 text-balance">
            เลือกแม่แบบใบงานพร้อมพิมพ์ A4
          </h2>
          <p className="text-xs text-slate-500 text-pretty">
            คลิกเลือกใบงานเพื่อดูพรีวิวกระดาษ A4 ด้วยภาพวาดเวกเตอร์การศึกษา ปรับแต่งโลโก้โรงเรียน หรือสั่งพิมพ์ได้ทันที
          </p>
        </div>

        {/* Clean Minimal Smart Random Bar */}
        <div className="bg-slate-50 rounded-xl p-2 border border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={randomLevel}
            onChange={(e) => {
              const lv = e.target.value as "kindergarten" | "primary";
              setRandomLevel(lv);
              setRandomGrade("1");
            }}
            aria-label="เลือกระดับชั้นสำหรับสุ่มใบงาน"
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 outline-none focus:border-slate-400"
          >
            <option value="kindergarten">ปฐมวัย (อ.1-อ.3)</option>
            <option value="primary">ประถมศึกษา (ป.1-ป.6)</option>
          </select>
          <select
            value={randomGrade}
            onChange={(e) => setRandomGrade(e.target.value)}
            aria-label="เลือกชั้นปีสำหรับสุ่มใบงาน"
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 outline-none focus:border-slate-400"
          >
            {(randomLevel === "kindergarten" ? ["1", "2", "3"] : ["1", "2", "3", "4", "5", "6"]).map((g) => (
              <option key={g} value={g}>
                {randomLevel === "kindergarten" ? `อ.${g}` : `ป.${g}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onSmartRandom(randomLevel, randomGrade)}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
          >
            <Shuffle className="size-3.5" />
            สุ่มใบงานด่วน
          </button>
        </div>
      </div>

      {/* Search & Clean Filter Pills */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อใบงาน, หัวข้อ, หรือรหัสตัวชี้วัด..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-400 transition-colors"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "ทั้งหมด" },
                { id: "kindergarten", label: "ปฐมวัย (อ.1-อ.3)" },
                { id: "primary", label: "ประถม (ป.1-ป.6)" },
              ] as const
            ).map((lv) => (
              <button
                key={lv.id}
                type="button"
                onClick={() => setLevelFilter(lv.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  levelFilter === lv.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {lv.label}
              </button>
            ))}
          </div>
        </div>

        {/* Minimal Activity Type Filter Bar (No emojis) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActivityFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors border ${
              activityFilter === "all"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            ทุกประเภทกิจกรรม
          </button>
          {ACTIVITY_TYPE_META.map((act) => {
            const isSelected = activityFilter === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => setActivityFilter(isSelected ? "all" : act.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors border flex items-center gap-1.5 ${
                  isSelected
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{act.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Minimal Template Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredTemplates.map((tpl) => {
          const actMeta = ACTIVITY_TYPE_META.find((a) => a.id === tpl.activityType);
          const isCurrent = activeTemplateId === tpl.id;
          return (
            <div
              key={tpl.id}
              onClick={() => onSelectTemplate(tpl)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTemplate(tpl);
                }
              }}
              className={`rounded-xl border p-4 transition-colors flex flex-col justify-between cursor-pointer group space-y-3 text-left ${
                isCurrent
                  ? "border-slate-900 bg-slate-50/70 ring-1 ring-slate-900"
                  : "border-slate-200 bg-white hover:border-slate-400"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="size-11 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
                      <WorksheetVectorIcon token={`${tpl.icon} ${tpl.title}`} size={28} />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-900 text-white">
                          {tpl.gradeBadge}
                        </span>
                        {actMeta && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                            {actMeta.shortLabel}
                          </span>
                        )}
                        <span className="text-xs text-slate-400 tabular-nums">
                          {tpl.standardCode}
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm text-slate-900 mt-1 line-clamp-1">
                        {tpl.title}
                      </h3>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 text-pretty">
                  {tpl.subtitle}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                <div className="flex flex-wrap gap-1">
                  {tpl.tags.slice(0, 2).map((tag) => (
                    <span key={tag} className="text-xs px-2 py-0.5 rounded-md bg-slate-50 text-slate-500 border border-slate-100">
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className="px-3 py-1 rounded-lg bg-slate-900 group-hover:bg-slate-800 text-white text-xs font-medium transition-colors inline-flex items-center gap-1 shrink-0">
                  <Eye className="size-3.5" /> พรีวิวใบงาน
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// ส่วนที่ 2: MINIMAL SPLIT-VIEW STUDIO & LIVE A4 PREVIEW (VECTOR EDITION)
// ═══════════════════════════════════════════════════════════════════

interface WorksheetStudioCustomizerProps {
  template: StudioWorksheetTemplate | null;
  config: StudioCustomizationConfig;
  onChangeConfig: (next: StudioCustomizationConfig) => void;
  classroomStudents: BatchPrintStudent[];
  classroomName: string;
  onPrintSingle: (mode: "student" | "teacher") => void;
  onPrintBatchClass: () => void;
  onVariationChange?: (newTemplate: StudioWorksheetTemplate) => void;
  onSelectSampleTemplate?: (tpl: StudioWorksheetTemplate) => void;
  onOpenCommercialPlan?: () => void;
}

export function WorksheetStudioCustomizerAndVisualPreview({
  template,
  config,
  onChangeConfig,
  classroomStudents,
  classroomName,
  onPrintSingle,
  onPrintBatchClass,
  onVariationChange,
  onSelectSampleTemplate,
}: WorksheetStudioCustomizerProps) {
  const [inspectorTab, setInspectorTab] = useState<"brand" | "text" | "style">("brand");
  const [showDrawingPad, setShowDrawingPad] = useState(false);
  const [speechRate] = useState<number>(0.85);

  // ─── Live Preview States ───
  const [previewTab, setPreviewTab] = useState<"student" | "solution">("student");
  const [setIndex, setSetIndex] = useState<number>(0);
  const SET_LETTERS = ["A", "B", "C", "D"];

  const selectedMascot = STUDIO_MASCOTS.find((m) => m.id === config.mascotId);
  const isBwLineArt = config.colorMode === "bw";

  // ─── 1-Click Smart Variation Engine ───
  const handleRerollVariation = () => {
    if (!template) return;
    const nextIdx = (setIndex + 1) % SET_LETTERS.length;
    setSetIndex(nextIdx);
    const letter = SET_LETTERS[nextIdx];
    const newTpl = generateTemplateVariation(template, letter);
    if (onVariationChange) {
      onVariationChange(newTpl);
    }
  };

  return (
    <div className="space-y-4">
      {/* ─── QUICK SAMPLE WORKSHEET SWITCHER (Vector Icons, Zero Emojis) ─── */}
      {onSelectSampleTemplate && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                ตัวอย่างใบงานมาตรฐาน (คลิกเพื่อดูพรีวิวกระดาษ A4 ทันที):
              </span>
              <span className="text-xs text-slate-500 hidden sm:inline">
                ภาพวาดเวกเตอร์คมชัด รองรับโหมดสีพาสเทลและโหมดลายเส้นขาวดำสำหรับระบายสี
              </span>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {STUDIO_WORKSHEET_TEMPLATES.length} แม่แบบหลัก
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {STUDIO_WORKSHEET_TEMPLATES.map((item) => {
              const isSelected = template?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSetIndex(0);
                    onSelectSampleTemplate(item);
                  }}
                  className={`px-3 py-2 rounded-xl border text-left shrink-0 transition-colors flex items-center gap-2.5 ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800"
                  }`}
                >
                  <div className="size-7 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <WorksheetVectorIcon token={`${item.icon} ${item.title}`} size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? "text-white" : "text-slate-900"
                        }`}
                      >
                        {item.gradeBadge}
                      </span>
                      <span
                        className={`text-xs truncate max-w-[165px] font-medium ${
                          isSelected ? "text-slate-200" : "text-slate-600"
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── MAIN MINIMAL SPLIT-VIEW WORKSPACE (Inspector Left + Live A4 Right) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ═══ LEFT COLUMN: MINIMAL INSPECTOR PANEL (4 Cols) ═══ */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden lg:sticky lg:top-4">
          {/* Inspector Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-slate-700" />
              <h3 className="font-bold text-sm text-slate-900">ตั้งค่ากระดาษใบงาน</h3>
            </div>
            <span className="text-xs text-slate-400">บันทึกอัตโนมัติ</span>
          </div>

          {/* Inspector Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100/80 border-b border-slate-200/80 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setInspectorTab("brand")}
              className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                inspectorTab === "brand"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Building2 className="size-3.5" />
              <span>โรงเรียน/ครู</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("text")}
              className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                inspectorTab === "text"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Type className="size-3.5" />
              <span>ข้อความ</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("style")}
              className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                inspectorTab === "style"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Palette className="size-3.5" />
              <span>กรอบ/สี</span>
            </button>
          </div>

          {/* Inspector Body */}
          <div className="p-4 space-y-4">
            {/* TAB 1: SCHOOL LOGO, SCHOOL NAME, TEACHER NAME */}
            {inspectorTab === "brand" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      โลโก้โรงเรียน (มุมซ้ายบน)
                    </label>
                    {config.schoolLogoUrl && (
                      <button
                        type="button"
                        onClick={() => onChangeConfig({ ...config, schoolLogoUrl: "" })}
                        className="text-xs text-rose-600 hover:text-rose-700 font-medium inline-flex items-center gap-1"
                      >
                        <Trash2 className="size-3" /> เอาโลโก้ออก
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="size-12 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                      {config.schoolLogoUrl ? (
                        <img
                          src={config.schoolLogoUrl}
                          alt="โลโก้โรงเรียน"
                          className="size-full object-contain p-1"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">ไม่มี</span>
                      )}
                    </div>
                    <label className="flex-1 cursor-pointer">
                      <div className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors">
                        <Upload className="size-3.5" />
                        <span>อัปโหลดโลโก้โรงเรียน...</span>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") {
                              onChangeConfig({ ...config, schoolLogoUrl: reader.result });
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>

                  {/* Preset Logos */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {STUDIO_SCHOOL_LOGOS.map((lg) => {
                      const active = config.schoolLogoUrl === lg.url;
                      return (
                        <button
                          key={lg.id}
                          type="button"
                          onClick={() => onChangeConfig({ ...config, schoolLogoUrl: lg.url })}
                          className={`px-2 py-1 rounded-lg border text-xs flex items-center gap-1 transition-colors ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white font-medium"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {lg.url && <img src={lg.url} alt={lg.name} className="size-3.5 object-contain" />}
                          <span>{lg.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อโรงเรียน (แสดงหัวกระดาษ)
                  </label>
                  <input
                    type="text"
                    value={config.schoolName}
                    onChange={(e) => onChangeConfig({ ...config, schoolName: e.target.value })}
                    placeholder="เช่น โรงเรียนสาธิตแห่งอนาคต"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อคุณครูผู้สอน
                  </label>
                  <input
                    type="text"
                    value={config.teacherName}
                    onChange={(e) => onChangeConfig({ ...config, teacherName: e.target.value })}
                    placeholder="เช่น คุณครูสมศรี ใจดี"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ข้อความรองหัวกระดาษ (วิชา / เทอม / ปีการศึกษา)
                  </label>
                  <input
                    type="text"
                    value={config.customHeaderSubtext}
                    onChange={(e) => onChangeConfig({ ...config, customHeaderSubtext: e.target.value })}
                    placeholder="เช่น ภาคเรียนที่ 1/2569 • กลุ่มสาระคณิตศาสตร์"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: CUSTOM TITLE, INSTRUCTIONS, EXTRA NOTE, FOOTER */}
            {inspectorTab === "text" && (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อหัวข้อใบงาน (เว้นว่างเพื่อใช้ชื่อมาตรฐาน)
                  </label>
                  <input
                    type="text"
                    value={config.customTitle}
                    onChange={(e) => onChangeConfig({ ...config, customTitle: e.target.value })}
                    placeholder={template?.title || "พิมพ์ชื่อใบงานที่ต้องการ..."}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    คำชี้แจงบนหัวใบงาน
                  </label>
                  <input
                    type="text"
                    value={config.customInstruction}
                    onChange={(e) => onChangeConfig({ ...config, customInstruction: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    กล่องข้อความพิเศษ / โจทย์เขียนเพิ่ม / ช่องลงชื่อผู้ปกครอง
                  </label>
                  <textarea
                    rows={2}
                    value={config.customExtraNote}
                    onChange={(e) => onChangeConfig({ ...config, customExtraNote: e.target.value })}
                    placeholder="เช่น ข้อความถึงผู้ปกครอง หรือโจทย์เขียนตอบเพิ่มเติม..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ข้อความให้กำลังใจท้ายกระดาษ (ซ้ายล่าง)
                  </label>
                  <input
                    type="text"
                    value={config.encouragementNote}
                    onChange={(e) => onChangeConfig({ ...config, encouragementNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ข้อความมุมขวาล่าง
                  </label>
                  <input
                    type="text"
                    value={config.customFooterRight}
                    onChange={(e) => onChangeConfig({ ...config, customFooterRight: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:border-slate-400 outline-none"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: BORDERS, MASCOTS, ECO MONO, OPTIONS */}
            {inspectorTab === "style" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    กรอบใบงาน A4
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STUDIO_BORDERS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onChangeConfig({ ...config, borderStyle: b.id })}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs text-left transition-colors flex items-center gap-1.5 ${
                          config.borderStyle === b.id
                            ? "border-slate-900 bg-slate-900 text-white font-medium"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="truncate">{b.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    ภาพสัญลักษณ์มุมหัวกระดาษ
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {STUDIO_MASCOTS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeConfig({ ...config, mascotId: m.id })}
                        className={`p-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition-colors ${
                          config.mascotId === m.id
                            ? "border-slate-900 bg-slate-900 text-white font-medium"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {m.img ? (
                          <img src={m.img} alt={m.name} className="size-4 object-contain shrink-0" />
                        ) : (
                          <Ban className="size-3.5 shrink-0 opacity-60" />
                        )}
                        <span className="truncate">{m.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showScoreBox}
                      onChange={(e) => onChangeConfig({ ...config, showScoreBox: e.target.checked })}
                      className="rounded text-slate-900"
                    />
                    <span>แสดงช่องกรอกคะแนนเต็ม 10</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showStandardBadge}
                      onChange={(e) => onChangeConfig({ ...config, showStandardBadge: e.target.checked })}
                      className="rounded text-slate-900"
                    />
                    <span>แสดงรหัสตัวชี้วัดบนหัวกระดาษ</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeCoverPage}
                      onChange={(e) => onChangeConfig({ ...config, includeCoverPage: e.target.checked })}
                      className="rounded text-slate-900"
                    />
                    <span>พิมพ์หน้าปกชุดฝึกทักษะ (Workbook Cover)</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeCertificate}
                      onChange={(e) => onChangeConfig({ ...config, includeCertificate: e.target.checked })}
                      className="rounded text-slate-900"
                    />
                    <span>พิมพ์เกียรติบัตรคนเก่งท้ายเล่ม</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeAnswerKey}
                      onChange={(e) => onChangeConfig({ ...config, includeAnswerKey: e.target.checked })}
                      className="rounded text-slate-900"
                    />
                    <span>แนบใบเฉลยครูท้ายชุดพิมพ์</span>
                  </label>
                </div>
              </div>
            )}

            {/* Primary Print Actions Footer inside Inspector */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onPrintSingle("student")}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  <Printer className="size-3.5" /> พิมพ์ใบงาน A4
                </button>
                <button
                  type="button"
                  onClick={() => onPrintSingle("teacher")}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="size-3.5 text-emerald-600" /> พิมพ์ใบเฉลย
                </button>
              </div>
              <button
                type="button"
                onClick={onPrintBatchClass}
                className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <Users className="size-3.5" />
                พิมพ์ระบุชื่อนักเรียนทั้งห้อง ({classroomStudents.length} คน • {classroomName})
              </button>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT COLUMN: LIVE A4 PAPER PREVIEW WORKSPACE (8 Cols) ═══ */}
        <div className="lg:col-span-8 space-y-4">
          {/* Minimal Floating Control Bar Above Paper (Zero Emojis) */}
          {template && (
            <div className="bg-white rounded-2xl border border-slate-200 p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
              {/* Student Sheet vs Solution Key Switcher */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPreviewTab("student")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    previewTab === "student"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="size-3.5" />
                  <span>ใบงานนักเรียน</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab("solution")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    previewTab === "solution"
                      ? "bg-emerald-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <CheckCircle2 className="size-3.5" />
                  <span>ใบเฉลยครู</span>
                </button>
              </div>

              {/* Quick Tools: Variation Re-roll, Eco Line-Art Toggle, iPad Canvas */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRerollVariation}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
                  title="สุ่มตัวเลข ภาพเวกเตอร์ และคำศัพท์ชุดใหม่ทันที"
                >
                  <Dices className="size-3.5" />
                  <span>สุ่มโจทย์ชุดใหม่ (ชุด {SET_LETTERS[(setIndex + 1) % SET_LETTERS.length]})</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...config,
                      colorMode: config.colorMode === "bw" ? "color" : "bw",
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                    config.colorMode === "bw"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {config.colorMode === "bw" ? (
                    <>
                      <Contrast className="size-3.5" />
                      <span>โหมดลายเส้นขาวดำ (ระบายสีได้)</span>
                    </>
                  ) : (
                    <>
                      <Sun className="size-3.5" />
                      <span>โหมดเวกเตอร์สีพาสเทล</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowDrawingPad(!showDrawingPad)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1 ${
                    showDrawingPad
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <PenTool className="size-3.5" />
                  <span>เขียนบนจอ</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Interactive iPad Drawing Canvas */}
          {showDrawingPad && (
            <WorksheetDrawingCanvas
              height={280}
              title="กระดานฝึกคัดลายมือ โยงเส้น และทดเลขบนแท็บเล็ต"
              backgroundGuideText={
                template?.tracingItems
                  ? template.tracingItems.map((t) => t.char).join("   ")
                  : undefined
              }
            />
          )}

          {/* ─── REALISTIC A4 PAPER SHEET ON DESK SURFACE ─── */}
          {template && (
            <div className="bg-slate-100/90 rounded-2xl border border-slate-200/80 p-3 sm:p-6 flex justify-center">
              <div
                className={`w-full max-w-[780px] bg-white rounded-2xl shadow-sm border-2 p-6 sm:p-8 space-y-5 transition-colors relative ${
                  config.borderStyle === "eduora-minimal"
                    ? "border-slate-800 shadow-md ring-1 ring-slate-900/5"
                    : config.borderStyle === "safari"
                    ? "border-dashed border-emerald-600"
                    : config.borderStyle === "space"
                    ? "border-double border-indigo-700"
                    : config.borderStyle === "crayon"
                    ? "border-dotted border-pink-500"
                    : config.borderStyle === "nature"
                    ? "border-emerald-700"
                    : config.borderStyle === "clay-pastel"
                    ? "border-amber-500 shadow-md"
                    : config.borderStyle === "minimal-grid"
                    ? "border-slate-700"
                    : "border-slate-300"
                }`}
              >
                {/* Eduora Style Subtle Inner Hairline Frame */}
                {config.borderStyle === "eduora-minimal" && (
                  <div className="pointer-events-none absolute inset-2 sm:inset-2.5 rounded-xl border border-slate-200/70" />
                )}

                {/* Answer Key Banner */}
                {previewTab === "solution" && (
                  <div className="bg-emerald-600 text-white px-3.5 py-2 rounded-xl flex items-center justify-between text-xs font-semibold shadow-2xs">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="size-4" />
                      แผ่นเฉลยสำหรับครูผู้สอน (Teacher Answer Key & Pedagogy)
                    </span>
                    <span className="text-emerald-100 font-mono text-[11px]">ตรวจคำตอบพร้อมคำอธิบายรายข้อ</span>
                  </div>
                )}

                {/* Eduora Signature Top Slogan & Capsule */}
                <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-emerald-500 rounded-full inline-block" />
                    <span className="font-semibold text-slate-700 tracking-wide">
                      {config.schoolName ? `${config.schoolName} • ` : ""}เรียนรู้วันละนิด เก่งขึ้นทุกวัน
                    </span>
                    <span className="text-slate-300 hidden sm:inline">|</span>
                    <span className="text-slate-400 hidden sm:inline text-[11px]">Class+ Minimal Worksheet Studio</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-slate-600 bg-slate-100/90 px-2.5 py-0.5 rounded-full border border-slate-200">
                    <span>แผ่นที่ 1/1</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-indigo-600 font-bold">ชุด {SET_LETTERS[setIndex % SET_LETTERS.length]}</span>
                    {template.standardCode && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-emerald-700 font-bold">{template.standardCode}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Paper Header: School Logo + Title + Metadata */}
                <div className="pb-3 border-b-2 border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {config.schoolLogoUrl && (
                        <img
                          src={config.schoolLogoUrl}
                          alt="โลโก้โรงเรียน"
                          className={`size-13 object-contain rounded-lg border border-slate-300 bg-white p-1 shrink-0 ${
                            isBwLineArt ? "grayscale contrast-125" : ""
                          }`}
                        />
                      )}
                      <div className="space-y-1">
                        {config.schoolName ? (
                          <div className="text-xs font-bold text-slate-800">{config.schoolName}</div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            โรงเรียน ................................................................................
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                            {config.customTitle?.trim() || template.title}
                          </h3>
                        </div>
                        {config.customHeaderSubtext?.trim() && (
                          <div className="text-xs text-slate-600">
                            {config.customHeaderSubtext}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {config.showStandardBadge && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300">
                              มาตรฐาน/ตัวชี้วัด: {template.standardCode}
                            </span>
                          )}
                          {config.teacherName && (
                            <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              ครูผู้สอน: {config.teacherName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* TTS Audio Button */}
                      <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1 border border-slate-200 print:hidden">
                        <button
                          type="button"
                          onClick={() =>
                            speakWorksheetText(
                              `${config.customTitle?.trim() || template.title}. ${config.customInstruction}`,
                              speechRate
                            )
                          }
                          className="px-2 py-1 rounded-md bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center gap-1 shadow-2xs"
                          title="อ่านออกเสียงโจทย์"
                        >
                          <Volume2 className="size-3.5" /> ฟังเสียง
                        </button>
                        <button
                          type="button"
                          onClick={() => stopWorksheetSpeech()}
                          aria-label="หยุดเสียงอ่าน"
                          className="p-1 rounded-md hover:bg-white text-slate-500"
                          title="หยุดเสียง"
                        >
                          <VolumeX className="size-3.5" />
                        </button>
                      </div>

                      {selectedMascot?.img && (
                        <img
                          src={selectedMascot.img}
                          alt={selectedMascot.name}
                          className={`size-11 object-contain shrink-0 ${
                            isBwLineArt ? "grayscale contrast-125" : ""
                          }`}
                        />
                      )}
                    </div>
                  </div>

                  {/* Student Name / Class / Number / Date + Score Box (Eduora Styled Grid) */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2 px-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 text-xs text-slate-800">
                    <div className="col-span-12 sm:col-span-6 flex items-center gap-1.5">
                      <span className="font-bold text-slate-800 shrink-0">ชื่อ-นามสกุล:</span>
                      <span className="flex-1 border-b border-dotted border-slate-400 pb-0.5 text-slate-800 font-medium select-none truncate">
                        ....................................................................
                      </span>
                    </div>
                    <div className="col-span-4 sm:col-span-2 flex items-center gap-1">
                      <span className="font-bold text-slate-800 shrink-0">ชั้น:</span>
                      <span className="flex-1 border-b border-dotted border-slate-400 pb-0.5 text-center text-slate-800 font-medium select-none">
                        {template.gradeBadge || "........"}
                      </span>
                    </div>
                    <div className="col-span-3 sm:col-span-2 flex items-center gap-1">
                      <span className="font-bold text-slate-800 shrink-0">เลขที่:</span>
                      <span className="flex-1 border-b border-dotted border-slate-400 pb-0.5 text-center text-slate-800 font-medium select-none">
                        ........
                      </span>
                    </div>
                    <div className="col-span-5 sm:col-span-2 flex items-center justify-end">
                      {config.showScoreBox && (
                        <div className="px-2.5 py-0.5 rounded-lg border-2 border-slate-800 bg-white font-bold text-slate-900 text-xs shadow-2xs whitespace-nowrap">
                          คะแนน: ___ / 10
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Instructions (Eduora Styled Capsule) */}
                  {config.customInstruction && (
                    <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950">
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-200/80 font-bold text-[10px] text-amber-900 uppercase shrink-0">
                        คำชี้แจง
                      </span>
                      <span className="font-medium leading-relaxed">{config.customInstruction}</span>
                    </div>
                  )}
                </div>

                {/* ─── ACTIVITY 0: CREATIVE VISUAL WORKSHEETS (ใบงานศิลปะ วาดภาพต่อเติม จินตนาการ และการ์ตูน สไตล์ Canva / Eduora) ─── */}
                {template.creativeItems && template.creativeItems.length > 0 && (
                  <div className="space-y-3">
                    {template.creativeItems.map((ci, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl border-2 border-slate-300 bg-white space-y-2.5 shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="size-6 rounded-lg bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                              {ci.instruction}
                            </span>
                          </div>
                          {previewTab === "solution" && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold shrink-0">
                              แนวทางตรวจผลงานครู
                            </span>
                          )}
                        </div>

                        {/* 1) COLORING PAGE (ภาพระบายสีฮีโร่ขนาดใหญ่ + จานสีแนะนำ + ภารกิจนักระบายสี สไตล์ Canva) */}
                        {ci.subtype === "coloring-page" && (
                          <div className="space-y-3">
                            <div
                              className="w-full h-80 sm:h-96 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center p-4 overflow-hidden shadow-2xs"
                              dangerouslySetInnerHTML={{
                                __html: getColoringPageSvg(ci.clipart || "butterfly"),
                              }}
                            />
                            {/* Canva-style Color Palette Swatches + Rating */}
                            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-bold text-slate-700">
                                  🎨 จานสีแนะนำ:
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {[
                                    { color: "#facc15", label: "เหลือง" },
                                    { color: "#f472b6", label: "ชมพู" },
                                    { color: "#38bdf8", label: "ฟ้า" },
                                    { color: "#4ade80", label: "เขียว" },
                                    { color: "#fb923c", label: "ส้ม" },
                                  ].map((sw, si) => (
                                    <span
                                      key={si}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-700 shadow-2xs"
                                    >
                                      <span
                                        className="size-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: sw.color }}
                                      />
                                      {sw.label}
                                    </span>
                                  ))}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600">
                                <span>ดาวความตั้งใจ:</span>
                                <span className="text-slate-300">⭐ ⭐ ⭐</span>
                              </div>
                            </div>
                            {ci.prompts && ci.prompts.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-600">
                                  ภารกิจคนเก่ง:
                                </span>
                                {ci.prompts.map((p, pi) => (
                                  <span
                                    key={pi}
                                    className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900"
                                  >
                                    ✏️ {p}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 2) FINISH THE OTHER HALF (วาดภาพอีกครึ่งให้สมมาตร Symmetry แบบตารางกริดคณิตศิลป์) */}
                        {ci.subtype === "finish-half" && (
                          <div className="space-y-2">
                            <div
                              className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden bg-white shadow-2xs"
                              dangerouslySetInnerHTML={{
                                __html: getSymmetryGridSvg(
                                  ci.clipart || "butterfly",
                                  previewTab === "solution"
                                ),
                              }}
                            />
                            <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 px-1 gap-1">
                              <span>💡 คำแนะนำ: นับช่องตารางจากเส้นสมมาตรสีแดงออกไป แล้วจุดนำสายตาก่อนลากเส้น</span>
                              <span className="font-semibold text-slate-700">เกณฑ์: สมมาตรซ้าย-ขวา ⭐⭐⭐</span>
                            </div>
                          </div>
                        )}

                        {/* 3) MULTI-FRAME DRAW PROMPT (กรอบวาดภาพตามโจทย์จินตนาการ + ตัวการ์ตูนไกด์มุมกรอบ สไตล์ Canva) */}
                        {ci.subtype === "draw-prompt" && ci.prompts && (
                          <div
                            className={`grid gap-3.5 ${
                              ci.prompts.length === 1
                                ? "grid-cols-1"
                                : "grid-cols-1 sm:grid-cols-2"
                            }`}
                          >
                            {ci.prompts.map((promptText, pi) => {
                              const starterKey =
                                ci.clipartList?.[pi] || ci.clipart || "dog";
                              return (
                                <div
                                  key={pi}
                                  className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3.5 flex flex-col justify-between min-h-[160px] relative overflow-hidden shadow-2xs hover:border-slate-400 transition-colors"
                                >
                                  <div className="flex items-start justify-between gap-2 z-10">
                                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-950 shadow-2xs">
                                      กรอบที่ {pi + 1}: {promptText}
                                    </span>
                                    <div className="size-11 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0 shadow-2xs">
                                      <WorksheetVectorIcon
                                        token={getClipartToken(starterKey)}
                                        size={36}
                                        bwLineArt={isBwLineArt}
                                      />
                                    </div>
                                  </div>
                                  <div className="my-auto py-5 text-center">
                                    {previewTab === "solution" ? (
                                      <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                                        ✓ แนวคำตอบ: {ci.answer}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-300 font-medium select-none">
                                        ✏️ พื้นที่วาดภาพและระบายสีตามจินตนาการ 🎨
                                      </span>
                                    )}
                                  </div>
                                  <div className="space-y-1 border-t border-dotted border-slate-300 pt-2">
                                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                                      <div className="flex items-center gap-1.5 flex-1 mr-2">
                                        <span className="font-bold text-slate-700 shrink-0">
                                          ชื่อผลงาน:
                                        </span>
                                        <span className="flex-1 border-b border-dotted border-slate-400 h-3" />
                                      </div>
                                      <span className="text-[10px] text-slate-400 shrink-0">⭐⭐⭐</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* 4) 4-PANEL COMIC STORYTELLING (การ์ตูน 4 ช่อง วาดภาพและแต่งเรื่องราว สไตล์ Canva) */}
                        {ci.subtype === "story-panels" && ci.prompts && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            {ci.prompts.map((panelPrompt, pi) => {
                              const panelClipart =
                                ci.clipartList?.[pi] || ci.clipart || "rabbit";
                              const panelThemes = [
                                { bg: "bg-amber-50", border: "border-amber-300", headerBg: "bg-amber-100", headerText: "text-amber-950", badge: "① จุดเริ่มต้น" },
                                { bg: "bg-sky-50", border: "border-sky-300", headerBg: "bg-sky-100", headerText: "text-sky-950", badge: "② ดำเนินเรื่อง" },
                                { bg: "bg-rose-50", border: "border-rose-300", headerBg: "bg-rose-100", headerText: "text-rose-950", badge: "③ จุดตื่นเต้น" },
                                { bg: "bg-emerald-50", border: "border-emerald-300", headerBg: "bg-emerald-100", headerText: "text-emerald-950", badge: "④ ตอนจบ" },
                              ];
                              const theme = panelThemes[pi % 4];
                              const cleanPrompt = panelPrompt.replace(/^(ต้นเรื่อง|ต่อมา|แล้ว|ตอนจบ):\s*/, "");
                              return (
                                <div
                                  key={pi}
                                  className={`rounded-2xl border-2 ${theme.border} bg-white overflow-hidden flex flex-col shadow-2xs`}
                                >
                                  <div className={`${theme.headerBg} ${theme.headerText} px-3 py-1.5 text-xs font-extrabold flex items-center justify-between gap-1.5 border-b ${theme.border}`}>
                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                      <span className="px-2 py-0.5 rounded-full bg-white/95 text-[10px] font-black shrink-0 border border-slate-200 shadow-2xs">
                                        {theme.badge}
                                      </span>
                                      <span className="text-[11px] font-bold text-slate-800 leading-tight">
                                        {cleanPrompt}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="h-32 p-3 relative flex items-center justify-center bg-slate-50/20 border-b border-dashed border-slate-200">
                                    {/* Starter character in corner with speech bubble */}
                                    <div className="absolute bottom-2 left-2 flex items-end gap-2">
                                      <WorksheetVectorIcon
                                        token={getClipartToken(panelClipart)}
                                        size={44}
                                        bwLineArt={isBwLineArt}
                                      />
                                      <div className="px-2.5 py-1 rounded-2xl rounded-bl-xs bg-white border-2 border-slate-300 text-[10px] text-slate-500 shadow-2xs">
                                        💬 &ldquo;....................&rdquo;
                                      </div>
                                    </div>
                                    <span className="text-[11px] text-slate-300 font-medium pl-20 select-none">
                                      (วาดฉากและตัวละครเพิ่มเติมที่นี่)
                                    </span>
                                  </div>
                                  <div className="p-2.5 bg-white space-y-1.5">
                                    <div className="text-[10px] font-bold text-slate-400">คำบรรยายเรื่องราว:</div>
                                    <div className="border-b border-dotted border-slate-400 h-5 flex items-center text-xs text-emerald-700 font-semibold">
                                      {previewTab === "solution" && pi === 0
                                        ? "ตัวอย่าง: กระต่ายน้อยออกเดินทางไปตามหาแครอทในสวน..."
                                        : ""}
                                    </div>
                                    <div className="border-b border-dotted border-slate-400 h-5" />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* 5) I SPY VISUAL COUNTING (เกมตาไวหาภาพการ์ตูนซ่อนแอบ + นับจำนวน สไตล์ Canva) */}
                        {ci.subtype === "ispy-count" && ci.clipartList && ci.counts && (
                          <div className="space-y-3">
                            {/* Rich Canva Scene Canvas */}
                            <div className="relative w-full h-80 sm:h-96 rounded-2xl border-2 border-amber-200/90 bg-[#fffdf5] overflow-hidden p-4 shadow-2xs">
                              {/* Background playful watermarks & clouds */}
                              <div className="absolute top-2 left-3 opacity-25 text-slate-400 font-bold text-xs select-none pointer-events-none">
                                ☁️ ☁️
                              </div>
                              <div className="absolute top-2 right-4 opacity-25 text-slate-400 font-bold text-xs select-none pointer-events-none">
                                ✨ 🔍 ✨
                              </div>
                              <div className="absolute bottom-2 left-6 opacity-25 text-emerald-600 font-bold text-xs select-none pointer-events-none">
                                🌿 🌸 🌿
                              </div>
                              <div className="absolute bottom-2 right-8 opacity-25 text-emerald-600 font-bold text-xs select-none pointer-events-none">
                                🌿 🌿
                              </div>

                              {buildISpyLayout(
                                ci.clipartList,
                                ci.counts,
                                ci.seed || 42
                              ).map((item, ii) => (
                                <div
                                  key={ii}
                                  className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110 mix-blend-multiply"
                                  style={{
                                    left: `${item.x}%`,
                                    top: `${item.y}%`,
                                    transform: `translate(-50%, -50%) rotate(${item.rotate}deg) scale(${item.scale})`,
                                  }}
                                >
                                  <WorksheetVectorIcon
                                    token={item.token}
                                    size={46}
                                    bwLineArt={isBwLineArt}
                                  />
                                </div>
                              ))}
                            </div>

                            {/* Chunky Counting Cards Below */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {ci.clipartList.map((animalKey, ai) => (
                                <div
                                  key={ai}
                                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl border-2 border-slate-200 bg-white shadow-2xs hover:border-slate-300 transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="size-9 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                                      <WorksheetVectorIcon
                                        token={getClipartToken(animalKey)}
                                        size={30}
                                        bwLineArt={isBwLineArt}
                                      />
                                    </div>
                                    <div className="min-w-0">
                                      <span className="block text-xs font-bold text-slate-800 whitespace-nowrap">
                                        {getClipartName(animalKey)}
                                      </span>
                                      <span className="text-[10px] text-slate-400">มีกี่ตัว?</span>
                                    </div>
                                  </div>
                                  <div className="size-9 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 flex items-center justify-center font-extrabold text-base text-emerald-700 shrink-0">
                                    {previewTab === "solution" ? (
                                      <span className="text-emerald-700 font-extrabold">
                                        {ci.counts?.[ai]}
                                      </span>
                                    ) : (
                                      <span className="text-slate-300 text-xs">___</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 6) IMAGINE & WRITE (วาดภาพประกอบ + เขียนเรื่องตามจินตนาการ) */}
                        {ci.subtype === "imagine-write" && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                            <div className="sm:col-span-5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/40 p-3 flex flex-col items-center justify-between min-h-[140px]">
                              <div className="w-full flex items-center justify-between">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">
                                  กรอบวาดภาพประกอบ
                                </span>
                                <WorksheetVectorIcon
                                  token={getClipartToken(ci.clipart || "elephant")}
                                  size={34}
                                  bwLineArt={isBwLineArt}
                                />
                              </div>
                              <span className="text-[11px] text-slate-400 text-center my-2">
                                วาดภาพและระบายสีที่นี่
                              </span>
                              <span className="text-[10px] text-slate-400">🎨 ✏️ 🖍️</span>
                            </div>
                            <div className="sm:col-span-7 rounded-xl border border-slate-200 bg-white p-3 flex flex-col justify-between space-y-2">
                              <div className="text-xs font-bold text-slate-800">
                                {ci.prompts?.[0] || "เรื่องราวของฉัน:"}
                              </div>
                              {Array.from({ length: ci.writingLines || 4 }).map(
                                (_, li) => (
                                  <div
                                    key={li}
                                    className="border-b border-dotted border-slate-400 h-5 flex items-center text-xs text-emerald-700 font-semibold"
                                  >
                                    {previewTab === "solution" && li === 0
                                      ? ci.answer
                                      : ""}
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}

                        {previewTab === "solution" && (
                          <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                            <strong>เกณฑ์การประเมิน (Rubric):</strong> {ci.answer}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* ─── ACTIVITY 1: TRACING (บรรทัด 4 เส้น มาตรฐานโรงเรียนไทย + ภาพวาดเวกเตอร์) ─── */}
                {template.tracingItems && template.tracingItems.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5 flex items-center justify-between">
                      <span>ตอนที่ 1: กิจกรรมฝึกคัดลายมือตามรอยเส้นประในบรรทัดมาตรฐานและฝึกออกเสียง</span>
                      {previewTab === "solution" && (
                        <span className="text-xs font-semibold text-emerald-700">
                          เฉลยลำดับการเขียนและคำอ่าน
                        </span>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {template.tracingItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-slate-300 bg-white"
                        >
                          <div className="flex items-center gap-3 min-w-[210px]">
                            <div className="size-12 rounded-xl border border-slate-300 bg-slate-50 flex items-center justify-center shrink-0">
                              <WorksheetVectorIcon
                                token={`${item.emoji} ${item.word}`}
                                size={36}
                                bwLineArt={isBwLineArt}
                              />
                            </div>
                            <div>
                              <div className="text-lg font-bold text-slate-900">
                                {item.char} — {item.word}
                              </div>
                              {item.pronunciation && (
                                <div className="text-xs text-slate-600">
                                  อ่านว่า: {item.pronunciation}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => speakWorksheetText(`${item.char} ... ${item.word}`, speechRate)}
                              aria-label={`ฟังเสียง ${item.word}`}
                              className="ml-auto sm:ml-2 p-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 print:hidden"
                            >
                              <Volume2 className="size-3.5" />
                            </button>
                          </div>

                          {/* Real Thai School 4-Line Ruled Handwriting Grid (บรรทัด 5 เส้น 4 ช่อง) */}
                          <div
                            className="flex-1 flex items-center justify-around rounded-lg border border-slate-400 py-2.5 px-3 relative overflow-hidden"
                            style={{
                              backgroundImage:
                                "linear-gradient(to bottom, transparent 24%, #cbd5e1 25%, transparent 26%, transparent 49%, #94a3b8 50%, transparent 51%, transparent 74%, #cbd5e1 75%, transparent 76%)",
                              backgroundColor: "#ffffff",
                            }}
                          >
                            {Array.from({ length: item.practiceCount }).map((_, ci) => (
                              <span
                                key={ci}
                                className={`text-2xl font-bold tracking-wider px-2 select-none relative z-10 ${
                                  previewTab === "solution"
                                    ? "text-emerald-700"
                                    : ci === 0
                                    ? "text-slate-900"
                                    : "text-slate-300"
                                }`}
                                style={
                                  previewTab !== "solution" && ci > 0
                                    ? {
                                        WebkitTextStroke: "1px #64748b",
                                        color: "transparent",
                                      }
                                    : undefined
                                }
                              >
                                {item.char}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── ACTIVITY 2: VISUAL MATH (ภาพเวกเตอร์นับจำนวน, Ten-Frame, นาฬิกา, เหรียญกษาปณ์) ─── */}
                {template.visualMathItems && template.visualMathItems.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5 flex items-center justify-between">
                      <span>กิจกรรมคณิตคิดด้วยภาพเวกเตอร์ (Visual Math & Number Sense)</span>
                      {previewTab === "solution" && (
                        <span className="text-xs font-semibold text-emerald-700">
                          เฉลยคำตอบถูกต้อง
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {template.visualMathItems.map((m, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-300 bg-white space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              ข้อ {idx + 1}. {m.prompt}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakWorksheetText(m.prompt, speechRate)}
                              aria-label={`ฟังเสียงข้อ ${idx + 1}`}
                              className="p-1 rounded-md bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-600 shrink-0 print:hidden"
                            >
                              <Volume2 className="size-3" />
                            </button>
                          </div>

                          {/* Subtype 1: add-pic (Vector Objects) */}
                          {m.subtype === "add-pic" && (
                            <div className="flex items-center justify-center gap-2.5 flex-wrap bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center gap-1 flex-wrap justify-center">
                                  {Array.from({ length: m.countA }).map((_, i) => (
                                    <WorksheetVectorIcon
                                      key={i}
                                      token={m.emojiA}
                                      size={26}
                                      bwLineArt={isBwLineArt}
                                    />
                                  ))}
                                </div>
                                <div className="text-xs text-slate-600 font-bold tabular-nums">({m.countA})</div>
                              </div>
                              <span className="text-base font-bold text-slate-800">{m.operator || "+"}</span>
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center gap-1 flex-wrap justify-center">
                                  {Array.from({ length: m.countB || 0 }).map((_, i) => (
                                    <WorksheetVectorIcon
                                      key={i}
                                      token={m.emojiB || m.emojiA}
                                      size={26}
                                      bwLineArt={isBwLineArt}
                                    />
                                  ))}
                                </div>
                                <div className="text-xs text-slate-600 font-bold tabular-nums">({m.countB || 0})</div>
                              </div>
                              <span className="text-base font-bold">=</span>
                              <div
                                className={`w-13 h-9 rounded-lg border-2 flex items-center justify-center font-bold tabular-nums ${
                                  previewTab === "solution"
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 text-sm"
                                    : "border-slate-700 bg-white text-slate-400 text-xs"
                                }`}
                              >
                                {previewTab === "solution" ? m.answer : ""}
                              </div>
                              <span className="text-xs font-semibold text-slate-800">{m.unit}</span>
                            </div>
                          )}

                          {/* Subtype 2: ten-frame (Vector Objects inside Ten-Frame Grid) */}
                          {m.subtype === "ten-frame" && (
                            <div className="flex items-center justify-around gap-3 bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                              <div className="grid grid-cols-5 border-2 border-slate-800 bg-white">
                                {Array.from({ length: 10 }).map((_, ci) => (
                                  <div
                                    key={ci}
                                    className={`size-8 border border-slate-400 flex items-center justify-center ${
                                      ci >= m.countA && previewTab === "solution" ? "bg-emerald-50" : ""
                                    }`}
                                  >
                                    {ci < m.countA ? (
                                      <WorksheetVectorIcon
                                        token={m.emojiA}
                                        size={22}
                                        bwLineArt={isBwLineArt}
                                      />
                                    ) : previewTab === "solution" ? (
                                      <span className="text-xs font-bold text-emerald-700">+1</span>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                              <div className="text-xs font-semibold text-slate-800">
                                เติมอีก:{" "}
                                <span
                                  className={`inline-block min-w-10 px-2 h-8 border-2 rounded-md text-center leading-7 font-bold tabular-nums ${
                                    previewTab === "solution"
                                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                      : "border-slate-700 bg-white"
                                  }`}
                                >
                                  {previewTab === "solution" ? m.answer : ""}
                                </span>{" "}
                                {m.unit}
                              </div>
                            </div>
                          )}

                          {/* Subtype 3: clock */}
                          {m.subtype === "clock" && (
                            <div className="flex items-center justify-around bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                              <ClockSvg hour={m.clockHour || 8} minute={m.clockMinute || 0} />
                              <div className="text-xs font-semibold space-y-1">
                                <div className="text-slate-700">เวลาที่อ่านได้:</div>
                                <div
                                  className={`px-3 py-1.5 rounded-lg border-2 font-bold tabular-nums ${
                                    previewTab === "solution"
                                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                      : "border-slate-700 bg-white text-slate-400"
                                  }`}
                                >
                                  {previewTab === "solution" ? m.answer : ".............. น."}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Subtype 4: money (Vector Thai Baht Coins) */}
                          {m.subtype === "money" && (
                            <div className="flex items-center justify-between gap-3 bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {(m.coinList || [10, 5, 2, 1]).map((c, ci) => (
                                  <WorksheetThaiCoinIcon
                                    key={ci}
                                    value={c}
                                    size={36}
                                    bwLineArt={isBwLineArt}
                                  />
                                ))}
                              </div>
                              <div className="text-xs font-semibold text-slate-800">
                                รวมเป็นเงิน:{" "}
                                <span
                                  className={`inline-block px-2.5 py-1 rounded-lg border-2 font-bold tabular-nums ${
                                    previewTab === "solution"
                                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                      : "border-slate-700 bg-white text-slate-400"
                                  }`}
                                >
                                  {previewTab === "solution" ? `${m.answer} บาท` : ".......... บาท"}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Subtype 5: number-bond */}
                          {m.subtype === "number-bond" && (
                            <div className="flex items-center justify-around bg-slate-50/60 p-3 rounded-lg border border-slate-200 text-xs font-semibold tabular-nums">
                              <div className="size-10 rounded-full bg-white border-2 border-slate-800 flex items-center justify-center font-bold text-slate-900">
                                {m.countA}
                              </div>
                              <span className="text-slate-600 font-bold">แยกส่วนย่อย ➔</span>
                              <div className="flex items-center gap-2">
                                <div className="size-9 rounded-full bg-white border-2 border-slate-600 flex items-center justify-center font-bold">
                                  {m.countB}
                                </div>
                                <span>กับ</span>
                                <div
                                  className={`size-9 rounded-full border-2 flex items-center justify-center font-bold ${
                                    previewTab === "solution"
                                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                      : "border-dashed border-slate-800 bg-white"
                                  }`}
                                >
                                  {previewTab === "solution" ? m.answer : ""}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── ACTIVITY 3: MATCHING (โยงเส้นจับคู่ภาพวาดเวกเตอร์กับคำศัพท์ สไตล์ Eduora) ─── */}
                {template.matchingPairs && template.matchingPairs.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b-2 border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="size-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                          1
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          กิจกรรมโยงเส้นจับคู่ภาพประกอบกับคำศัพท์และความหมาย
                        </span>
                      </div>
                      {previewTab === "solution" ? (
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          ✓ เฉลยคู่ที่ถูกต้อง
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500 font-medium">({template.matchingPairs.length} คู่ • โยงเส้นให้ตรงกัน)</span>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {template.matchingPairs.map((pair, idx) => {
                        const rightItem = template.matchingPairs![template.matchingPairs!.length - 1 - idx];
                        return (
                          <div key={idx} className="grid grid-cols-12 items-center gap-2">
                            {/* Left Matching Card */}
                            <div className="col-span-5 p-2.5 rounded-xl border border-slate-300/90 bg-white hover:bg-slate-50/50 transition-colors flex items-center justify-between shadow-2xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="size-11 rounded-xl border border-slate-200 bg-slate-50/80 flex items-center justify-center shrink-0">
                                  <WorksheetVectorIcon
                                    token={`${pair.leftIcon} ${pair.leftText}`}
                                    size={30}
                                    bwLineArt={isBwLineArt}
                                  />
                                </div>
                                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                  {pair.leftText}
                                </span>
                              </div>
                              {/* Eduora Style Purple Connector Node */}
                              <div className="flex items-center gap-1 shrink-0 ml-1">
                                <span className="size-4 rounded-full border-2 border-purple-600 bg-purple-50 flex items-center justify-center">
                                  <span className="size-1.5 rounded-full bg-purple-600" />
                                </span>
                              </div>
                            </div>

                            {/* Middle Gap / Line */}
                            <div className="col-span-2 text-center text-xs font-bold">
                              {previewTab === "solution" ? (
                                <div className="flex items-center justify-center gap-1 text-emerald-600 font-mono text-xs">
                                  <span className="hidden sm:inline">────</span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold border border-emerald-300">
                                    คู่กัน
                                  </span>
                                  <span className="hidden sm:inline">────➔</span>
                                </div>
                              ) : (
                                <span className="text-slate-300 font-mono tracking-widest select-none">· · · · ·</span>
                              )}
                            </div>

                            {/* Right Matching Card */}
                            <div className="col-span-5 p-2.5 rounded-xl border border-slate-300/90 bg-white hover:bg-slate-50/50 transition-colors flex items-center justify-between shadow-2xs">
                              {/* Eduora Style Teal Connector Node */}
                              <div className="flex items-center gap-1 shrink-0 mr-1">
                                <span className="size-4 rounded-full border-2 border-teal-600 bg-teal-50 flex items-center justify-center">
                                  <span className="size-1.5 rounded-full bg-teal-600" />
                                </span>
                              </div>
                              <div className="flex-1 min-w-0 px-1">
                                <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                  {rightItem.rightText}
                                </div>
                                {rightItem.rightHint && (
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {rightItem.rightHint}
                                  </div>
                                )}
                                {previewTab === "solution" && (
                                  <div className="text-[11px] font-bold text-emerald-700">
                                    คู่กับ: {pair.leftText}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => speakWorksheetText(rightItem.rightText, speechRate)}
                                aria-label={`ฟังเสียง ${rightItem.rightText}`}
                                className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-600 shrink-0 print:hidden"
                              >
                                <Volume2 className="size-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ─── ACTIVITY 4: WORD BANK (คลังคำศัพท์เติมคำพร้อมภาพเวกเตอร์ประกอบ) ─── */}
                {template.wordBankList && template.wordBankItems && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5">
                      <span>กิจกรรมเลือกคำจากคลังคำ (Word Bank) เติมลงในช่องว่างให้ถูกต้อง</span>
                    </div>
                    <div className="p-2.5 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 flex flex-wrap justify-center gap-2">
                      {template.wordBankList.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => speakWorksheetText(w, speechRate)}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-400 text-xs font-bold text-slate-900 hover:bg-slate-100 flex items-center gap-1.5"
                        >
                          <span>{w}</span>
                          <Volume2 className="size-3 text-slate-500 print:hidden" />
                        </button>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {template.wordBankItems.map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-white border border-slate-300 text-xs font-medium text-slate-900 flex items-center gap-2.5">
                          <div className="size-8 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0">
                            <WorksheetVectorIcon
                              token={`${item.hintEmoji} ${item.blankAnswer}`}
                              size={24}
                              bwLineArt={isBwLineArt}
                            />
                          </div>
                          <div className="flex-1 leading-relaxed">
                            <span className="font-bold mr-1">{idx + 1}.</span>
                            <span>{item.sentenceBefore}</span>
                            {previewTab === "solution" ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold border border-emerald-400 mx-1">
                                {item.blankAnswer}
                              </span>
                            ) : (
                              <span className="inline-block min-w-[100px] border-b-2 border-dotted border-slate-800 mx-1 text-center text-transparent select-none">
                                ....................
                              </span>
                            )}
                            <span>{item.sentenceAfter}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── ACTIVITY 5: BRAIN & SUDOKU 4x4 (ตารางซูโดกุภาพเวกเตอร์ 4x4) ─── */}
                {template.brainPuzzles && template.brainPuzzles.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5">
                      <span>กิจกรรมเชาวน์ปัญญา ซูโดกุภาพเวกเตอร์ 4x4 และแบบรูปความสัมพันธ์</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {template.brainPuzzles.map((pz, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-300 bg-white space-y-2.5">
                          <div className="text-xs font-bold text-slate-900">
                            ข้อ {idx + 1}. {pz.instruction}
                          </div>
                          {pz.subtype === "sudoku-4x4" && pz.grid && (
                            <div className="grid grid-cols-4 w-48 mx-auto border-2 border-slate-900 bg-white">
                              {pz.grid.flat().map((cell, ci) => (
                                <div
                                  key={ci}
                                  className={`h-12 border border-slate-400 flex items-center justify-center ${
                                    cell === "?"
                                      ? previewTab === "solution"
                                        ? "bg-emerald-50"
                                        : "bg-slate-50"
                                      : ""
                                  }`}
                                >
                                  {cell === "?" ? (
                                    previewTab === "solution" ? (
                                      <WorksheetVectorIcon
                                        token={pz.answer}
                                        size={28}
                                        bwLineArt={isBwLineArt}
                                      />
                                    ) : (
                                      <span className="text-sm font-bold text-slate-400">?</span>
                                    )
                                  ) : (
                                    <WorksheetVectorIcon
                                      token={cell}
                                      size={28}
                                      bwLineArt={isBwLineArt}
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {pz.subtype === "pattern" && pz.sequence && (
                            <div className="flex items-center justify-center gap-1.5 flex-wrap bg-slate-50/60 p-3 rounded-lg border border-slate-200">
                              {pz.sequence.map((s, si) => (
                                <span
                                  key={si}
                                  className={`size-9 rounded-lg border flex items-center justify-center bg-white ${
                                    s === "?"
                                      ? previewTab === "solution"
                                        ? "border-2 border-emerald-600 bg-emerald-50"
                                        : "border-2 border-dashed border-slate-500"
                                      : "border-slate-300"
                                  }`}
                                >
                                  {s === "?" ? (
                                    previewTab === "solution" ? (
                                      <WorksheetVectorIcon
                                        token={pz.answer}
                                        size={22}
                                        bwLineArt={isBwLineArt}
                                      />
                                    ) : (
                                      <span className="text-xs font-bold text-slate-400">?</span>
                                    )
                                  ) : (
                                    <WorksheetVectorIcon
                                      token={s}
                                      size={22}
                                      bwLineArt={isBwLineArt}
                                    />
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                          {previewTab === "solution" && (
                            <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                              เฉลย: {pz.answer}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── ACTIVITY 6: MULTIPLE CHOICE QUESTIONS (แสดงเฉพาะใบงานวิชาการ/ข้อสอบ ไม่แสดงในใบงานศิลปะสร้างสรรค์) ─── */}
                {template.activityType !== "creative" && template.questions && template.questions.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="text-xs font-bold text-slate-900 bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5">
                      <span>แบบทดสอบวัดผลการเรียนรู้ตามตัวชี้วัดมาตรฐาน</span>
                    </div>
                    <div className="space-y-2.5">
                      {template.questions.map((q, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-slate-300 bg-white space-y-2">
                          <div className="font-bold text-xs text-slate-900">
                            ข้อ {idx + 1}. {q.questionText}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {q.choices.map((c, ci) => {
                              const labels = ["ก", "ข", "ค", "ง"];
                              const choiceLabel = labels[ci];
                              const isCorrect = choiceLabel === q.correctAnswer;
                              const showCorrect = previewTab === "solution" && isCorrect;

                              return (
                                <div
                                  key={ci}
                                  className={`p-2 rounded-lg border text-xs flex items-center gap-2 ${
                                    showCorrect
                                      ? "border-emerald-600 bg-emerald-50 text-emerald-950 font-bold"
                                      : "border-slate-300 bg-white text-slate-800"
                                  }`}
                                >
                                  <span
                                    className={`size-5 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                                      showCorrect
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-slate-400 bg-slate-50 text-slate-800"
                                    }`}
                                  >
                                    {choiceLabel}
                                  </span>
                                  <span className="flex-1">{c}</span>
                                  {showCorrect && <Check className="size-3.5 text-emerald-600 shrink-0" />}
                                </div>
                              );
                            })}
                          </div>
                          {previewTab === "solution" && q.explanation && (
                            <div className="text-xs text-emerald-900 bg-emerald-50/80 p-2 rounded-lg border border-emerald-200">
                              <strong>คำอธิบายเฉลย:</strong> {q.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ─── EDUORA SIGNATURE: CREATIVE & REFLECTION ZONE (แสดงเฉพาะใบงานวิชาการที่ยังไม่มีพื้นที่วาดภาพ) ─── */}
                {template.activityType !== "creative" && (
                  <div className="p-3 sm:p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 relative overflow-hidden space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <span className="size-5 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center text-xs">
                          💡
                        </span>
                        <span>พื้นที่ความคิดสร้างสรรค์ (Creative & Reflection Zone)</span>
                        <span className="text-slate-400 font-normal hidden sm:inline">
                          • วาดต่อเติม ระบายสี หรือเล่าเรื่องราวต่อ
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                        สำหรับนักเรียน
                      </span>
                    </div>

                    <div className="h-24 sm:h-28 rounded-xl border border-slate-200/80 bg-white/90 flex flex-col items-center justify-center text-slate-400 select-none p-3 text-center space-y-1">
                      <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                        <PenTool className="size-3.5 text-slate-400" />
                        <span>วาดรูป ระบายสี หรือบันทึกไอเดียของฉันตรงนี้</span>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        (ใช้ดินสอ ปากกา หรือสีไม้สร้างสรรค์ผลงานได้อย่างอิสระ)
                      </div>
                    </div>

                    {/* Corner Mascot looking at child's drawing */}
                    {selectedMascot?.img && (
                      <div className="absolute right-3.5 bottom-2.5 opacity-90 pointer-events-none hidden sm:block">
                        <img
                          src={selectedMascot.img}
                          alt={selectedMascot.name}
                          className={`size-14 object-contain drop-shadow-xs ${
                            isBwLineArt ? "grayscale contrast-125" : ""
                          }`}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Extra Note / Custom Question / Parent Signature Box */}
                {config.customExtraNote?.trim() && (
                  <div className="p-3 rounded-xl border border-dashed border-slate-400 bg-slate-50 text-xs text-slate-800 whitespace-pre-wrap">
                    <div className="font-bold text-slate-900 mb-1">บันทึกเพิ่มเติม / กิจกรรมเสริมจากคุณครู:</div>
                    <div>{config.customExtraNote}</div>
                  </div>
                )}

                {/* A4 Sheet Footer (Eduora Styled Minimal Footer) */}
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-600 font-bold">🌱 ข้อความให้กำลังใจ:</span>
                    <span className="font-medium text-slate-700">{config.encouragementNote}</span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    {config.customFooterRight?.trim() || "Class+ Worksheet Studio • หน้า 1/1"}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
