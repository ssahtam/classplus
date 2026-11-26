// 📌 หน้าที่: ที่เก็บผลเช็คชื่อและกิจวัตรแยกบัญชี + ห้อง + วันที่ไทย (SYSTEM-8 / R2)
// - คีย์ `classplus:acct:<userId>:routine.activities.v1:<roomId>` และ `…:routine.day.v1:<roomId>:<YYYY-MM-DD>`
//   (หนึ่งวันหนึ่งคีย์ → ทุกการเช็คเป็นการเขียนคีย์เดียว เขียนแล้วอ่านกลับ; ไม่มีข้อมูลครึ่งทาง)
// - ทุกการเรียกต้องมี RoomAccess จาก verifyRoomAccess: บัญชีที่ยืนยันแล้ว + ผล listStudents ของห้องนั้นจาก Supabase
//   (ไม่เชื่อ userId/roomId จาก URL หรือ storage · ข้อมูลตัวอย่าง/ห้องที่ไม่มีสิทธิ์ = ไม่อ่าน/เขียน)
// - ผลของนักเรียนนอก roster ที่ตรวจแล้ว = ไม่บันทึก · ข้อมูลเสีย = error ไม่เขียนทับ · ล้มเหลว = error ข้อมูลเดิมคงอยู่
// - กู้ journal การนำเข้าข้อมูลเก่าที่ค้างก่อนอ่านเสมอ (นำเข้าเขียนหลายคีย์ผ่าน commitJournaledImport)
// - ยังไม่มี UI/รายงานใช้ (R3+) — ไม่แตะ attendance write path เดิม (`attendancePersistence.ts`)
import { normalizeAuthUserId } from "@/lib/auth-identity";
import { ROSTER_UUID_REGEX, verifiedStudentScope } from "@/lib/roster/roster";
import type { RosterResult, RosterStudent } from "@/lib/roster/types";
import {
  activitiesForDay,
  addActivity,
  applySuggestions,
  bulkFillRound,
  clearDayOff,
  confirmRound,
  copyRoundAsDraft,
  defaultActivities,
  discardDraftRound,
  emptyDay,
  findConflicts,
  isActivity,
  isCheckDay,
  isThaiDate,
  renameActivity,
  reorderActivities,
  setActivityHidden,
  setActivityWeekdays,
  setDayOff,
  setMarks,
  startRound,
  acknowledgeConflict,
  thaiDateRange,
  type ActivityKind,
  type CheckDay,
  type CheckMark,
  type Conflict,
  type DomainResult,
  type EditContext,
  type MarkInput,
  type RoutineActivity,
} from "@/lib/routine-check/domain";
import { accountKey, browserStorage, readAccountJson, storeError, writeAccountJson, type StorageLike, type StoreResult } from "./account-storage";
import { recoverLegacyImport } from "./legacy-import-journal";

export const ROUTINE_STORE_NAMES = {
  activities: (roomId: string) => `routine.activities.v1:${roomId}`,
  day: (roomId: string, date: string) => `routine.day.v1:${roomId}:${date}`,
  legacyImports: (roomId: string) => `legacy.routineImports.v1:${roomId}`,
} as const;

/** สิทธิ์ใช้ store ของห้องหนึ่ง: สร้างได้จาก verifyRoomAccess เท่านั้น */
export interface RoomAccess {
  readonly userId: string;
  readonly roomId: string;
  readonly studentIds: readonly string[];
  readonly verifiedAt: string;
  readonly __verified: true;
}

/**
 * ตรวจสิทธิ์ห้องจากผล `listStudents(client, [roomId], { expectedUserId: userId })` (ส่งผลตัวเดิม ไม่คัดลอก)
 * ต้องมีหลักฐาน scope จาก roster contract (`verifiedStudentScope`): บัญชีตรง + ห้องนี้อยู่ในห้องที่ตรวจแล้ว
 * - ห้องว่างจริงที่ตรวจแล้วใช้ได้ · ผลว่างของห้องอื่น / คำขอ [] / "all" ที่ไม่ครอบห้องนี้ / ผลที่สร้างเอง = ปฏิเสธ
 * - รายชื่อนักเรียนมาจากหลักฐาน ณ ตอนดึง (แก้ `data` ภายหลังไม่มีผล) · demo/forbidden/error = ปฏิเสธ
 */
