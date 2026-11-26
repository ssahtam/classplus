"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Check, Sparkles, X, Palette } from "lucide-react";
import { ClassPlusMark } from "@/components/brand/ClassPlusMark";

export type ClassPlusLogoVariant =
  | "watercolor-flat"
  | "style6-warm-crayon"
  | "ribbon-loop"
  | "minimal-c-plus"
  | "bento-grid"
  | "academic-shield"
  | "swiss-monogram"
  | "grad-spark"
  | "brand-img-1"
  | "brand-img-2"
  | "brand-img-3"
  | "brand-img-4";

export interface LogoOptionMeta {
  id: ClassPlusLogoVariant;
  name: string;
  subtitle: string;
  tag: string;
  category: "crayon-style6" | "vector" | "3d-render";
}

export const CLASS_PLUS_LOGO_OPTIONS: LogoOptionMeta[] = [
  {
    id: "watercolor-flat",
    name: "Class+ สีน้ำ (โลโก้หลัก)",
    subtitle: "ตัว C สีขาวและเครื่องหมายบวกสีพีชบนพื้น Ultramarine — โลโก้ทางการของ Class+",
    tag: "ค่าหลัก",
    category: "vector",
  },
  {
    id: "style6-warm-crayon",
    name: "แบบที่ 6.3 • C+ ลายเส้นปากกามาร์คเกอร์ & ดาวดูเดิล",
    subtitle: "ริบบิ้นตัว C ตวัดเชื่อมกับเครื่องหมาย + ลายเส้นวาดมือสีพาสเทลสดใส",
    tag: "Doodle Line-Art",
    category: "crayon-style6",
  },
  {
    id: "ribbon-loop",
    name: "แบบที่ 6.4 • C+ ริบบิ้นมินิมอลโทนอุ่น (Clean Warm Theme)",
    subtitle: "ต้นฉบับแบบที่ 6 ปรับโทนสีครีม-อำพัน-มรกต ให้เข้ากับธีมเว็บไซต์โดยไม่มีตัวการ์ตูน",
    tag: "Minimal Warm",
    category: "crayon-style6",
  },
  {
    id: "minimal-c-plus",
    name: "แบบที่ 1 • Minimal Geometric C+",
    subtitle: "เส้นสายเรขาคณิตตัว C ผสานเครื่องหมาย + สไตล์ Apple / Linear",
    tag: "มินิมอล",
    category: "vector",
  },
  {
    id: "bento-grid",
    name: "แบบที่ 2 • Modular Bento Plus",
    subtitle: "บล็อกห้องเรียนอัจฉริยะ 4 ช่อง เรียงเป็นตัว C และเครื่องหมาย +",
    tag: "Modern SaaS",
    category: "vector",
  },
  {
    id: "academic-shield",
    name: "แบบที่ 3 • Academic Crest +",
    subtitle: "โล่เกียรติยศการศึกษาและหนังสือเปิด พร้อมประกายเครื่องหมาย +",
    tag: "ทางการ • วิชาการ",
    category: "vector",
  },
  {
    id: "swiss-monogram",
    name: "แบบที่ 4 • Swiss Black & Gold",
    subtitle: "โมโนแกรม C+ คอนทราสต์สูง เรียบหรู คมชัดทุกขนาด",
    tag: "High-Contrast",
    category: "vector",
  },
  {
    id: "grad-spark",
    name: "แบบที่ 5 • Mortarboard Spark +",
    subtitle: "หมวกบัณฑิตมินิมอลผสานเข้ากับเครื่องหมาย + ตรงกลาง",
    tag: "EdTech",
    category: "vector",
  },
  {
    id: "brand-img-1",
    name: "แบบที่ 7 • Indigo Geometric Icon",
    subtitle: "ไอคอนแอปทรง Squircle เวกเตอร์ C+ สีน้ำเงิน-เขียวมรกต",
    tag: "App Icon",
    category: "3d-render",
  },
  {
    id: "brand-img-2",
    name: "แบบที่ 8 • 3D Glass & Clay Studio",
    subtitle: "ไอคอน 3 มิติวัสดุใสและดินปั้นนุ่มนวล สไตล์ macOS Sonoma",
    tag: "3D Studio",
    category: "3d-render",
  },
  {
    id: "brand-img-3",
    name: "แบบที่ 9 • Royal Academic Emblem",
    subtitle: "ตราโล่โรงเรียนยุคใหม่ ขอบทองพรีเมียมและหนังสือ C+",
    tag: "Crest Icon",
    category: "3d-render",
  },
  {
    id: "brand-img-4",
    name: "แบบที่ 10 • Isometric Cube Plus",
    subtitle: "ลูกบาศก์ 3 มิติเรียงตัวเป็น C+ โทนเขียวมรกต-ทอง",
    tag: "3D Cube",
    category: "3d-render",
  },
];

