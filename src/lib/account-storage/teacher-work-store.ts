// 📌 หน้าที่: ที่เก็บงานมอบหมาย สมุดคะแนน และค่าจำห้อง แยกตาม userId + classId (SYSTEM-6 / B5A)
// - คะแนน 0 คงเป็น 0, ยังไม่กรอก = null/ไม่มี key — ไม่เติมคะแนนใดๆ
// - provenance: บันทึกว่าคะแนนห้องนี้มีส่วนที่นำเข้าจากข้อมูลเก่า (ที่มายังไม่ยืนยัน)
import type { PP5Assignment } from "@/lib/export-pp5";
import type { AssignmentItem } from "@/lib/assignments-data";
import {
  browserStorage,
  readAccountJson,
  removeAccountItem,
  storeError,
  writeAccountJson,
  type StorageLike,
  type StoreResult,
} from "./account-storage";
import { recoverLegacyImport } from "./legacy-import-journal";

export type GradebookScores = Record<string, Record<string, number | null>>;

export interface GradebookProvenance {
  /** คะแนน/ชิ้นงานบางส่วนมาจากข้อมูลเก่าที่ไม่ทราบเจ้าของ ซึ่งครูยืนยันนำเข้าเอง */
  source: "legacy-unowned-import";
  importedAt: string;
  /** การยืนยันนำเข้าไม่ใช่หลักฐานว่าเจ้าของบัญชีเคยกรอกคะแนนเดิม */
  note: string;
}

export interface GradebookRecord {
  assignments: PP5Assignment[] | null;
  scores: GradebookScores | null;
  provenance: GradebookProvenance | null;
}