export function verifyRoomAccess(input: {
  userId: string | null | undefined;
  roomId: string | null | undefined;
  roster: RosterResult<RosterStudent>;
  now?: Date;
}): StoreResult<RoomAccess> {
  const userId = normalizeAuthUserId(input.userId);
  if (!userId) return storeError("unauthenticated");
  const roomId = typeof input.roomId === "string" ? input.roomId.trim() : "";
  if (!ROSTER_UUID_REGEX.test(roomId)) return storeError("write-failed", "รหัสห้องไม่ถูกต้อง");
  const r = input.roster;
  if (r.status === "unauthenticated") return storeError("unauthenticated");
  if (r.status !== "ready" && r.status !== "empty") {
    return storeError("unavailable", r.message || "ตรวจรายชื่อห้องไม่สำเร็จ จึงยังไม่อ่าน/บันทึกผลเช็ค");
  }
  if (r.source !== "supabase") return storeError("write-failed", "ข้อมูลตัวอย่างไม่ถูกบันทึกเป็นผลเช็คจริง");
  if (r.userId !== userId) return storeError("unauthenticated", "รายชื่อห้องไม่ใช่ของบัญชีที่เข้าสู่ระบบ");
  const scope = verifiedStudentScope(r);
  if (!scope) return storeError("write-failed", "ผลรายชื่อนี้ไม่ได้มาจากการตรวจห้องของระบบ — โหลดรายชื่อห้องใหม่");
  if (scope.userId !== userId) return storeError("unauthenticated", "รายชื่อห้องไม่ใช่ของบัญชีที่เข้าสู่ระบบ");
  const ids = scope.studentIdsByRoom.get(roomId);
  if (!scope.roomIds.includes(roomId) || !ids) return storeError("write-failed", "ผลรายชื่อนี้ไม่ได้ตรวจห้องที่เลือก — โหลดรายชื่อของห้องนี้ก่อน");
  return {
    ok: true,
    value: Object.freeze({
      userId,
      roomId,
      studentIds: Object.freeze([...new Set(ids)]),
      verifiedAt: (input.now ?? new Date()).toISOString(),
      __verified: true as const,
    }),
  };
}

const valid = (a: RoomAccess | null | undefined): a is RoomAccess => !!a && a.__verified === true && !!normalizeAuthUserId(a.userId);

function guard(access: RoomAccess | null | undefined, storage: StorageLike | null): StoreResult<void> {
  if (!valid(access)) return storeError("unauthenticated");
  const recovered = recoverLegacyImport(storage, access.userId);
  if (!recovered.ok) return recovered;
  return { ok: true, value: undefined };
}

const domainError = <T>(r: { ok: false; message: string }): StoreResult<T> => storeError("write-failed", r.message);

// ─── กิจกรรม ───
export interface ActivitiesDoc {
  v: 1;
  activities: RoutineActivity[];
}
const isActivitiesDoc = (v: unknown): v is ActivitiesDoc =>
  !!v &&
  typeof v === "object" &&
  (v as ActivitiesDoc).v === 1 &&
  Array.isArray((v as ActivitiesDoc).activities) &&
  (v as ActivitiesDoc).activities.every(isActivity) &&
  new Set((v as ActivitiesDoc).activities.map((a) => a.id)).size === (v as ActivitiesDoc).activities.length;

/** กิจกรรมของห้อง — ยังไม่เคยตั้งค่า = ชุดเริ่มต้น (isDefault, ยังไม่ถูกเขียน) */
export function loadRoutineActivities(
  access: RoomAccess,
  storage: StorageLike | null = browserStorage(),
  now: Date = new Date()
): StoreResult<{ activities: RoutineActivity[]; isDefault: boolean }> {
  const g = guard(access, storage);
  if (!g.ok) return g;
  const res = readAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.activities(access.roomId), isActivitiesDoc);
  if (!res.ok) return res;
  if (!res.value) return { ok: true, value: { activities: defaultActivities(now.toISOString()), isDefault: true } };
  return { ok: true, value: { activities: res.value.activities, isDefault: false } };
}

