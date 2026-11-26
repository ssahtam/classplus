// 📌 หน้าที่: แผนการสอนเก่าในเครื่องที่ไม่ทราบเจ้าของ (`ai_lesson_plans_v1`) — legacy-unowned (SYSTEM-7 / B5B)
// - คีย์เดิมอ่านอย่างเดียว ไม่ลบ/ไม่เขียนทับ · ไม่ย้ายให้บัญชีแรกที่เปิด · ไม่แสดงเป็นแผนของบัญชีใดก่อนยืนยัน
// - ดูตัวอย่าง → เลือก → ยืนยัน → คัดลอก (ผ่าน journal: ล้มกลางทาง = ย้อนทั้งหมด, ลองใหม่ได้)
// - รหัสชนกับแผนปัจจุบัน = ข้าม เว้นแต่ครูเลือก "ทำสำเนา" (รหัสใหม่คงที่ต่อ fingerprint) — ไม่ทับเงียบ
// - เนื้อหา ข้อสอบ ใบงาน source/generatedBy/updatedAt เดิมคงไว้ + ป้าย legacyImport (ไม่ทำให้ดูเหมือน AI สร้างใหม่)
// - แผนตัวอย่างที่ระบบเคย seed ลงคีย์เดิม (เนื้อหาตรงกับตัวอย่าง ไม่นับ updatedAt) ไม่ใช่งานของครู → ไม่เสนอให้นำเข้า
// - ไม่คัดลอก dossier draft ใดๆ (ร่างแยกคีย์ตามบัญชี+ห้อง+แผนอยู่แล้ว) และไม่รับแสตมป์เก่า (SYSTEM-7A: ระบบแสตมป์ถูกถอดแล้ว คีย์เก่าไม่ถูกอ่าน)
import type { SavedLessonPlan } from "@/lib/lesson-plan";
import { readAccountJson, storeError, type StorageLike, type StoreResult } from "./account-storage";
import { commitJournaledImport, recoverLegacyImport, textHash } from "./legacy-import-journal";
import { LESSON_STORE_NAMES, isSavedPlanList, loadAccountLessonPlans } from "./lesson-plan-store";

export const LEGACY_LESSON_PLANS_KEY = "ai_lesson_plans_v1";
/** คีย์แสตมป์เก่า (เลิกใช้) — อ้างในเทสต์ว่าไม่ถูกอ่าน/เขียน/ลบเท่านั้น */
export const LEGACY_LESSON_STAMPS_KEY = "ai_lesson_stamps_v1";

export const LEGACY_PLAN_NOTE =
  "แผนนี้คัดลอกจากข้อมูลเก่าในเครื่องที่ไม่ทราบเจ้าของ — เนื้อหาและที่มาเดิมคงไว้ การนำเข้าไม่ใช่หลักฐานว่าบัญชีนี้เป็นผู้จัดทำ";

export type LegacyPlanStatus = "importable" | "conflict" | "already-imported" | "sample";

export interface LegacyPlanEntry {
  key: string;
  fingerprint: string;
  record: SavedLessonPlan;
  title: string;
  hasExam: boolean;
  hasWorksheet: boolean;
  /** รหัสตรงกับแผนตัวอย่างแต่เนื้อหาต่าง (อาจเป็นตัวอย่างที่ครูแก้ไข) */
  looksLikeSample: boolean;
  status: LegacyPlanStatus;
  /** รหัสที่จะใช้เมื่อเลือกทำสำเนา (กรณีชน) */
  copyId: string;
}

export interface LegacyPlanScan {
  entries: LegacyPlanEntry[];
  unreadable: boolean;
}

interface PlanImportLog {
  fingerprints: string[];
  log: Array<{ fingerprint: string; originalId: string; importedId: string; importedAt: string }>;
}

const isPlanImportLog = (v: unknown): v is PlanImportLog =>
  !!v && typeof v === "object" && Array.isArray((v as PlanImportLog).fingerprints) && Array.isArray((v as PlanImportLog).log);

const titleOf = (r: SavedLessonPlan) => String(r.input?.title || r.input?.topic || r.id);