// v3: เปลี่ยนโลโก้หลักเป็น watercolor-flat (2026-11-20) — ค่าที่เคยเลือกไว้ใน v2 ไม่ถูกนำมาใช้ต่อ
const STORAGE_KEY = "classplus_logo_variant_v3";
const EVENT_NAME = "classplus-logo-changed";
const DEFAULT_VARIANT: ClassPlusLogoVariant = "watercolor-flat";

export function getSavedLogoVariant(): ClassPlusLogoVariant {
  if (typeof window === "undefined") return DEFAULT_VARIANT;
  const saved = localStorage.getItem(STORAGE_KEY) as ClassPlusLogoVariant | null;
  if (saved && CLASS_PLUS_LOGO_OPTIONS.some((o) => o.id === saved)) {
    return saved;
  }
  return DEFAULT_VARIANT;
}

export function setSavedLogoVariant(variant: ClassPlusLogoVariant) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, variant);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: variant }));
}

export function useClassPlusLogoVariant(): [
  ClassPlusLogoVariant,
  (v: ClassPlusLogoVariant) => void
] {
  // อ่านจาก localStorage ผ่าน external store (HTML ฝั่ง server = ค่าหลัก)
  const variant = useSyncExternalStore(subscribeLogoVariant, getSavedLogoVariant, () => DEFAULT_VARIANT);
  return [variant, setSavedLogoVariant];
}

