// 📌 หน้าที่: บันทึกล่วงหน้า (journal) ของการนำเข้าข้อมูลเก่า (SYSTEM-6A) — ข้อมูล ที่มา และสถานะนำเข้าต้องสอดคล้องกัน
// ลำดับ: เขียน journal (ค่าก่อนหน้า + hash ค่าที่จะเขียน) → เขียนข้อมูลทีละคีย์ → เขียน import log (= จุด commit) → ลบ journal
// - journal ค้าง + log ยังไม่มี fingerprint ครบ = นำเข้าไม่ครบ → ย้อนคีย์ที่ยังเป็นค่าที่นำเข้ากลับเป็นค่าก่อนหน้า
// - journal ค้าง + log มี fingerprint ครบ = commit แล้ว → ลบ journal อย่างเดียว
// - คีย์ที่ถูกแก้หลังนำเข้า (ไม่ตรง hash ที่นำเข้า) ไม่ถูกแตะ — ไม่ทับข้อมูลครู
// - ผู้อ่านข้อมูลบัญชีเรียก recoverLegacyImport ก่อนเสมอ: กู้ไม่ได้ = error (ไม่แสดงข้อมูลครึ่งทางเป็นข้อมูลปกติ)
// - ไม่แตะคีย์ legacy ต้นฉบับ
import { accountKey, storeError, writeAccountJson, type StorageLike, type StoreResult } from "./account-storage";

export const LEGACY_JOURNAL_NAME = "legacy.import.journal.v1";

export interface JournalKey {
  /** ชื่อ store ของบัญชี (ไม่รวม prefix บัญชี) */
  name: string;
  prior: string | null;
  wrote: string;
}

export interface LegacyImportJournal {
  v: 1;
  startedAt: string;
  logName: string;
  fingerprints: string[];
  keys: JournalKey[];
  /** งานที่เพิ่มเข้า list งานมอบหมาย: ย้อนด้วยการเอาออกเฉพาะรายการที่ยังตรง hash (ไม่ snapshot ทั้ง list) */
  assignmentList: { name: string; added: Array<{ id: string; hash: string }> } | null;
}

/** hash คงที่ของข้อความ (djb2 + ความยาว) — ใช้ตรวจว่าค่ายังเป็นค่าที่นำเข้า ไม่ใช่การเข้ารหัส */
export function textHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ":" + text.length.toString(36);
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function isJournal(v: unknown): v is LegacyImportJournal {
  if (!isObject(v) || v.v !== 1 || typeof v.logName !== "string" || !Array.isArray(v.fingerprints) || !Array.isArray(v.keys)) return false;
  const keysOk = v.keys.every(
    (k) => isObject(k) && typeof k.name === "string" && (k.prior === null || typeof k.prior === "string") && typeof k.wrote === "string"
  );
  const list = v.assignmentList;
  const listOk =
    list === null ||
    (isObject(list) &&
      typeof list.name === "string" &&
      Array.isArray(list.added) &&
      list.added.every((a) => isObject(a) && typeof a.id === "string" && typeof a.hash === "string"));
  return keysOk && listOk;
}

const failed = <T>(message: string) => storeError<T>("write-failed", message);
const RECOVERY_FAILED = "การนำเข้าข้อมูลเก่าครั้งก่อนยังไม่เสร็จและย้อนกลับไม่สำเร็จ — ข้อมูลส่วนนั้นยังไม่ถูกแสดง ลองใหม่เมื่อพื้นที่เก็บข้อมูลพร้อม";

/** เขียน journal ก่อนแตะข้อมูลใดๆ */
export function beginLegacyJournal(storage: StorageLike, userId: string | null | undefined, journal: LegacyImportJournal): StoreResult<void> {
  const key = accountKey(userId, LEGACY_JOURNAL_NAME);
  if (!key) return storeError("unauthenticated");
  const serialized = JSON.stringify(journal);
  try {
    storage.setItem(key, serialized);
    if (storage.getItem(key) !== serialized) return storeError("write-failed");
  } catch {
    return storeError("write-failed");
  }
  return { ok: true, value: undefined };
}

