// 📌 หน้าที่: ค่าคงที่ของระบบสถิติวิจัย (โครงงาน) — รายชื่อเหตุการณ์ที่อนุญาต, ข้อมูลพื้นฐาน, แบบสอบถาม SUS
// ตาราง/สิทธิ์อยู่ใน supabase/migrations/20261122120000_research_stats.sql · หน้าอธิบายผู้ใช้: /research
import { resolveActiveItem } from "@/lib/navigation/registry";

/** เปลี่ยนเมื่อข้อความความยินยอม (หน้า /research) เปลี่ยนสาระ */
export const CONSENT_VERSION = "v1-2026-11";

/** เหตุการณ์ที่เก็บได้ (ชื่อต้องตรง ^[a-z][a-z0-9_]{1,39}$ ตาม DB) — ห้ามมีชื่อคน/คะแนน/เนื้อหา */
export const RESEARCH_EVENTS = {
  page_view: "เปิดหน้า (ตามหมวดเมนู)",
  active_time: "เวลาที่เปิดแท็บอยู่ (วินาที)",
  attendance_saved: "บันทึกเช็คชื่อ",
  gradebook_exported: "ส่งออกสมุดคะแนน/ปพ.5",
  assignment_created: "สร้างงานมอบหมาย",
  lesson_plan_generated: "สร้างแผนการสอนด้วย AI",
  worksheet_generated: "สร้างใบงานด้วย AI",
  live_game_opened: "เปิดห้องเกมสด",
  document_exported: "พิมพ์/ส่งออกเอกสาร",
  sus_submitted: "ตอบแบบสอบถามความพึงพอใจ",
} as const;
export type ResearchEvent = keyof typeof RESEARCH_EVENTS;

/** รายละเอียดที่แนบกับเหตุการณ์ได้ (ค่าสั้น ไม่มีข้อมูลส่วนตัว) */
export type ResearchProps = { section?: string; game?: string; kind?: string; count?: number; sec?: number };

const PROP_KEYS: (keyof ResearchProps)[] = ["section", "game", "kind", "count", "sec"];
/** ตัดรายละเอียดให้เหลือเฉพาะคีย์ที่อนุญาต · ข้อความ ≤ 40 ตัว [a-z0-9_-] · ตัวเลขเป็นจำนวนเต็ม 0–100000 */
export function cleanResearchProps(props: ResearchProps | undefined): ResearchProps {
  const out: Record<string, string | number> = {};
  if (!props) return out;
  for (const k of PROP_KEYS) {
    const v = props[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.max(0, Math.min(100000, Math.round(v)));
    else if (typeof v === "string") {
      const s = v.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
      if (s) out[k] = s;
    }
  }
  return out as ResearchProps;
}

/** หมวดของหน้า = id ของเมนูใน registry (ไม่เก็บ URL เต็ม/รหัสห้อง) */
export function researchSectionFor(pathname: string): string {
  const item = resolveActiveItem(pathname || "/");
  return item?.id ?? "other";
}

/** ข้อมูลพื้นฐาน (ไม่บังคับ) — เก็บเป็นตัวเลือกเท่านั้น ไม่มีช่องพิมพ์อิสระ */
export const BACKGROUND_FIELDS = [
  { key: "role", label: "บทบาท", options: { homeroom: "ครูประจำชั้น", subject: "ครูประจำวิชา", both: "ทั้งสองอย่าง", admin: "ผู้บริหาร/ฝ่ายวิชาการ" } },
  { key: "level", label: "ระดับชั้นที่สอน", options: { kindergarten: "อนุบาล", primary: "ประถม", secondary: "มัธยม", mixed: "หลายระดับ" } },
  { key: "subject", label: "กลุ่มสาระหลัก", options: { thai: "ภาษาไทย", math: "คณิตศาสตร์", science: "วิทยาศาสตร์", social: "สังคมศึกษา", english: "ภาษาต่างประเทศ", arts: "ศิลปะ/ดนตรี", pe: "สุขศึกษา/พลศึกษา", career: "การงานอาชีพ", other: "อื่น ๆ" } },
  { key: "years", label: "ประสบการณ์สอน", options: { y0_2: "0–2 ปี", y3_5: "3–5 ปี", y6_10: "6–10 ปี", y11p: "มากกว่า 10 ปี" } },
  { key: "region", label: "ภูมิภาค", options: { north: "เหนือ", northeast: "อีสาน", central: "กลาง", east: "ตะวันออก", west: "ตะวันตก", south: "ใต้", bangkok: "กรุงเทพฯ" } },
] as const;
export type ResearchBackground = Partial<Record<(typeof BACKGROUND_FIELDS)[number]["key"], string>>;

export function cleanBackground(bg: ResearchBackground): ResearchBackground {
  const out: ResearchBackground = {};
  for (const f of BACKGROUND_FIELDS) {
    const v = bg[f.key];
    if (v && v in f.options) out[f.key] = v;
  }
  return out;
}

/** แบบสอบถาม SUS มาตรฐาน 10 ข้อ (Brooke 1996) ฉบับภาษาไทย — ข้อคี่เชิงบวก ข้อคู่เชิงลบ */
export const SUS_ITEMS = [
  "ฉันคิดว่าอยากใช้ Class+ บ่อย ๆ",
  "ฉันรู้สึกว่า Class+ ซับซ้อนเกินจำเป็น",
  "ฉันคิดว่า Class+ ใช้งานง่าย",
  "ฉันคิดว่าต้องมีคนช่วยสอนจึงจะใช้ Class+ ได้",
  "ฉันพบว่าเครื่องมือต่าง ๆ ใน Class+ ทำงานเข้ากันได้ดี",
  "ฉันคิดว่า Class+ มีส่วนที่ไม่สอดคล้องกันมากเกินไป",
  "ฉันคิดว่าครูส่วนใหญ่จะเรียนรู้การใช้ Class+ ได้เร็ว",
  "ฉันพบว่า Class+ ใช้งานยุ่งยาก",
  "ฉันรู้สึกมั่นใจเมื่อใช้ Class+",
  "ฉันต้องเรียนรู้หลายอย่างก่อนจะเริ่มใช้ Class+ ได้",
] as const;
export const SUS_SCALE = ["ไม่เห็นด้วยอย่างยิ่ง", "ไม่เห็นด้วย", "เฉย ๆ", "เห็นด้วย", "เห็นด้วยอย่างยิ่ง"] as const;
/** ชวนตอบ SUS หลังยินยอมแล้วกี่วัน */
export const SUS_AFTER_DAYS = 14;

/** คะแนน SUS 0–100 (ตรงกับ public.sus_score ใน DB) — null ถ้าตอบไม่ครบ */
export function susScore(answers: readonly number[]): number | null {
  if (answers.length !== 10 || answers.some((a) => !Number.isInteger(a) || a < 1 || a > 5)) return null;
  const sum = answers.reduce((s, a, i) => s + (i % 2 === 0 ? a - 1 : 5 - a), 0);
  return sum * 2.5;
}

/** ระดับคะแนน SUS ตามเกณฑ์ที่ใช้กันทั่วไป (ค่าเฉลี่ยระบบทั่วไป ≈ 68) */
export function susBand(score: number): string {
  if (score >= 85) return "ดีเยี่ยม";
  if (score >= 72) return "ดี";
  if (score >= 68) return "ใช้ได้ (สูงกว่าค่าเฉลี่ย)";
  if (score >= 51) return "พอใช้ (ต่ำกว่าค่าเฉลี่ย)";
  return "ต้องปรับปรุง";
}
