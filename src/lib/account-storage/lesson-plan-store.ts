// 📌 หน้าที่: ที่เก็บแผนการสอน (รวมข้อสอบ/ใบงานที่แนบกับแผน) แยกตาม userId (SYSTEM-7 / B5B)
// - คีย์ `classplus:acct:<userId>:lessonPlans.v1` ผ่าน account-storage contract
// - ไม่มีตัวตน → ไม่อ่าน/เขียน · storage เสีย/เต็ม → StoreResult error (ผู้เรียกต้องแจ้ง ไม่แสดงสำเร็จ)
// - บัญชีใหม่เริ่มว่าง (ไม่ seed แผนตัวอย่าง)
// - ก่อนอ่านแผน กู้ journal การนำเข้าที่ค้างก่อน — กู้ไม่ได้ = error ไม่แสดงข้อมูลครึ่งทาง
// - SYSTEM-7A: ถอดระบบแสตมป์ AI แล้ว — คีย์ `lessonStamps.v1` (ของบัญชี) และ `ai_lesson_stamps_v1` (เก่า)
//   ไม่ถูกอ่าน/เขียน/ลบอีก ข้อมูลเดิมคงอยู่ตามเดิม · ไม่มีโควตาอื่นมาแทน
import type { SavedLessonPlan } from "@/lib/lesson-plan";
import { browserStorage, readAccountJson, storeError, writeAccountJson, type StorageLike, type StoreResult } from "./account-storage";
import { recoverLegacyImport } from "./legacy-import-journal";

export const LESSON_STORE_NAMES = {
  plans: "lessonPlans.v1",
  legacyImports: "legacy.lessonPlanImports.v1",
} as const;

/** ชื่อคีย์แสตมป์ที่เลิกใช้ (SYSTEM-7A) — ใช้อ้างในเทสต์ว่าไม่ถูกแตะเท่านั้น ห้ามอ่าน/เขียน */
export const RETIRED_LESSON_STAMPS_NAME = "lessonStamps.v1";

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function isSavedPlanList(v: unknown): v is SavedLessonPlan[] {
  return Array.isArray(v) && v.every((p) => isObject(p) && typeof p.id === "string" && !!p.id && isObject(p.input));
}

type UserId = string | null | undefined;

export function loadAccountLessonPlans(userId: UserId, storage: StorageLike | null = browserStorage()): StoreResult<SavedLessonPlan[]> {
  const recovered = recoverLegacyImport(storage, userId);
  if (!recovered.ok) return recovered;
  const res = readAccountJson(storage, userId, LESSON_STORE_NAMES.plans, isSavedPlanList);
  return res.ok ? { ok: true, value: res.value ?? [] } : res;
}

export function saveAccountLessonPlans(userId: UserId, plans: SavedLessonPlan[], storage: StorageLike | null = browserStorage()): StoreResult<void> {
  return writeAccountJson(storage, userId, LESSON_STORE_NAMES.plans, plans);
}

/**
 * อ่าน → แก้ → เขียนรายการแผนล่าสุดของบัญชีนั้นใน storage (ไม่ใช้ snapshot ของ state ที่อาจเก่า)
 * ผู้เรียกระบุเจ้าของตอนส่งคำขอ — ผลที่กลับมาช้าจึงเขียนได้เฉพาะบัญชีเดิม
 */
export function updateAccountLessonPlans(
  userId: UserId,
  mutate: (plans: SavedLessonPlan[]) => SavedLessonPlan[],
  storage: StorageLike | null = browserStorage()
): StoreResult<SavedLessonPlan[]> {
  const current = loadAccountLessonPlans(userId, storage);
  if (!current.ok) return current;
  const next = mutate(current.value);
  const saved = saveAccountLessonPlans(userId, next, storage);
  return saved.ok ? { ok: true, value: next } : saved;
}

export const PLAN_NOT_FOUND_MESSAGE = "ไม่พบแผนนี้ในบัญชีแล้ว (อาจถูกลบ) จึงยังไม่ได้บันทึก";

/**
 * SYSTEM-7A: แก้เฉพาะแผนเดียวของบัญชี (เช่น ข้อสอบ/ใบงานที่แนบ) — ไม่พบแผน = error ไม่เขียน ไม่ถือว่าบันทึกสำเร็จ
 */
export function patchAccountLessonPlan(
  userId: UserId,
  planId: string,
  patch: (plan: SavedLessonPlan) => SavedLessonPlan,
  storage: StorageLike | null = browserStorage()
): StoreResult<SavedLessonPlan[]> {
  const current = loadAccountLessonPlans(userId, storage);
  if (!current.ok) return current;
  if (!current.value.some((p) => p.id === planId)) return storeError("write-failed", PLAN_NOT_FOUND_MESSAGE);
  const next = current.value.map((p) => (p.id === planId ? patch(p) : p));
  const saved = saveAccountLessonPlans(userId, next, storage);
  return saved.ok ? { ok: true, value: next } : saved;
}