/** อ่าน → แก้ (ฟังก์ชัน domain) → เขียนกิจกรรมของห้อง · เปลี่ยนชนิด/ลบกิจกรรมไม่ได้ (ประวัติคงความหมาย) */
export function updateRoutineActivities(
  access: RoomAccess,
  mutate: (list: RoutineActivity[], now: string) => DomainResult<RoutineActivity[]>,
  storage: StorageLike | null = browserStorage(),
  now: Date = new Date()
): StoreResult<RoutineActivity[]> {
  const cur = loadRoutineActivities(access, storage, now);
  if (!cur.ok) return cur;
  const next = mutate(cur.value.activities, now.toISOString());
  if (!next.ok) return domainError(next);
  const before = new Map(cur.value.activities.map((a) => [a.id, a]));
  for (const [id, a] of before) {
    const after = next.value.find((x) => x.id === id);
    if (!after) return storeError("write-failed", "ลบกิจกรรมไม่ได้ — ซ่อนแทนเพื่อเก็บประวัติ");
    if (after.kind !== a.kind) return storeError("write-failed", "เปลี่ยนชนิดกิจกรรมไม่ได้ — สร้างกิจกรรมใหม่แทน");
  }
  if (!next.value.every(isActivity)) return storeError("write-failed", "ข้อมูลกิจกรรมไม่ถูกต้อง");
  const w = writeAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.activities(access.roomId), { v: 1, activities: next.value });
  return w.ok ? { ok: true, value: next.value } : w;
}

