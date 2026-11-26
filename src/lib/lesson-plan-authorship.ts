// 📌 หน้าที่: ช่องข้อมูลที่ต้องมาจาก "ผู้กรอกจริง" เท่านั้นในแผนการสอน (DOC-6B)
// - ชื่อครู/รหัสครู: จากครูหรือโปรไฟล์ที่ความหมายตรงกับช่อง ไม่มีให้ว่าง ห้ามค่าตายตัว/อีเมล/auth user ID
// - ความเห็นครูพี่เลี้ยงและบันทึกหลังสอน: AI/provider ห้ามเขียน ระบบห้ามเติม รักษาค่าเดิมรวมถึงค่าว่าง

/** ช่องว่างสำหรับเขียนด้วยมือในเอกสารพิมพ์ (ไม่ใช่ข้อมูลแต่งขึ้น) */
export const BLANK_FILL_LINE = "........................................";

export interface TeacherFieldsFromProfile {
  teacherName: string;
  teacherCode: string;
  schoolName: string;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * DOC-6D1: ค่าผู้จัดทำของแผน — input มีฟิลด์เป็น string (รวม "" ที่ครูล้าง) ใช้ค่านั้นเสมอ
 * fallback ไป plan เฉพาะเมื่อ input ไม่มีฟิลด์ (แผนเก่าก่อนมีฟิลด์นี้) เพื่อรักษาข้อมูลเก่า
 */
export function pickPlanAuthorText(inputValue: unknown, planValue: unknown): string {
  return typeof inputValue === "string" ? inputValue.trim() : str(planValue);
}

/**
 * อ่านข้อมูลครูจาก Supabase user_metadata เฉพาะ key ที่ความหมายตรงกับช่อง
 * ชื่อ: full_name / name · รหัสครู: teacher_code · โรงเรียน: school_name / school
 * ไม่ใช้ display_name (ชื่อแสดงผล), email, student_id หรือ user.id
 */
export function resolveTeacherFieldsFromAuthMetadata(meta: unknown): TeacherFieldsFromProfile {
  const m = meta && typeof meta === "object" && !Array.isArray(meta) ? (meta as Record<string, unknown>) : {};
  return {
    teacherName: str(m.full_name) || str(m.name),
    teacherCode: str(m.teacher_code),
    schoolName: str(m.school_name) || str(m.school),
  };
}

/**
 * DOC-6C: ชื่อโรงเรียนของแผน = ค่าที่ครูกรอก/แก้ในแผน (input ก่อน แล้วจึง plan สำหรับแผนเก่า)
 * ช่องแก้ไขในแผนเขียนทั้งสองค่าพร้อมกัน ค่าว่างที่ครูล้างจึงคงว่าง ไม่มี → "" (ห้ามเติมชื่อเดโม)
 */
export function resolvePlanSchoolName(
  input?: { schoolName?: unknown } | null,
  plan?: { schoolName?: unknown } | null
): string {
  return pickPlanAuthorText(input?.schoolName, plan?.schoolName);
}

export interface PlanAuthor {
  teacherName: string;
  teacherCode: string;
  schoolName: string;
  educationalServiceArea: string;
  affiliation: string;
}

/**
 * DOC-6D: ข้อมูลผู้จัดทำของแผนชุดเดียวที่หน้าแสดงผลและไฟล์ส่งออกใช้ร่วมกัน (ไม่อ่านโปรไฟล์ปัจจุบัน)
 * ไม่มี → "" ให้ผู้แสดงผลเลือกเว้นว่าง/เส้นเขียนมือ/"ยังไม่ได้ระบุ" ตามบริบท
 */
export function resolvePlanAuthor(
  input?: { teacherName?: unknown; teacherCode?: unknown; schoolName?: unknown; educationalServiceArea?: unknown; affiliation?: unknown } | null,
  plan?: { teacherName?: unknown; teacherCode?: unknown; schoolName?: unknown } | null
): PlanAuthor {
  return {
    teacherName: pickPlanAuthorText(input?.teacherName, plan?.teacherName),
    teacherCode: pickPlanAuthorText(input?.teacherCode, plan?.teacherCode),
    schoolName: resolvePlanSchoolName(input, plan),
    educationalServiceArea: str(input?.educationalServiceArea),
    affiliation: str(input?.affiliation),
  };
}

/** ชื่อพร้อมคำนำหน้า "ครู" โดยไม่ซ้ำเมื่อครูกรอกคำนำหน้าไว้แล้ว */
export function withTeacherPrefix(name: string): string {
  return /^(คุณครู|ครู)/.test(name) ? name : `ครู${name}`;
}

/** ช่องบันทึกหลังสอนที่เป็นข้อความของผู้กรอก */
export const AUTHOR_TEXT_POST_NOTE_FIELDS = [
  "mentorFeedback",
  "observationsAndProblems",
  "suggestionsAndSolutions",
  "improvementsAfterFix",
] as const;

/** ค่าที่ผู้กรอกบันทึกไว้: string (รวม "") ใช้ตามจริงทุกตัวอักษร, ไม่ใช่ string → ใช้ค่าเดิม */
export function pickAuthoredText(raw: unknown, existing: string | undefined): string {
  if (typeof raw === "string") return raw;
  return typeof existing === "string" ? existing : "";
}

/**
 * ผลสร้างแผนใหม่จาก provider: ตัด postNotes ทั้งหมด (ความเห็นพี่เลี้ยง ผลหลังสอน สถิติ) ชื่อ/รหัสครู และชื่อโรงเรียน (DOC-6C)
 * แผนใหม่จึงมีช่องเหล่านี้ว่างหรือเป็นค่าที่ครูกรอก แม้ provider จะส่งข้อความมา
 */
export function stripProviderAuthorFields(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const strip = (obj: Record<string, unknown>): Record<string, unknown> => {
    const { postNotes: _p, teacherName: _n, teacherCode: _c, schoolName: _s, ...rest } = obj;
    return rest;
  };
  const rawObj = raw as Record<string, unknown>;
  const out = strip(rawObj);
  for (const k of ["lessonPlan", "plan"] as const) {
    const inner = rawObj[k];
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      out[k] = strip(inner as Record<string, unknown>);
    }
  }
  return out;
}