export const STORE_NAMES = {
  assignments: "assignments.v1",
  gradebookAssignments: (classId: string) => `gradebook.assignments.v1:${classId}`,
  gradebookScores: (classId: string) => `gradebook.scores.v1:${classId}`,
  gradebookProvenance: (classId: string) => `gradebook.provenance.v1:${classId}`,
  activeRoom: "room.active.v1",
  legacyImports: "legacy.imports.v1",
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function isAssignmentList(v: unknown): v is AssignmentItem[] {
  return (
    Array.isArray(v) &&
    v.every((a) => isObject(a) && typeof a.id === "string" && !!a.id && typeof a.classroomId === "string")
  );
}

export function isPP5AssignmentList(v: unknown): v is PP5Assignment[] {
  return (
    Array.isArray(v) &&
    v.every((a) => isObject(a) && typeof a.id === "string" && !!a.id && typeof a.title === "string" && Number.isFinite(Number(a.maxScore)))
  );
}

export function isGradebookScores(v: unknown): v is GradebookScores {
  if (!isObject(v)) return false;
  return Object.values(v).every(
    (row) => isObject(row) && Object.values(row).every((s) => s === null || (typeof s === "number" && Number.isFinite(s)))
  );
}

function isProvenance(v: unknown): v is GradebookProvenance {
  return isObject(v) && v.source === "legacy-unowned-import" && typeof v.importedAt === "string";
}

const isRoomId = (v: unknown): v is { id: string; name?: string } => isObject(v) && typeof v.id === "string" && !!v.id;

// ─── งานมอบหมาย ───

export function loadAccountAssignments(
  userId: string | null | undefined,
  storage: StorageLike | null = browserStorage()
): StoreResult<AssignmentItem[]> {
  // SYSTEM-6A: กู้ journal การนำเข้าที่ค้างก่อน — กู้ไม่ได้ = error ไม่แสดงข้อมูลครึ่งทางเป็นข้อมูลปกติ
  const recovered = recoverLegacyImport(storage, userId);
  if (!recovered.ok) return recovered;
  const res = readAccountJson(storage, userId, STORE_NAMES.assignments, isAssignmentList);
  return res.ok ? { ok: true, value: res.value ?? [] } : res;
}

/** บันทึกงานทั้งหมดของบัญชี; ภาพแนบใหญ่ถูกตัดเมื่อพื้นที่ไม่พอ (แจ้งผ่าน droppedImages) */
export function saveAccountAssignments(
  userId: string | null | undefined,
  assignments: AssignmentItem[],
  storage: StorageLike | null = browserStorage()
): StoreResult<{ droppedImages: boolean }> {
  const first = writeAccountJson(storage, userId, STORE_NAMES.assignments, assignments);
  if (first.ok) return { ok: true, value: { droppedImages: false } };
  if (first.code !== "write-failed") return first;
  const compact = assignments.map((a) => ({
    ...a,
    submissions: Object.fromEntries(
      Object.entries(a.submissions || {}).map(([k, v]) => [k, v?.image && v.image.length > 100000 ? { ...v, image: undefined } : v])
    ),
  }));
  const second = writeAccountJson(storage, userId, STORE_NAMES.assignments, compact);
  return second.ok ? { ok: true, value: { droppedImages: true } } : second;
}

// ─── สมุดคะแนน ───

export function loadAccountGradebook(
  userId: string | null | undefined,
  classId: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<GradebookRecord> {
  if (!classId) return storeError("corrupt", "ไม่ได้ระบุห้องเรียน");
  const recovered = recoverLegacyImport(storage, userId);
  if (!recovered.ok) return recovered;
  const assignments = readAccountJson(storage, userId, STORE_NAMES.gradebookAssignments(classId), isPP5AssignmentList);
  if (!assignments.ok) return assignments;
  const scores = readAccountJson(storage, userId, STORE_NAMES.gradebookScores(classId), isGradebookScores);
  if (!scores.ok) return scores;
  const provenance = readAccountJson(storage, userId, STORE_NAMES.gradebookProvenance(classId), isProvenance);
  if (!provenance.ok) return provenance;
  return { ok: true, value: { assignments: assignments.value, scores: scores.value, provenance: provenance.value } };
}

export function saveAccountGradebookAssignments(
  userId: string | null | undefined,
  classId: string,
  assignments: PP5Assignment[],
  storage: StorageLike | null = browserStorage()
): StoreResult<void> {
  if (!classId) return storeError("corrupt", "ไม่ได้ระบุห้องเรียน");
  return writeAccountJson(storage, userId, STORE_NAMES.gradebookAssignments(classId), assignments);
}

export function saveAccountGradebookScores(
  userId: string | null | undefined,
  classId: string,
  scores: GradebookScores,
  storage: StorageLike | null = browserStorage()
): StoreResult<void> {
  if (!classId) return storeError("corrupt", "ไม่ได้ระบุห้องเรียน");
  if (!isGradebookScores(scores)) return storeError("corrupt", "รูปแบบคะแนนไม่ถูกต้อง");
  return writeAccountJson(storage, userId, STORE_NAMES.gradebookScores(classId), scores);
}

export function saveAccountGradebookProvenance(
  userId: string | null | undefined,
  classId: string,
  provenance: GradebookProvenance,
  storage: StorageLike | null = browserStorage()
): StoreResult<void> {
  return writeAccountJson(storage, userId, STORE_NAMES.gradebookProvenance(classId), provenance);
}

// ─── ค่าจำห้อง (ตัวเลือกเท่านั้น ไม่ใช่หลักฐานสิทธิ์) ───

export function readAccountActiveRoom(
  userId: string | null | undefined,
  storage: StorageLike | null = browserStorage()
): string | null {
  const res = readAccountJson(storage, userId, STORE_NAMES.activeRoom, isRoomId);
  return res.ok && res.value ? res.value.id : null;
}

export function writeAccountActiveRoom(
  userId: string | null | undefined,
  roomId: string | null,
  roomName?: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<void> {
  if (!roomId) return removeAccountItem(storage, userId, STORE_NAMES.activeRoom);
  return writeAccountJson(storage, userId, STORE_NAMES.activeRoom, { id: roomId, name: roomName });
}