function subscribeLogoVariant(onChange: () => void) {
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function ClassPlusLogoMark({
  variant,
  size = 40,
  className = "",
}: {
  variant?: ClassPlusLogoVariant;
  size?: number;
  className?: string;
}) {
  const [activeVariant] = useClassPlusLogoVariant();
  const current = variant || activeVariant;

  const commonStyle = { width: size, height: size };

  // ─── โลโก้หลัก (Watercolor flat) ───
  if (current === "watercolor-flat") {
    return <ClassPlusMark size={size} className={className} />;
  }

  // ─── Style 6.3: Warm Crayon Doodle Marker Image ───
  if (current === "style6-warm-crayon") {
    return (
      <img
        src="/images/brand/classplus-style6-warm-crayon.png"
        alt="Class+ Warm Crayon Logo"
        style={commonStyle}
        className={`rounded-xl object-contain shrink-0 ${className}`}
      />
    );
  }

  // ─── Style 6.4: Clean Warm Theme Ribbon C+ (SVG) ───
  if (current === "ribbon-loop") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        style={commonStyle}
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id="cp-warm-ribbon" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="50%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="#FFFBEB" />
        <rect x="2" y="2" width="60" height="60" rx="14" stroke="#18181B" strokeWidth="3" />
        {/* Black Outline under C */}
        <path
          d="M37 19C30 14.5 20 18 17.5 26.5C15 35 20 44.5 29 46.5C35 47.8 40.5 45 43 40"
          stroke="#18181B"
          strokeWidth="10.5"
          strokeLinecap="round"
        />
        <path
          d="M37 19C30 14.5 20 18 17.5 26.5C15 35 20 44.5 29 46.5C35 47.8 40.5 45 43 40"
          stroke="url(#cp-warm-ribbon)"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        {/* Plus with Outline */}
        <path
          d="M44 20V34M37 27H51"
          stroke="#18181B"
          strokeWidth="8.5"
          strokeLinecap="round"
        />
        <path
          d="M44 20V34M37 27H51"
          stroke="#34D399"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (current === "brand-img-1") {
    return (
      <img
        src="/images/brand/classplus-logo-1-minimal-geometric.png"
        alt="Class+ Logo"
        style={commonStyle}
        className={`rounded-xl object-cover shadow-xs ${className}`}
      />
    );
  }
  if (current === "brand-img-2") {
    return (
      <img
        src="/images/brand/classplus-logo-2-3d-clay.png"
        alt="Class+ Logo"
        style={commonStyle}
        className={`rounded-xl object-cover shadow-xs ${className}`}
      />
    );
  }
  if (current === "brand-img-3") {
    return (
      <img
        src="/images/brand/classplus-logo-3-academic-crest.png"
        alt="Class+ Logo"
        style={commonStyle}
        className={`rounded-xl object-cover shadow-xs ${className}`}
      />
    );
  }
  if (current === "brand-img-4") {
    return (
      <img
        src="/images/brand/classplus-logo-4-modern-cube.png"
        alt="Class+ Logo"
        style={commonStyle}
        className={`rounded-xl object-cover shadow-xs ${className}`}
      />
    );
  }

  if (current === "bento-grid") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        style={commonStyle}
        className={`shrink-0 ${className}`}
      >
        <rect width="64" height="64" rx="16" fill="#0F172A" />
        <rect x="12" y="12" width="18" height="18" rx="5" fill="#38BDF8" />
        <rect x="12" y="34" width="18" height="18" rx="5" fill="#818CF8" />
        <rect x="34" y="34" width="18" height="18" rx="5" fill="#34D399" />
        <path
          d="M43 13V29M35 21H51"
          stroke="#FBBF24"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (current === "academic-shield") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        style={commonStyle}
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id="cp-shield-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#cp-shield-bg)" />
        <path
          d="M32 10L50 17V31C50 43.5 42.2 51.8 32 55C21.8 51.8 14 43.5 14 31V17L32 10Z"
          fill="#1E40AF"
          stroke="#FBBF24"
          strokeWidth="2.5"
        />
        <path
          d="M35 24C32.5 22 28.5 22.2 26 24.8C23.5 27.4 23.5 32.6 26 35.2C28.5 37.8 32.5 38 35 36"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M41 25V35M36 30H46"
          stroke="#FBBF24"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (current === "swiss-monogram") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        style={commonStyle}
        className={`shrink-0 ${className}`}
      >
        <rect width="64" height="64" rx="16" fill="#18181B" />
        <rect x="3" y="3" width="58" height="58" rx="13" stroke="#3F3F46" strokeWidth="1.5" />
        <path
          d="M36 20H24C19.5817 20 16 23.5817 16 28V36C16 40.4183 19.5817 44 24 44H36"
          stroke="#FAFAFA"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <rect x="34" y="22" width="18" height="18" rx="5" fill="#F59E0B" />
        <path
          d="M43 26.5V35.5M38.5 31H47.5"
          stroke="#18181B"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (current === "grad-spark") {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        style={commonStyle}
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id="cp-grad-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#cp-grad-bg)" />
        <path
          d="M32 13L52 23L32 33L12 23L32 13Z"
          fill="#FFFFFF"
        />
        <path
          d="M20 28V38C20 42 25.5 46 32 46C38.5 46 44 42 44 38V28"
          stroke="#A7F3D0"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="46" cy="44" r="10" fill="#FBBF24" />
        <path
          d="M46 39.5V48.5M41.5 44H50.5"
          stroke="#064E3B"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Fallback: "minimal-c-plus"
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      style={commonStyle}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="cp-min-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id="cp-min-c" x1="14" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#cp-min-bg)" />
      <path
        d="M36.5 18.5C33.8 16.8 30.5 16.2 27 16.8C19.8 18 15 24.8 15.8 32.8C16.6 40.2 22.8 46 30.2 46.2C33.2 46.3 36 45.4 38.2 43.8"
        stroke="url(#cp-min-c)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M43 23V39M35 31H51"
        stroke="#10B981"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="43" cy="31" r="2.5" fill="#FBBF24" />
    </svg>
  );
}

/**
 * Full Brand Lockup (Logo Mark + "Class+" Typography + Optional Picker Button)
 */
export function ClassPlusBrandLockup({
  size = 42,
  subtitle = "ระบบปฏิบัติการชั้นเรียนยุคใหม่",
  collapsed = false,
  showProBadge = true,
  allowPicker = false,
  darkText = true,
}: {
  size?: number;
  subtitle?: string;
  collapsed?: boolean;
  showProBadge?: boolean;
  allowPicker?: boolean;
  darkText?: boolean;
}) {
  const [openModal, setOpenModal] = useState(false);

  return (
    <>
      <div className="inline-flex items-center gap-2.5">
        <div className="relative shrink-0">
          <ClassPlusLogoMark size={size} />
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-900 bg-emerald-400"
            title="Class+ Ready"
          />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`text-lg font-black tracking-tight truncate ${
                  darkText ? "text-slate-900" : "text-white"
                }`}
              >
                Class
                <span className="text-emerald-600 drop-shadow-[0.5px_0.5px_0_#18181b]">
                  +
                </span>
              </span>
              {showProBadge && (
                <span className="rounded-md border-[1.5px] border-slate-900 bg-amber-300 px-1.5 py-0.2 text-[9px] font-black text-slate-900 uppercase tracking-wider shadow-[1.5px_1.5px_0_#18181b]">
                  PRO
                </span>
              )}
              {allowPicker && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpenModal(true);
                  }}
                  title="คลิกเพื่อเลือกเปลี่ยนดีไซน์โลโก้ Class+"
                  className="ml-0.5 inline-flex items-center gap-1 rounded-lg border-[1.5px] border-slate-800 bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-800 shadow-[1.5px_1.5px_0_#18181b] hover:bg-amber-200 transition active:translate-y-0.5"
                >
                  <Palette className="h-3 w-3 text-amber-700" />
                  <span>โลโก้</span>
                </button>
              )}
            </div>
            {subtitle && (
              <p
                className={`text-[10px] font-bold truncate ${
                  darkText ? "text-slate-600" : "text-slate-300"
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        )}
      </div>

      {openModal && (
        <ClassPlusLogoPickerModal onClose={() => setOpenModal(false)} />
      )}
    </>
  );
}

/**
 * Interactive Modal allowing the user to preview and switch between all Class+ logos live
 */
export function ClassPlusLogoPickerModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const [activeVariant, setVariant] = useClassPlusLogoVariant();

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-slate-900 bg-[#FFFDF9] shadow-[6px_6px_0_#18181b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-900 px-6 py-4 bg-amber-100/70">
          <div className="flex items-center gap-3">
            <ClassPlusLogoMark variant={activeVariant} size={48} />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900">
                  โลโก้แบรนด์ Class+
                </h2>
                <span className="rounded-full border border-slate-900 bg-emerald-300 px-2.5 py-0.5 text-[11px] font-black text-slate-900">
                  เข้าชุดกับมาสคอตเว็บ
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-600">
                คลิกเลือกรูปแบบโลโก้ที่คุณชอบ ระบบจะบันทึกและเปลี่ยนโลโก้บนแถบเมนูและหัวเว็บให้อัตโนมัติ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl border-2 border-slate-900 bg-white text-slate-800 hover:bg-rose-100 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Grid of Logos */}
        <div className="overflow-y-auto p-6 space-y-6">
          {/* Highlighted Section: Style 6 (crayon & warm theme) */}
          <div className="rounded-2xl border-2 border-slate-900 bg-amber-50/60 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                ⭐ ดีไซน์แบบที่ 6 (โทนสีเทียน)
              </h3>
              <span className="text-[11px] font-bold text-amber-900">
                โทนสีครีม-ส้มอำพัน-เขียวมิ้นต์ ขอบเส้นหมึกดำสไตล์การ์ตูนญี่ปุ่น
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CLASS_PLUS_LOGO_OPTIONS.filter(
                (o) => o.category === "crayon-style6"
              ).map((opt) => {
                const selected = activeVariant === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVariant(opt.id)}
                    className={`group flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all ${
                      selected
                        ? "border-slate-900 bg-white shadow-[4px_4px_0_#18181b]"
                        : "border-slate-300 bg-white/90 hover:border-slate-900"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <ClassPlusLogoMark variant={opt.id} size={64} />
                        <div>
                          <span className="inline-block rounded-md border border-slate-900 bg-amber-200 px-2 py-0.5 text-[10px] font-black text-slate-900">
                            {opt.tag}
                          </span>
                          <div className="mt-1 flex items-baseline gap-0.5">
                            <span className="text-lg font-black tracking-tight text-slate-900">
                              Class
                            </span>
                            <span className="text-lg font-black text-emerald-600">
                              +
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-slate-800 mt-0.5">
                            {opt.name}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
                          selected
                            ? "border-slate-900 bg-emerald-500 text-white"
                            : "border-slate-300 bg-white text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-600 leading-relaxed">
                      {opt.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Other Vector Styles */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                ตัวเลือกเสริม • โลโก้เวกเตอร์มาตรฐาน (5 แบบ)
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CLASS_PLUS_LOGO_OPTIONS.filter((o) => o.category === "vector").map(
                (opt) => {
                  const selected = activeVariant === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVariant(opt.id)}
                      className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                        selected
                          ? "border-slate-900 bg-emerald-50/40 ring-2 ring-slate-900/10"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <ClassPlusLogoMark variant={opt.id} size={44} />
                          <div>
                            <p className="text-xs font-extrabold text-slate-800">
                              {opt.name}
                            </p>
                            <p className="text-[10px] text-slate-500 line-clamp-1">
                              {opt.subtitle}
                            </p>
                          </div>
                        </div>
                        {selected && (
                          <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t-2 border-slate-900 bg-amber-50 px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Sparkles className="h-4 w-4 text-amber-600" />
            <span>
              กำลังใช้งาน:{" "}
              <strong className="font-black text-slate-900">
                {CLASS_PLUS_LOGO_OPTIONS.find((o) => o.id === activeVariant)?.name}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-2 border-slate-900 bg-emerald-400 px-5 py-2 text-xs font-black text-slate-900 shadow-[2px_2px_0_#18181b] hover:bg-emerald-300 transition"
          >
            บันทึกและใช้งานโลโก้นี้
          </button>
        </div>
      </div>
    </div>
  );
}