function logHasAll(storage: StorageLike, userId: string | null | undefined, journal: LegacyImportJournal): boolean {
  const key = accountKey(userId, journal.logName);
  if (!key) return false;
  try {
    const raw = storage.getItem(key);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { fingerprints?: unknown };
    const fps = new Set(Array.isArray(parsed?.fingerprints) ? parsed.fingerprints.map(String) : []);
    return journal.fingerprints.every((f) => fps.has(f)) && textHash(raw) === journal.keys.find((k) => k.name === journal.logName)?.wrote;
  } catch {
    return false;
  }
}

function restoreKey(storage: StorageLike, fullKey: string, k: JournalKey): "restored" | "untouched" | "changed" {
  const current = storage.getItem(fullKey);
  if (current === k.prior) return "untouched";
  // ค่าที่ไม่ใช่ค่าที่นำเข้า (เช่น เขียนไม่สำเร็จจนค่าเพี้ยน หรือครูแก้ภายหลัง) — ค่าที่นำเข้าเท่านั้นที่ย้อนได้
  if (current !== null && textHash(current) !== k.wrote) return "changed";
  if (k.prior === null) storage.removeItem(fullKey);
  else storage.setItem(fullKey, k.prior);
  return storage.getItem(fullKey) === k.prior ? "restored" : "changed";
}

export interface JournaledImport {
  stamp: string;
  fingerprints: string[];
  /** คีย์ที่เขียนทั้งค่า (เขียนตามลำดับที่ให้มา) */
  writes: Array<{ name: string; value: unknown }>;
  /** list ที่ต่อท้ายรายการใหม่ (ย้อนโดยเอาออกเฉพาะรายการที่ยังตรง hash) — ชื่อฟิลด์ใน journal คง `assignmentList` เพื่อเข้ากับ v1 */
  list: { name: string; value: unknown[]; added: Array<{ id: string; hash: string }> } | null;
  /** import log = จุด commit (เขียนสุดท้าย) */
  log: { name: string; value: unknown };
}

/**
 * เขียนชุดนำเข้าผ่าน journal: journal → writes → list → log (commit) → ลบ journal
 * ล้มขั้นใด → ย้อนทันที; ย้อนไม่ได้ → journal ค้างไว้ให้ผู้อ่านกู้และไม่แสดงข้อมูลครึ่งทาง
 */
export function commitJournaledImport(storage: StorageLike, userId: string | null | undefined, job: JournaledImport): StoreResult<void> {
  const all = [...job.writes, job.log];
  let keys: JournalKey[];
  try {
    keys = all.map((w) => {
      const key = accountKey(userId, w.name);
      return { name: w.name, prior: key ? storage.getItem(key) : null, wrote: textHash(JSON.stringify(w.value)) };
    });
  } catch {
    return storeError("unavailable");
  }
  const begun = beginLegacyJournal(storage, userId, {
    v: 1,
    startedAt: job.stamp,
    logName: job.log.name,
    fingerprints: job.fingerprints,
    keys,
    assignmentList: job.list ? { name: job.list.name, added: job.list.added } : null,
  });
  if (!begun.ok) return storeError("write-failed", "เริ่มนำเข้าไม่สำเร็จ (พื้นที่เก็บข้อมูลเต็มหรือถูกบล็อก) — ยังไม่มีข้อมูลใดถูกเขียน");

  for (const w of [...job.writes, ...(job.list ? [job.list] : []), job.log]) {
    if (writeAccountJson(storage, userId, w.name, w.value).ok) continue;
    const rollback = recoverLegacyImport(storage, userId);
    return storeError(
      "write-failed",
      rollback.ok
        ? "นำเข้าไม่สำเร็จ (พื้นที่เก็บข้อมูลเต็มหรือถูกบล็อก) — ย้อนกลับแล้ว ไม่มีข้อมูลครึ่งทาง ลองใหม่ได้"
        : `นำเข้าไม่สำเร็จ — ${rollback.message}`
    );
  }
  try {
    const key = accountKey(userId, LEGACY_JOURNAL_NAME);
    if (key) storage.removeItem(key);
  } catch {
    // commit แล้ว (log ครบ) — journal ที่ค้างจะถูกลบเมื่ออ่านข้อมูลบัญชีครั้งถัดไป
  }
  return { ok: true, value: undefined };
}

