// 📌 หน้าที่: ขอบเขตข้อมูลร่างบันทึกสะท้อนผลหลังสอน (Dossier) แยกตาม บัญชี + ห้อง + แผน
// DOC-6: บัญชีต้องมาจากรหัสที่ยืนยันแล้วจาก authentication เท่านั้น (ห้ามใช้ชื่อแสดงผล/อีเมลใน local profile)
// หากไม่มีตัวตนที่ยืนยันได้ หรือไม่มีห้อง/แผนที่ระบุได้ จะไม่อ่านและไม่เขียน storage เลย

export interface DossierReflectionDraft {
  observations: string;
  solutions: string;
  outcomes: string;
}

export const EMPTY_DOSSIER_DRAFT: DossierReflectionDraft = Object.freeze({
  observations: "",
  solutions: "",
  outcomes: "",
}) as DossierReflectionDraft;

export const DOSSIER_DRAFT_STORAGE_PREFIX = "dossier_draft_v2::";
/** ร่างรุ่นเก่า (DOC-5B2) ผูกกับอีเมล/ชื่อใน local profile จึงไม่ทราบเจ้าของจริง — ห้ามอ่าน ย้าย หรือลบอัตโนมัติ */
export const LEGACY_DOSSIER_DRAFT_PREFIX = "dossier_draft_v1_";

const UNVERIFIED_SCOPE = "__unverified__";
const UNSAVED_PLAN_SCOPE = "__unsaved_plan__";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "key" | "length">;

const clean = (v: string | null | undefined): string => (typeof v === "string" ? v.trim() : "");

/**
 * key สำหรับ draft ในหน่วยความจำของ modal — รวมบัญชีเสมอ เพื่อไม่ให้ draft ค้างข้ามบัญชี
 * กรณีไม่ยืนยันตัวตน/ไม่มีแผน จะได้ scope เฉพาะที่ไม่ชนกับบัญชีจริงและไม่ถูกบันทึกลง storage
 */
export function buildDossierDraftKey(
  userId: string | null | undefined,
  classId: string | null | undefined,
  planId?: string | null
): string {
  const u = clean(userId) || UNVERIFIED_SCOPE;
  const c = clean(classId) || "__no_class__";
  const p = clean(planId) || UNSAVED_PLAN_SCOPE;
  return [u, c, p].map(encodeURIComponent).join("::");
}

/** key ของ storage — คืน null เมื่อขาดบัญชี ห้อง หรือแผน (ห้ามใช้ fallback ร่วมกัน) */
export function getDossierStorageKey(
  userId: string | null | undefined,
  classId: string | null | undefined,
  planId?: string | null
): string | null {
  const u = clean(userId);
  const c = clean(classId);
  const p = clean(planId);
  if (!u || !c || !p) return null;
  return DOSSIER_DRAFT_STORAGE_PREFIX + [u, c, p].map(encodeURIComponent).join("::");
}

export function parseDossierDraft(raw: string | null): DossierReflectionDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.observations === "string" &&
      typeof parsed.solutions === "string" &&
      typeof parsed.outcomes === "string"
    ) {
      return {
        observations: parsed.observations,
        solutions: parsed.solutions,
        outcomes: parsed.outcomes,
      };
    }
  } catch {
    /* ignore malformed */
  }
  return null;
}

export function loadDossierDraft(storage: StorageLike | null, storageKey: string | null): DossierReflectionDraft | null {
  if (!storage || !storageKey) return null;
  try {
    return parseDossierDraft(storage.getItem(storageKey));
  } catch {
    return null;
  }
}

export function saveDossierDraft(
  storage: StorageLike | null,
  storageKey: string | null,
  draft: DossierReflectionDraft
): boolean {
  if (!storage || !storageKey) return false;
  try {
    storage.setItem(storageKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** นับร่างรุ่นเก่าที่ไม่ทราบเจ้าของ (อ่านเฉพาะชื่อ key ไม่อ่านเนื้อหา ไม่ย้าย ไม่ลบ) */
export function countLegacyUnownedDossierDrafts(storage: StorageLike | null): number {
  if (!storage) return 0;
  let count = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(LEGACY_DOSSIER_DRAFT_PREFIX)) count++;
    }
  } catch {
    return 0;
  }
  return count;
}

export function isDossierDraftEmpty(draft: DossierReflectionDraft): boolean {
  return !draft.observations.trim() && !draft.solutions.trim() && !draft.outcomes.trim();
}
