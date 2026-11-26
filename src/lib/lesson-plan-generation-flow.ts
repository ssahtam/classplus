// 📌 หน้าที่: ตรรกะฝั่ง client ของวงจรสร้างแผน (ตีความผล API → บันทึก → เปิดกลับ) แยกจาก UI เพื่อทดสอบโค้ดจริงได้
// DOC-6: AI ล้มเหลว/payload ผิดรูปแบบ → ไม่สำเร็จ ไม่ทับข้อมูลเดิม (SYSTEM-7A: ระบบแสตมป์ถูกถอดแล้ว)
//        แผนใหม่ที่ไม่มีใบงาน/ข้อสอบจาก AI → ล้างค่าเป็น undefined ไม่ติดของแผนก่อน
//        ป้ายผู้ให้บริการต้องมาจาก provider/model ที่ route ตอบจริง

import {
  countImportedPlanSections,
  generateAuthenticExam,
  isValidAiExamContent,
  isValidAiWorksheetContent,
  isValidFullPlanResponse,
  normalizeCompleteLessonPlan,
  parseImportedPlanText,
  type ActivityWorksheetContent,
  type ExamContent,
  type TypedExam,
} from "./thai-curriculum-brain";
import type {
  LessonPlanContent,
  LessonPlanInput,
  PlanGenerationMeta,
  PlanSource,
  SavedLessonPlan,
} from "./lesson-plan";
import { AI_PROVIDER_INFO, describeActualAiEngine, normalizeAiProvider } from "./ai-provider-info";

export type GenerateOutcome =
  | {
      ok: true;
      plan: LessonPlanContent;
      activityWorksheet: ActivityWorksheetContent | undefined;
      exam: ExamContent | undefined;
      meta: PlanGenerationMeta;
      engineLabel: string;
      fallbackNotice: string | null;
    }
  | { ok: false; message: string };

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function interpretGenerateResponse(
  httpOk: boolean,
  data: unknown,
  input: LessonPlanInput,
  nowIso: string = new Date().toISOString()
): GenerateOutcome {
  // DOC-6A: ตรวจแผนเต็มก่อน normalize — plan:{} / error payload / โครงสร้างผิด ไม่นับเป็นสำเร็จ
  if (!httpOk || !isValidFullPlanResponse(data)) {
    const d = isPlainObject(data) ? data : {};
    const msg =
      (typeof d.message === "string" && d.message) ||
      (typeof d.error === "string" && d.error) ||
      "สร้างแผนการสอนด้วย AI ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
    return { ok: false, message: msg };
  }

  const plan = normalizeCompleteLessonPlan(data.plan, input, data.plan as unknown as LessonPlanContent);
  const provider = typeof data.provider === "string" && data.provider ? data.provider : "unknown";
  const model = typeof data.model === "string" && data.model ? data.model : "unknown";
  const requestedProvider = typeof data.requestedProvider === "string" ? data.requestedProvider : undefined;
  const providerFallback = data.providerFallback === true;
  const engineLabel = describeActualAiEngine(provider, model);

  const fallbackNotice = providerFallback
    ? `โหมดที่เลือก (${AI_PROVIDER_INFO[normalizeAiProvider(requestedProvider)].label}) ไม่พร้อม ระบบจึงสร้างด้วย ${engineLabel} แทน`
    : null;

  return {
    ok: true,
    plan,
    // null/ไม่มี = AI ไม่ได้สร้างส่วนนี้ ต้องเป็น undefined (ห้ามคงของแผนก่อน)
    // DOC-6A: ใช้ validator เนื้อหาจริงร่วมกับเส้นทางใบงาน/ข้อสอบเฉพาะ ไม่ผ่าน = ไม่มีส่วนเสริมจาก AI
    activityWorksheet: isValidAiWorksheetContent(data.activityWorksheet)
      ? (data.activityWorksheet as ActivityWorksheetContent)
      : undefined,
    exam: isValidAiExamContent(data.exam) ? tagExamOrigin(data.exam as ExamContent, "ai") : undefined,
    meta: { provider, model, requestedProvider, providerFallback, generatedAt: nowIso },
    engineLabel,
    fallbackNotice,
  };
}

export function planSourceFromProvider(provider: string): PlanSource {
  if (provider === "gemini") return "gemini";
  if (provider === "pollinations") return "pollinations";
  return "openai";
}

export function buildGeneratedPlanRecord(
  id: string,
  input: LessonPlanInput,
  outcome: Extract<GenerateOutcome, { ok: true }>
): SavedLessonPlan {
  return {
    id,
    status: "done",
    input,
    plan: outcome.plan,
    activityWorksheet: outcome.activityWorksheet,
    exam: outcome.exam,
    source: planSourceFromProvider(outcome.meta.provider),
    generatedBy: outcome.meta,
    updatedAt: outcome.meta.generatedAt,
  };
}

/** แทรกแผนใหม่ไว้บนสุดโดยไม่ทับแผนอื่น */
export function prependSavedPlan(list: SavedLessonPlan[], record: SavedLessonPlan): SavedLessonPlan[] {
  return [record, ...list.filter((s) => s.id !== record.id)];
}

