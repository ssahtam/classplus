// 📌 หน้าที่: เส้นทางเรียก AI สำหรับสร้างแผนการสอน (action: generate) พร้อมรายงาน provider/model ที่ตอบกลับจริง
// DOC-6: ป้ายชื่อที่ส่งกลับต้องตรงกับบริการที่ตอบจริง รวมกรณีสลับ (fallback) — ห้ามอ้างชื่อโมเดลที่ไม่ได้เรียก

import { queryGeminiBrainDetailed, type GeminiBrainResult } from "./gemini-brain";
import { isValidAiExamContent, isValidAiWorksheetContent, queryPollinationsBrain } from "./thai-curriculum-brain";
import {
  GEMINI_PRIMARY_MODEL,
  POLLINATIONS_MODEL_FOR,
  normalizeAiProvider,
  type AiModelProvider,
} from "./ai-provider-info";
import { stripProviderAuthorFields } from "./lesson-plan-authorship";

export interface ProviderAttempt {
  provider: "gemini" | "pollinations";
  model: string;
  ok: boolean;
}

export interface ProviderChainOutcome {
  raw: unknown | null;
  /** บริการที่ตอบกลับจริง (หรือบริการสุดท้ายที่ลองเมื่อล้มเหลว) */
  provider: "gemini" | "pollinations";
  model: string;
  requestedProvider: AiModelProvider;
  /** true เมื่อบริการที่ตอบไม่ใช่เส้นทางหลักของโหมดที่ครูเลือก */
  providerFallback: boolean;
  attempted: ProviderAttempt[];
}

export interface ProviderChainDeps {
  queryGemini: (
    systemPrompt: string,
    userPrompt: string,
    model: string,
    apiKey?: string
  ) => Promise<GeminiBrainResult | null>;
  queryPollinations: (
    systemPrompt: string,
    userPrompt: string,
    timeoutMs: number,
    retries: number,
    model: string
  ) => Promise<unknown>;
}

const defaultDeps: ProviderChainDeps = {
  queryGemini: (s, u, m, k) => queryGeminiBrainDetailed(s, u, m, k),
  queryPollinations: (s, u, t, r, m) => queryPollinationsBrain(s, u, t, r, m),
};

const TYPHOON_STYLE_NOTE =
  "ข้อเน้นย้ำพิเศษ: ใช้สำนวนภาษาไทยทางการระดับมาตรฐาน 100% ตามมาตรฐานหลักสูตรแกนกลางฯ หลีกเลี่ยงคำทับศัพท์ที่ไม่จำเป็น และเรียบเรียงคำอธิบายให้สละสลวยถูกต้องตามหลักภาษาศาสตร์ภาษาไทย";

export async function runLessonPlanProviders(
  requested: unknown,
  systemPrompt: string,
  userPrompt: string,
  apiKey?: string,
  deps: ProviderChainDeps = defaultDeps
): Promise<ProviderChainOutcome> {
  const requestedProvider = normalizeAiProvider(requested);
  const attempted: ProviderAttempt[] = [];
  let sys = systemPrompt;
  let usr = userPrompt;

  const tryGemini = async (): Promise<ProviderChainOutcome | null> => {
    const res = await deps.queryGemini(sys, usr, GEMINI_PRIMARY_MODEL, apiKey);
    const model = res?.model || GEMINI_PRIMARY_MODEL;
    attempted.push({ provider: "gemini", model, ok: Boolean(res?.data) });
    if (!res || !res.data) return null;
    return { raw: res.data, provider: "gemini", model, requestedProvider, providerFallback: false, attempted };
  };

  const tryPollinations = async (model: string, timeoutMs: number, isFallback: boolean) => {
    const raw = await deps.queryPollinations(sys, usr, timeoutMs, 1, model);
    attempted.push({ provider: "pollinations", model, ok: Boolean(raw) });
    if (!raw) return null;
    return {
      raw,
      provider: "pollinations" as const,
      model,
      requestedProvider,
      providerFallback: isFallback,
      attempted,
    };
  };

  let primary: ProviderChainOutcome | null = null;
  if (requestedProvider === "gemini") {
    primary = await tryGemini();
  } else if (requestedProvider === "typhoon") {
    sys = `${systemPrompt}\n\n${TYPHOON_STYLE_NOTE}`;
    primary = await tryGemini();
  } else if (requestedProvider === "deepseek") {
    usr = `${userPrompt}\n\n[ข้อคิดวิเคราะห์เพิ่มเติม: กรุณาใช้การคิดเชิงเหตุผล (Chain of Thought Reasoning) ออกแบบกิจกรรม Active Learning ที่ท้าทายความคิด และเกณฑ์รูบริกส์วัดผลที่สะท้อนทักษะจริง]`;
    primary = await tryPollinations(POLLINATIONS_MODEL_FOR.deepseek, 45000, false);
  } else if (requestedProvider === "qwen") {
    usr = `${userPrompt}\n\n[ข้อกำหนดพิเศษ: เสริมตรรกะคณิตศาสตร์ วิทยาศาสตร์ และกระบวนการคิดเชิงคำนวณ (Computational Thinking) ลงในขั้นตอนกิจกรรมการเรียนรู้อย่างชัดเจน]`;
    primary = await tryPollinations(POLLINATIONS_MODEL_FOR.qwen, 45000, false);
  } else {
    primary = await tryPollinations(POLLINATIONS_MODEL_FOR.pollinations, 38000, false);
  }
  if (primary) return primary;

  // สำรองสุดท้าย: Pollinations (openai) — ไม่ลองซ้ำหากเพิ่งล้มเหลวด้วยโมเดลเดียวกัน
  if (requestedProvider !== "pollinations") {
    const fallback = await tryPollinations("openai", 38000, true);
    if (fallback) return fallback;
  }

  const last = attempted[attempted.length - 1];
  return {
    raw: null,
    provider: last?.provider || "pollinations",
    model: last?.model || "openai",
    requestedProvider,
    providerFallback: attempted.length > 1,
    attempted,
  };
}

/**
 * AI ยังไม่ได้สอนจริง จึงห้ามเขียนบันทึกหลังสอน/ความเห็นพี่เลี้ยง/ชื่อ-รหัสครูแทนผู้กรอก (DOC-5A, DOC-6B)
 * ใช้กับผลสร้างแผนใหม่เท่านั้น ไม่แตะข้อมูลที่ครูบันทึกไว้แล้ว
 */
export function stripAiPostLessonClaims(raw: unknown): unknown {
  return stripProviderAuthorFields(raw);
}

/**
 * ตรวจว่า AI สร้างข้อสอบ/ใบงานมาจริงหรือไม่ (ไม่นับเทมเพลตที่ normalize เติมให้)
 * DOC-6A: ใช้ validator เนื้อหาเดียวกับเส้นทางใบงาน/ข้อสอบเฉพาะ — title + conceptCheck:{} หรือ [{},{},{}] ไม่นับ
 */
export function detectAiSupplementaryParts(raw: unknown): { hasExam: boolean; hasWorksheet: boolean } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { hasExam: false, hasWorksheet: false };
  const rawObj = raw as Record<string, unknown>;
  const candidate = ((rawObj.lessonPlan || rawObj.plan || rawObj) ?? {}) as Record<string, unknown>;
  const exam = candidate.exam;
  const ws = candidate.activityWorksheet;
  return {
    hasExam: Boolean(exam && typeof exam === "object" && !Array.isArray(exam) && isValidAiExamContent(exam)),
    hasWorksheet: Boolean(ws && typeof ws === "object" && !Array.isArray(ws) && isValidAiWorksheetContent(ws)),
  };
}
