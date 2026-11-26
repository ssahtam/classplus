// 📌 หน้าที่: ชุดสี/ปุ่มอาร์เคดสำหรับเกมและกิจกรรมหน้าชั้น (DESIGN_SYSTEM §3 Mode B บนกระดาษสีน้ำ §1.5)
// ใช้ร่วมกันทุกเกม (วงล้อ สล็อต กล่องรางวัล การ์ดสี จับเวลา คะแนนทีม) ให้หน้าตาเป็นชุดเดียว

export const INK = "#2B2A33";
export const PAPER = "#FAF7F2";

/** 4 สีหลักของเกม (▲ ◆ ● ■) + สีเสริมโทนสีน้ำ สำหรับช่องวงล้อ/การ์ด — สลับให้ช่องติดกันตัดกันชัด */
export const ARCADE_SLICES: Array<{ fill: string; light: string; text: string }> = [
  { fill: "#D93348", light: "#F0566A", text: "#FFFFFF" }, // แดง ▲
  { fill: "#1B6FE0", light: "#3B8BF0", text: "#FFFFFF" }, // น้ำเงิน ◆
  { fill: "#F2A516", light: "#FFD45A", text: INK }, // เหลือง ●
  { fill: "#168A4A", light: "#1F9E57", text: "#FFFFFF" }, // เขียว ■
  { fill: "#7B57D1", light: "#9B7BEA", text: "#FFFFFF" }, // ม่วง
  { fill: "#E86A1C", light: "#F78B42", text: "#FFFFFF" }, // ส้ม
  { fill: "#0E8F95", light: "#21AFB4", text: "#FFFFFF" }, // ฟ้าเขียว
  { fill: "#D0468F", light: "#EA6AAE", text: "#FFFFFF" }, // ชมพู
];

/** ช่องสุดท้ายไม่ชนสีกับช่องแรก (วงกลม) */
export function sliceColor(i: number, total: number) {
  const n = ARCADE_SLICES.length;
  let idx = i % n;
  if (total > 1 && i === total - 1 && idx === 0) idx = 2;
  return ARCADE_SLICES[idx];
}

const base =
  "relative inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-2xl border-[3px] border-[#2B2A33] font-[family-name:var(--font-prompt)] font-bold transition-[transform,box-shadow,filter] duration-100 " +
  "shadow-[0_6px_0_#2B2A33,inset_0_3px_0_rgba(255,255,255,.45)] hover:brightness-105 active:translate-y-[4px] active:shadow-[0_2px_0_#2B2A33,inset_0_3px_0_rgba(255,255,255,.35)] " +
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0 disabled:active:shadow-[0_6px_0_#2B2A33] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[rgba(61,90,214,.35)]";

export const arcadeBtn = {
  red: `${base} bg-[#D93348] text-white`,
  blue: `${base} bg-[#1B6FE0] text-white`,
  yellow: `${base} bg-[#F2A516] text-[#2B2A33]`,
  green: `${base} bg-[#168A4A] text-white`,
  paper: `${base} bg-white text-[#2B2A33]`,
};

export const arcadeSize = {
  md: "min-h-12 px-5 text-base",
  lg: "min-h-14 px-7 text-lg",
  xl: "min-h-[72px] px-9 text-xl sm:text-2xl",
};

/** ปุ่มไอคอนบนแถบเวที (เล็ก ขอบหมึกบาง) */
export const stageIconBtn =
  "inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2A33] bg-white px-2.5 text-sm font-semibold text-[#2B2A33] shadow-[0_3px_0_#2B2A33] transition active:translate-y-[2px] active:shadow-[0_1px_0_#2B2A33] hover:bg-[#FFF8E6] disabled:opacity-50";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