/**
 * ผลของคำขอ AI ยังใช้ได้หรือไม่ — ถ้าครูสลับแผนระหว่างรอ ให้ทิ้งผล (ไม่บันทึก ไม่ทับแผนที่เปิดอยู่)
 */
export function isRequestStillActive(startPlanId: string | null, currentPlanId: string | null): boolean {
  return startPlanId === currentPlanId;
}

export const MIN_IMPORT_SECTIONS = 2;

export type ImportOutcome =
  | { ok: true; plan: LessonPlanContent; recognizedSections: number }
  | { ok: false; message: string; recognizedSections: number };

/** นำเข้าข้อความแผนจาก AI ภายนอก — ต้องพบหัวข้อแผนจริงอย่างน้อย 2 ส่วน มิฉะนั้นไม่สร้างแผนเทมเพลตมาอ้างว่านำเข้าสำเร็จ */
export function interpretImportedPlanText(rawText: string, input: LessonPlanInput): ImportOutcome {
  const recognizedSections = countImportedPlanSections(rawText);
  if (recognizedSections < MIN_IMPORT_SECTIONS) {
    return {
      ok: false,
      recognizedSections,
      message:
        "ไม่พบโครงสร้างแผนการสอนในข้อความ (ต้องมีหัวข้อ เช่น สาระสำคัญ จุดประสงค์การเรียนรู้ กิจกรรมการเรียนรู้ อย่างน้อย 2 หัวข้อ) ระบบจึงไม่นำเข้า",
    };
  }
  return { ok: true, plan: parseImportedPlanText(rawText, input), recognizedSections };
}

export function buildImportedPlanRecord(
  id: string,
  input: LessonPlanInput,
  plan: LessonPlanContent,
  nowIso: string = new Date().toISOString()
): SavedLessonPlan {
  return {
    id,
    status: "done",
    input,
    plan,
    // ข้อความนำเข้าไม่มีใบงาน/ข้อสอบ — ไม่บันทึกเทมเพลตเสมือนเป็นเนื้อหาจริง
    activityWorksheet: undefined,
    exam: undefined,
    source: "imported",
    updatedAt: nowIso,
  };
}

// ─────────────────────────────────────────────────────────────
// DOC-6A: ที่มาของข้อสอบ — ระบุเฉพาะตอนรับผลจริง ไม่เดาที่มาของข้อมูลเก่า
// ─────────────────────────────────────────────────────────────
export type ExamOrigin = "ai" | "teacher";
export type ExamDisplayStatus = "ai" | "teacher" | "legacy" | "template";

export function tagExamOrigin(exam: ExamContent, origin: ExamOrigin): ExamContent {
  return { ...(exam as Record<string, unknown>), origin } as ExamContent;
}

export const EXAM_STATUS_LABEL: Record<ExamDisplayStatus, string> = {
  ai: "✨ ข้อสอบที่สร้างด้วย AI (ตรวจทานก่อนใช้)",
  teacher: "✏️ ข้อสอบที่ครูสร้าง/แก้ไข",
  legacy: "📄 ข้อสอบที่บันทึกไว้เดิม (ไม่ทราบที่มา — ตรวจทานก่อนใช้)",
  template: "📋 ตัวอย่างข้อสอบเทมเพลต (ยังไม่ได้สร้างด้วย AI)",
};

/**
 * เลือกข้อสอบที่จะแสดงจาก record.exam เท่านั้น (ห้ามใช้ plan.exam ที่ normalize เติม)
 * ไม่มีข้อสอบ → เทมเพลตตามหัวข้อ พร้อมสถานะ "template" เพื่อให้ UI ติดป้ายชัดเจน
 * ข้อมูลเก่าที่ไม่มี origin → "legacy" แสดงตามเดิมโดยไม่ลบและไม่อ้างว่าเป็น AI
 */
export function resolveExamForDisplay(
  exam: unknown,
  topic: string,
  subject: string,
  gradeLevel: string,
  customRequest = ""
): { exam: TypedExam; status: ExamDisplayStatus } {
  if (isPlainObject(exam) && Array.isArray(exam.questions) && exam.questions.length > 0) {
    const origin = exam.origin;
    const status: ExamDisplayStatus = origin === "ai" ? "ai" : origin === "teacher" ? "teacher" : "legacy";
    return { exam: exam as unknown as TypedExam, status };
  }
  return { exam: generateAuthenticExam(topic, subject, gradeLevel, customRequest), status: "template" };
}

/** ผลจาก action generate-exam — ต้องมีโจทย์/ตัวเลือก/เฉลยจริง มิฉะนั้นไม่บันทึก */
export function interpretExamResponse(
  httpOk: boolean,
  data: unknown
): { ok: true; exam: ExamContent } | { ok: false; message: string } {
  const d = isPlainObject(data) ? data : {};
  if (!httpOk || d.success === false || !isValidAiExamContent(d.exam) || d.provider === "authentic-curriculum") {
    const msg =
      (typeof d.message === "string" && d.message) ||
      "สร้างข้อสอบด้วย AI ไม่สำเร็จ: ผลลัพธ์ไม่มีโจทย์ ตัวเลือก หรือเฉลยที่ใช้ได้จริง";
    return { ok: false, message: msg };
  }
  return { ok: true, exam: tagExamOrigin(d.exam as ExamContent, "ai") };
}