const newActivityId = () => `act-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const routineActivityActions = {
  add: (access: RoomAccess, input: { name: string; kind: ActivityKind; weekdays?: number[] }, storage?: StorageLike | null, now?: Date) =>
    updateRoutineActivities(access, (l, at) => addActivity(l, input, at, newActivityId()), storage, now),
  rename: (access: RoomAccess, id: string, name: string, storage?: StorageLike | null, now?: Date) =>
    updateRoutineActivities(access, (l, at) => renameActivity(l, id, name, at), storage, now),
  setHidden: (access: RoomAccess, id: string, hidden: boolean, storage?: StorageLike | null, now?: Date) =>
    updateRoutineActivities(access, (l) => setActivityHidden(l, id, hidden), storage, now),
  reorder: (access: RoomAccess, ids: string[], storage?: StorageLike | null, now?: Date) =>
    updateRoutineActivities(access, (l) => reorderActivities(l, ids), storage, now),
  setWeekdays: (access: RoomAccess, id: string, weekdays: number[], storage?: StorageLike | null, now?: Date) =>
    updateRoutineActivities(access, (l) => setActivityWeekdays(l, id, weekdays), storage, now),
};

// ─── วัน ───
export function loadCheckDay(access: RoomAccess, date: string, storage: StorageLike | null = browserStorage()): StoreResult<CheckDay> {
  const g = guard(access, storage);
  if (!g.ok) return g;
  if (!isThaiDate(date)) return storeError("write-failed", "วันที่ไม่ถูกต้อง");
  const res = readAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.day(access.roomId, date), isCheckDay);
  if (!res.ok) return res;
  if (!res.value) return { ok: true, value: emptyDay(access.roomId, date) };
  if (res.value.roomId !== access.roomId || res.value.date !== date) return storeError("corrupt");
  return { ok: true, value: res.value };
}

/** อ่านหลายวัน (รายงาน/ส่งออก) — วันใดเสีย = error ทั้งชุด (ไม่ส่งผลบางส่วนแบบเงียบ) */
export function loadCheckDays(
  access: RoomAccess,
  from: string,
  to: string,
  storage: StorageLike | null = browserStorage()
): StoreResult<CheckDay[]> {
  const range = thaiDateRange(from, to);
  if (!range.ok) return domainError(range);
  const out: CheckDay[] = [];
  for (const d of range.value) {
    const day = loadCheckDay(access, d, storage);
    if (!day.ok) return storeError(day.code, `${d}: ${day.message}`);
    out.push(day.value);
  }
  return { ok: true, value: out };
}

/** ผลที่ถูกเพิ่ม/เปลี่ยนต้องเป็นของนักเรียนในรายชื่อที่ตรวจแล้ว (ผลเดิมของนักเรียนที่ย้ายออกคงอยู่ได้) */
function changedOutsideRoster(before: CheckDay, after: CheckDay, rosterIds: readonly string[]): string[] {
  const roster = new Set(rosterIds);
  const prior = new Map(before.rounds.map((r) => [r.id, r.marks]));
  const bad: string[] = [];
  for (const r of after.rounds) {
    const old = prior.get(r.id) ?? {};
    for (const [id, m] of Object.entries(r.marks)) {
      if (!roster.has(id) && JSON.stringify(old[id] ?? null) !== JSON.stringify(m)) bad.push(id);
    }
  }
  return bad;
}

/** อ่าน → แก้ → เขียนวันนั้น (คีย์เดียว) — ผู้แก้ = บัญชีเจ้าของจาก RoomAccess เท่านั้น */
export function updateCheckDay<T = void>(
  access: RoomAccess,
  date: string,
  mutate: (day: CheckDay, ctx: EditContext) => DomainResult<{ day: CheckDay; extra?: T }>,
  storage: StorageLike | null = browserStorage(),
  now: Date = new Date()
): StoreResult<{ day: CheckDay; extra?: T }> {
  const cur = loadCheckDay(access, date, storage);
  if (!cur.ok) return cur;
  const ctx: EditContext = { by: access.userId, at: now.toISOString(), rosterIds: [...access.studentIds] };
  const next = mutate(cur.value, ctx);
  if (!next.ok) return domainError(next);
  if (next.value.day.roomId !== access.roomId || next.value.day.date !== date || !isCheckDay(next.value.day)) {
    return storeError("write-failed", "ข้อมูลผลเช็คไม่ถูกต้อง จึงไม่บันทึก");
  }
  if (changedOutsideRoster(cur.value, next.value.day, access.studentIds).length) {
    return storeError("write-failed", "มีนักเรียนที่ไม่อยู่ในรายชื่อห้องที่ตรวจแล้ว จึงไม่บันทึก");
  }
  const w = writeAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.day(access.roomId, date), next.value.day);
  return w.ok ? { ok: true, value: next.value } : w;
}

const wrap = <T>(r: DomainResult<T>, pick: (v: T) => CheckDay): DomainResult<{ day: CheckDay; extra: T }> =>
  r.ok ? { ok: true, value: { day: pick(r.value), extra: r.value } } : r;

/** การกระทำที่ R3 ใช้ — ทุกตัวคืนวันที่บันทึกแล้ว (อ่านกลับยืนยันแล้ว) หรือ error จริง */
export const routineCheckActions = {
  startRound: (access: RoomAccess, date: string, a: RoutineActivity, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d, c) => wrap(startRound(d, a, c), (v) => v.day), storage, now),
  discardDraft: (access: RoomAccess, date: string, roundId: string, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d) => wrap(discardDraftRound(d, roundId), (v) => v), storage, now),
  setMarks: (
    access: RoomAccess,
    date: string,
    roundId: string,
    changes: Array<{ studentId: string; mark: MarkInput | null }>,
    storage?: StorageLike | null,
    now?: Date
  ) => updateCheckDay(access, date, (d, c) => wrap(setMarks(d, roundId, changes, c), (v) => v), storage, now),
  bulkFill: (access: RoomAccess, date: string, roundId: string, mark: MarkInput, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d, c) => wrap(bulkFillRound(d, roundId, mark, c), (v) => v.day), storage, now),
  applySuggestions: (
    access: RoomAccess,
    date: string,
    roundId: string,
    suggestions: Record<string, MarkInput>,
    source: "leave-suggestion" | "previous-round",
    storage?: StorageLike | null,
    now?: Date
  ) => updateCheckDay(access, date, (d, c) => wrap(applySuggestions(d, roundId, suggestions, source, c), (v) => v.day), storage, now),
  /** คัดลอกรอบจากวันที่อื่น (อ่านวันต้นทางจากบัญชีเดียวกัน) เป็นร่างของวันเป้าหมาย */
  copyAsDraft: (
    access: RoomAccess,
    from: { date: string; roundId: string },
    toDate: string,
    a: RoutineActivity,
    storage: StorageLike | null = browserStorage(),
    now?: Date
  ) => {
    const src = loadCheckDay(access, from.date, storage);
    if (!src.ok) return src;
    return updateCheckDay(
      access,
      toDate,
      (d, c) => wrap(copyRoundAsDraft({ day: from.date === toDate ? d : src.value, roundId: from.roundId }, d, a, c), (v) => v.day),
      storage,
      now
    );
  },
  confirm: (access: RoomAccess, date: string, roundId: string, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d, c) => wrap(confirmRound(d, roundId, c), (v) => v), storage, now),
  setDayOff: (access: RoomAccess, date: string, activityId: string, note?: string, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d, c) => wrap(setDayOff(d, activityId, c, note), (v) => v), storage, now),
  clearDayOff: (access: RoomAccess, date: string, activityId: string, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d) => wrap(clearDayOff(d, activityId), (v) => v), storage, now),
  acknowledge: (access: RoomAccess, date: string, conflict: Conflict, storage?: StorageLike | null, now?: Date) =>
    updateCheckDay(access, date, (d, c) => wrap(acknowledgeConflict(d, conflict, c), (v) => v), storage, now),
};

/** มุมมองวันเดียวสำหรับหน้าจอ/วันนี้ (อ่านอย่างเดียว) */
export function loadDayView(access: RoomAccess, date: string, storage: StorageLike | null = browserStorage()) {
  const acts = loadRoutineActivities(access, storage);
  if (!acts.ok) return acts;
  const day = loadCheckDay(access, date, storage);
  if (!day.ok) return day;
  return {
    ok: true as const,
    value: {
      day: day.value,
      activities: activitiesForDay(acts.value.activities, day.value),
      conflicts: findConflicts(day.value),
      activitiesAreDefault: acts.value.isDefault,
    },
  };
}

export type { CheckMark };

// ─── SYSTEM-13: ข้อมูลจากคลาวด์เข้า store เดียวกัน (Today/รายงาน/ส่งออกอ่านชุดเดียวกัน) ───
/** วันที่ที่มีบันทึกในเครื่องของห้องนี้ (อ่านชื่อคีย์เท่านั้น) */
export function listLocalDayDates(access: RoomAccess, storage: StorageLike | null = browserStorage()): StoreResult<string[]> {
  if (!valid(access)) return storeError("unauthenticated");
  if (!storage || typeof storage.key !== "function" || typeof storage.length !== "number") return storeError("unavailable");
  const prefix = accountKey(access.userId, ROUTINE_STORE_NAMES.day(access.roomId, ""));
  if (!prefix) return storeError("unauthenticated");
  const out: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(prefix) && isThaiDate(k.slice(prefix.length))) out.push(k.slice(prefix.length));
    }
  } catch {
    return storeError("unavailable");
  }
  return { ok: true, value: out.sort() };
}

/** เขียนเอกสารวันจากคลาวด์ (หรือฉบับที่ครูเลือกคืน) — ต้องเป็นห้อง/วันนี้และผ่าน isCheckDay · ไม่ผ่าน = ไม่เขียน */
export function writeCheckDayDoc(access: RoomAccess, doc: unknown, storage: StorageLike | null = browserStorage()): StoreResult<CheckDay> {
  const g = guard(access, storage);
  if (!g.ok) return g;
  if (!isCheckDay(doc) || doc.roomId !== access.roomId) return storeError("corrupt", "ข้อมูลวันจากคลาวด์ไม่ถูกต้อง จึงไม่บันทึกลงเครื่อง");
  const w = writeAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.day(access.roomId, doc.date), doc);
  return w.ok ? { ok: true, value: doc } : w;
}

/** เขียนชุดกิจกรรมจากคลาวด์ (หรือฉบับที่ครูเลือกคืน) — ต้องผ่าน isActivity ทุกตัวและ id ไม่ซ้ำ */
export function writeActivitiesDoc(access: RoomAccess, list: unknown, storage: StorageLike | null = browserStorage()): StoreResult<RoutineActivity[]> {
  const g = guard(access, storage);
  if (!g.ok) return g;
  const doc = { v: 1, activities: list };
  if (!isActivitiesDoc(doc)) return storeError("corrupt", "ข้อมูลกิจกรรมจากคลาวด์ไม่ถูกต้อง จึงไม่บันทึกลงเครื่อง");
  const w = writeAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.activities(access.roomId), doc);
  return w.ok ? { ok: true, value: doc.activities } : w;
}
