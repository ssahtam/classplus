// 📌 หน้าที่: รวบรวม "สิ่งที่ครูเลือก" จากฟอร์มแผนการสอนให้เป็นข้อกำหนดเดียวกัน
// DOC-6: ใช้ร่วมกันทั้ง prompt ที่ส่ง AI จริง (server) และคำสั่งที่ครูคัดลอกไปใช้เอง (client)
// เพื่อให้ข้อมูลที่ครูเลือกทุกช่องไปถึง prompt จริง และไม่เติมค่าที่ครูไม่ได้เลือกเสมือนว่าครูเลือก

import { DIRECTION_TAGS } from "./curriculum-standards";

/** ข้อมูลฟอร์มที่ใช้สร้างข้อกำหนด (รับ Partial เพราะ request จาก client อาจขาดบางช่อง) */
export interface DirectiveInput {
  hours?: number | string;
  timeLabel?: string;
  pedagogy?: string;
  pedagogies?: string[];
  objectiveK?: string;
  objectiveP?: string;
  objectiveA?: string;
  classroomVision?: string;
  classroomContext?: string;
  integrationSubject?: string;
  skills21?: string[];
  competencies?: string[];
  characteristics?: string[];
  directionTags?: string[];
  focus?: string;
  customRequest?: string;
  extraDetails?: string;
}

const txt = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => txt(x)).filter(Boolean) : [];

/** แปลงป้ายเวลา (เช่น "2 คาบ (100 นาที)") เป็นจำนวนชั่วโมง/คาบ หากอ่านไม่ได้ใช้ hours เดิม */
export function resolveLessonPlanHours(input: Pick<DirectiveInput, "hours" | "timeLabel">): number {
  const label = txt(input.timeLabel);
  const periodMatch = label.match(/(\d+)\s*(?:ชั่วโมง|ชม\.?|คาบ)/);
  if (periodMatch) {
    const n = Number(periodMatch[1]);
    if (n >= 1 && n <= 40) return n;
  }
  const minuteMatch = label.match(/(\d+)\s*นาที/);
  if (minuteMatch) {
    const n = Math.ceil(Number(minuteMatch[1]) / 50);
    if (n >= 1 && n <= 40) return n;
  }
  const h = Number(input.hours);
  return Number.isFinite(h) && h >= 1 ? Math.floor(h) : 1;
}

/** ป้ายเวลาเรียนที่ตรงกับจำนวนชั่วโมงจริง */
export function resolveLessonPlanTimeLabel(input: Pick<DirectiveInput, "hours" | "timeLabel">): string {
  const label = txt(input.timeLabel);
  if (label) return label;
  const h = resolveLessonPlanHours(input);
  return `${h} ชั่วโมง (${h * 50} นาที)`;
}

/** รวมคำสั่งเพิ่มเติมของครูโดยไม่ซ้ำกัน (customRequest/extraDetails มักเป็นข้อความเดียวกัน) */
export function collectTeacherRequests(input: DirectiveInput, customInstruction?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [customInstruction, input.customRequest, input.extraDetails, input.focus]) {
    const t = txt(s);
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

export interface TeacherDirective {
  key: keyof DirectiveInput | "directionTagDetails";
  label: string;
  value: string;
}

/** ข้อกำหนดทุกช่องที่ครูเลือกจริง (ไม่มีค่าเริ่มต้นแทรก) */
export function buildTeacherDirectives(input: DirectiveInput): TeacherDirective[] {
  const d: TeacherDirective[] = [];
  const push = (key: TeacherDirective["key"], label: string, value: string) => {
    if (value) d.push({ key, label, value });
  };

  push("pedagogy", "รูปแบบการสอนหลักที่ครูเลือก", txt(input.pedagogy));
  push("pedagogies", "เทคนิคการสอนที่ผสมผสาน", list(input.pedagogies).join(", "));
  push("objectiveK", "จุดประสงค์ด้านความรู้ (K) ที่ครูกำหนด", txt(input.objectiveK));
  push("objectiveP", "จุดประสงค์ด้านทักษะ (P) ที่ครูกำหนด", txt(input.objectiveP));
  push("objectiveA", "จุดประสงค์ด้านเจตคติ (A) ที่ครูกำหนด", txt(input.objectiveA));
  push("classroomVision", "สิ่งที่ครูอยากให้เกิดขึ้นในห้องเรียน", txt(input.classroomVision));
  push("classroomContext", "บริบทห้องเรียนและอุปกรณ์", txt(input.classroomContext));
  push("integrationSubject", "การบูรณาการข้ามกลุ่มสาระ", txt(input.integrationSubject));
  push("skills21", "ทักษะในศตวรรษที่ 21 ที่ครูเลือก", list(input.skills21).join(", "));
  push("competencies", "สมรรถนะสำคัญของผู้เรียนที่ครูเลือก", list(input.competencies).join(", "));
  push("characteristics", "คุณลักษณะอันพึงประสงค์ที่ครูเลือก", list(input.characteristics).join(", "));

  const tags = list(input.directionTags);
  push("directionTags", "แนวทางการจัดทำแผนที่ครูเลือก", tags.join(", "));
  const tagDetails = tags
    .map((t) => (DIRECTION_TAGS[t] ? `• ${t}: ${DIRECTION_TAGS[t]}` : ""))
    .filter(Boolean)
    .join("\n");
  push("directionTagDetails", "รายละเอียดแนวทางที่เลือก", tagDetails ? `\n${tagDetails}` : "");

  return d;
}

export function formatTeacherDirectives(directives: TeacherDirective[]): string {
  return directives.map((x) => `- ${x.label}: ${x.value}`).join("\n");
}
