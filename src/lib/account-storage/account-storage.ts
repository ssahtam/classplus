// 📌 หน้าที่: storage contract กลางแยกบัญชี (SYSTEM-6 / B5A)
// - คีย์ทุกตัวผูกกับ userId ที่ยืนยันแล้วจาก AuthIdentityProvider (ไม่ใช้ชื่อ อีเมล หรือ local profile)
// - ไม่มีตัวตน → ไม่อ่าน/เขียน (unauthenticated) · storage ถูกบล็อก/เต็ม/ข้อมูลเสีย → ผลลัพธ์ error ชัดเจน ไม่แสดงว่าสำเร็จ
// - คีย์เดิมที่ไม่มีบัญชี (legacy-unowned) ไม่ถูกอ่านเป็นข้อมูลบัญชีที่นี่ — ดู legacy-teacher-work.ts
import { normalizeAuthUserId } from "@/lib/auth-identity";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export const ACCOUNT_KEY_PREFIX = "classplus:acct:";

export type StoreErrorCode = "unauthenticated" | "unavailable" | "corrupt" | "write-failed";

export type StoreResult<T> = { ok: true; value: T } | { ok: false; code: StoreErrorCode; message: string };

const MESSAGES: Record<StoreErrorCode, string> = {
  unauthenticated: "ยังยืนยันบัญชีไม่ได้ จึงไม่อ่านหรือบันทึกข้อมูลของบัญชี",
  unavailable: "เบราว์เซอร์นี้ไม่อนุญาตให้ใช้พื้นที่เก็บข้อมูลในเครื่อง",
  corrupt: "ข้อมูลที่บันทึกในเครื่องเสียหายหรือรูปแบบไม่ถูกต้อง",
  "write-failed": "บันทึกข้อมูลลงเครื่องไม่สำเร็จ (พื้นที่เต็มหรือถูกบล็อก)",
};

export function storeError<T>(code: StoreErrorCode, message = MESSAGES[code]): StoreResult<T> {
  return { ok: false, code, message };
}

/** localStorage ของเบราว์เซอร์ หรือ null เมื่อใช้ไม่ได้ (SSR/ถูกบล็อก) */
export function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** คีย์ของบัญชี: null เมื่อ userId ไม่ใช่ตัวตนที่ยืนยันได้ (ห้ามเดา/ห้ามใช้คีย์ global แทน) */
export function accountKey(userId: string | null | undefined, name: string): string | null {
  const id = normalizeAuthUserId(userId);
  if (!id || !name) return null;
  return `${ACCOUNT_KEY_PREFIX}${id}:${name}`;
}

export function readAccountJson<T>(
  storage: StorageLike | null,
  userId: string | null | undefined,
  name: string,
  isValid: (value: unknown) => value is T
): StoreResult<T | null> {
  const key = accountKey(userId, name);
  if (!key) return storeError("unauthenticated");
  if (!storage) return storeError("unavailable");
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return storeError("unavailable");
  }
  if (raw === null) return { ok: true, value: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? { ok: true, value: parsed } : storeError("corrupt");
  } catch {
    return storeError("corrupt");
  }
}

/** เขียนแล้วอ่านกลับเพื่อยืนยัน — ไม่สำเร็จ = write-failed (ผู้เรียกต้องแจ้งผู้ใช้) */
export function writeAccountJson(
  storage: StorageLike | null,
  userId: string | null | undefined,
  name: string,
  value: unknown
): StoreResult<void> {
  const key = accountKey(userId, name);
  if (!key) return storeError("unauthenticated");
  if (!storage) return storeError("unavailable");
  const serialized = JSON.stringify(value);
  try {
    storage.setItem(key, serialized);
    if (storage.getItem(key) !== serialized) return storeError("write-failed");
  } catch {
    return storeError("write-failed");
  }
  return { ok: true, value: undefined };
}

export function removeAccountItem(
  storage: StorageLike | null,
  userId: string | null | undefined,
  name: string
): StoreResult<void> {
  const key = accountKey(userId, name);
  if (!key) return storeError("unauthenticated");
  if (!storage) return storeError("unavailable");
  try {
    storage.removeItem(key);
  } catch {
    return storeError("write-failed");
  }
  return { ok: true, value: undefined };
}