export type RecoveryOutcome = "none" | "committed" | "rolled-back";

/**
 * กู้สถานะจาก journal ที่ค้าง (เรียกซ้ำได้) — ok = ข้อมูลบัญชีสอดคล้องกันและอ่านได้
 * ล้มเหลว = ยังมีข้อมูลครึ่งทาง ผู้เรียกต้องไม่แสดงข้อมูลบัญชีเป็นปกติ
 */
export function recoverLegacyImport(storage: StorageLike | null, userId: string | null | undefined): StoreResult<RecoveryOutcome> {
  const journalKey = accountKey(userId, LEGACY_JOURNAL_NAME);
  if (!journalKey) return storeError("unauthenticated");
  if (!storage) return storeError("unavailable");
  let raw: string | null;
  try {
    raw = storage.getItem(journalKey);
  } catch {
    return storeError("unavailable");
  }
  if (raw === null) return { ok: true, value: "none" };
  let journal: LegacyImportJournal;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isJournal(parsed)) return storeError("corrupt", "บันทึกการนำเข้าข้อมูลเก่าที่ค้างอยู่เสียหาย จึงยังไม่แสดงข้อมูลบัญชี");
    journal = parsed;
  } catch {
    return storeError("corrupt", "บันทึกการนำเข้าข้อมูลเก่าที่ค้างอยู่เสียหาย จึงยังไม่แสดงข้อมูลบัญชี");
  }

  try {
    if (logHasAll(storage, userId, journal)) {
      storage.removeItem(journalKey);
      return { ok: true, value: "committed" };
    }
    // ยังไม่ commit: ย้อน log ก่อน (เพื่อไม่ให้รายการที่ย้อนแล้วถูกนับว่านำเข้าแล้ว) แล้วจึงข้อมูล
    const ordered = [...journal.keys].sort((a, b) => Number(b.name === journal.logName) - Number(a.name === journal.logName));
    for (const k of ordered) {
      const full = accountKey(userId, k.name);
      if (!full) return storeError("unauthenticated");
      if (restoreKey(storage, full, k) === "changed") return failed(RECOVERY_FAILED);
    }
    if (journal.assignmentList && journal.assignmentList.added.length) {
      const full = accountKey(userId, journal.assignmentList.name);
      if (!full) return storeError("unauthenticated");
      const listRaw = storage.getItem(full);
      if (listRaw !== null) {
        const list: unknown = JSON.parse(listRaw);
        if (!Array.isArray(list)) return failed(RECOVERY_FAILED);
        const added = new Map(journal.assignmentList.added.map((a) => [a.id, a.hash]));
        const kept = list.filter((item) => {
          const id = isObject(item) && typeof item.id === "string" ? item.id : null;
          return !(id && added.get(id) === textHash(JSON.stringify(item)));
        });
        if (kept.length !== list.length) {
          const serialized = JSON.stringify(kept);
          storage.setItem(full, serialized);
          if (storage.getItem(full) !== serialized) return failed(RECOVERY_FAILED);
        }
      }
    }
    storage.removeItem(journalKey);
    if (storage.getItem(journalKey) !== null) return failed(RECOVERY_FAILED);
    return { ok: true, value: "rolled-back" };
  } catch {
    return failed(RECOVERY_FAILED);
  }
}