/** ดูตัวอย่าง (ไม่เขียนอะไร) — samples = แผนตัวอย่างที่ระบบเคย seed */
export function planLegacyLessonImport(
  storage: StorageLike | null,
  userId: string | null | undefined,
  samples: SavedLessonPlan[]
): StoreResult<LegacyPlanScan> {
  if (!storage) return storeError("unavailable");
  const logRes = readAccountJson(storage, userId, LESSON_STORE_NAMES.legacyImports, isPlanImportLog);
  if (!logRes.ok) return logRes;
  const current = loadAccountLessonPlans(userId, storage);
  if (!current.ok) return current;

  let raw: string | null;
  try {
    raw = storage.getItem(LEGACY_LESSON_PLANS_KEY);
  } catch {
    return storeError("unavailable");
  }
  if (!raw) return { ok: true, value: { entries: [], unreadable: false } };
  let list: SavedLessonPlan[];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isSavedPlanList(parsed)) return { ok: true, value: { entries: [], unreadable: true } };
    list = parsed;
  } catch {
    return { ok: true, value: { entries: [], unreadable: true } };
  }

  const imported = new Set(logRes.value?.fingerprints ?? []);
  const currentIds = new Set(current.value.map((p) => p.id));
  // ตัวอย่างที่ระบบเคย seed มี updatedAt เป็นเวลาที่โหลดโมดูล → เทียบเนื้อหาโดยไม่นับ updatedAt
  const withoutTime = (r: SavedLessonPlan) => JSON.stringify({ ...r, updatedAt: undefined });
  const sampleText = new Map(samples.map((s) => [s.id, withoutTime(s)]));
  const entries = list.map((record): LegacyPlanEntry => {
    const text = JSON.stringify(record);
    const fingerprint = textHash(`plan|${text}`);
    const sameAsSample = sampleText.get(record.id) === withoutTime(record);
    const status: LegacyPlanStatus = sameAsSample
      ? "sample"
      : imported.has(fingerprint)
        ? "already-imported"
        : currentIds.has(record.id)
          ? "conflict"
          : "importable";
    return {
      key: `plan:${fingerprint}`,
      fingerprint,
      record,
      title: titleOf(record),
      hasExam: !!record.exam,
      hasWorksheet: !!record.activityWorksheet,
      looksLikeSample: sampleText.has(record.id) && !sameAsSample,
      status,
      copyId: `${record.id}-legacy-${fingerprint.replace(/[^a-z0-9]/gi, "")}`,
    };
  });
  return { ok: true, value: { entries, unreadable: false } };
}

export interface LegacyPlanSelection {
  key: string;
  /** แผนที่รหัสชน: ต้องเลือกทำสำเนาเท่านั้นจึงนำเข้า */
  asCopy?: boolean;
}

export interface LegacyPlanImportOutcome {
  imported: Array<{ originalId: string; importedId: string }>;
  skipped: Array<{ key: string; status: LegacyPlanStatus | "conflict-not-copied" }>;
}

/** ยืนยันนำเข้า: ตรวจสถานะซ้ำตอนยืนยัน แล้วคัดลอกผ่าน journal (list แผน → log = commit) */
export function applyLegacyLessonImport(
  storage: StorageLike | null,
  userId: string | null | undefined,
  samples: SavedLessonPlan[],
  selections: LegacyPlanSelection[],
  now: Date = new Date()
): StoreResult<LegacyPlanImportOutcome> {
  if (!storage) return storeError("unavailable");
  const recovered = recoverLegacyImport(storage, userId);
  if (!recovered.ok) return recovered;
  const scan = planLegacyLessonImport(storage, userId, samples);
  if (!scan.ok) return scan;
  const outcome: LegacyPlanImportOutcome = { imported: [], skipped: [] };
  const byKey = new Map(scan.value.entries.map((e) => [e.key, e]));
  const stamp = now.toISOString();
  const additions: SavedLessonPlan[] = [];
  const fingerprints: string[] = [];
  const fingerprintOfId = new Map<string, string>();

  for (const sel of selections) {
    const e = byKey.get(sel.key);
    if (!e) continue;
    if (e.status === "conflict" && !sel.asCopy) {
      outcome.skipped.push({ key: e.key, status: "conflict-not-copied" });
      continue;
    }
    if (e.status !== "importable" && e.status !== "conflict") {
      outcome.skipped.push({ key: e.key, status: e.status });
      continue;
    }
    if (fingerprints.includes(e.fingerprint)) continue;
    const importedId = e.status === "conflict" ? e.copyId : e.record.id;
    additions.push({
      ...e.record,
      id: importedId,
      legacyImport: { source: "legacy-unowned-import", importedAt: stamp, originalId: e.record.id, note: LEGACY_PLAN_NOTE },
    });
    fingerprints.push(e.fingerprint);
    fingerprintOfId.set(importedId, e.fingerprint);
    outcome.imported.push({ originalId: e.record.id, importedId });
  }
  if (additions.length === 0) return { ok: true, value: outcome };

  const current = loadAccountLessonPlans(userId, storage);
  if (!current.ok) return current;
  // รหัสสำเนาชนกับแผนที่มีอยู่แล้ว (เช่น ทำสำเนาเดิมไว้ก่อน) → ข้าม ไม่ทับ
  const taken = new Set(current.value.map((p) => p.id));
  const fresh = additions.filter((p) => !taken.has(p.id));
  if (fresh.length !== additions.length) {
    outcome.imported = outcome.imported.filter((i) => !taken.has(i.importedId));
  }
  const logRes = readAccountJson(storage, userId, LESSON_STORE_NAMES.legacyImports, isPlanImportLog);
  if (!logRes.ok) return logRes;
  const log: PlanImportLog = logRes.value ?? { fingerprints: [], log: [] };
  for (const f of fingerprints) log.fingerprints.push(f);
  for (const i of outcome.imported) {
    log.log.push({ fingerprint: fingerprintOfId.get(i.importedId) ?? "", originalId: i.originalId, importedId: i.importedId, importedAt: stamp });
  }

  const committed = commitJournaledImport(storage, userId, {
    stamp,
    fingerprints,
    writes: [],
    list: {
      name: LESSON_STORE_NAMES.plans,
      value: [...fresh, ...current.value],
      added: fresh.map((p) => ({ id: p.id, hash: textHash(JSON.stringify(p)) })),
    },
    log: { name: LESSON_STORE_NAMES.legacyImports, value: log },
  });
  return committed.ok ? { ok: true, value: outcome } : committed;
}
