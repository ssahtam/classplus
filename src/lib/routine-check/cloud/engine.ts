// 📌 หน้าที่: ซิงค์บันทึกประจำวันกับคลาวด์ต่อบัญชี+ห้อง+วัน/กิจกรรม (SYSTEM-13) — ไม่มี React, ทดสอบได้ด้วยขอบเขตภายนอก
// ข้อมูลจริงอยู่ใน routine-check store เดิม (Today/รายงาน/ส่งออกอ่านชุดเดียวกัน) · engine เก็บเฉพาะ "สถานะซิงค์" แยกคีย์:
//   routine.sync.v1:<ห้อง>:day:<วันที่> / :activities / :enrolled  (ใน namespace ของบัญชี)
// หลักความถูกต้อง
// - "ต้องส่ง" คำนวณจากข้อมูลเอง: hash(ฉบับในเครื่อง) ≠ syncedHash (ฉบับที่ server ยืนยันล่าสุด) → บันทึกข้อมูลสำเร็จแต่
//   สถานะเขียนไม่สำเร็จ ก็ยังเป็น "รอซิงค์" (ไม่หาย ไม่ขึ้นซิงค์แล้วปลอม)
// - ก่อนส่ง จับ snapshot + baseVersion + mutationId ลงคีย์สถานะก่อน (เขียนไม่ได้ = ไม่ส่ง แจ้งตามจริง) · ส่งซ้ำหลัง
//   timeout/reload ใช้ snapshot+mutation เดิมเสมอ (server ตอบ duplicate) · เนื้อหาใหม่ = mutation ใหม่
// - คำตอบยืนยันเฉพาะ hash ของ snapshot ที่ส่ง → ครูแก้ระหว่างส่ง ค่าล่าสุดยังรอซิงค์
// - conflict = เก็บฉบับคลาวด์ไว้ข้างฉบับเครื่อง ไม่ทับอัตโนมัติ · ครูเลือก "ใช้ของเครื่อง" (server ยังตรวจประวัติ) หรือ
//   "ใช้ของคลาวด์" (สำรองฉบับเครื่องไว้ย้อนกลับได้)
// - ข้อมูลที่มีในเครื่องก่อนเปิดซิงค์ (enrolled.localOnly*) ไม่ถูกส่งเอง — ต้องดูแผนแล้วเลือก
// - ส่งเฉพาะเมื่อ session ที่ตรวจใหม่เป็นบัญชีเดียวกัน · engine ถูกปิด (สลับบัญชี/ออก) = ไม่บันทึกผล error ของคำขอเก่า
// - SYSTEM-13A: "ใช้ของคลาวด์"/"ย้อนกลับ" เป็นขั้นที่ทำต่อได้ (phase ใน localBackup) — สำเนางานครูถูกจดครั้งเดียวก่อนแทนที่
//   ทุกครั้งที่ลองใหม่/โหลดหน้าใหม่ใช้สำเนาเดิม (ไม่อ่านฉบับที่เพิ่งเขียนมาทับ) · ระหว่างขั้น = ยังเป็น "ขัดกัน" (ไม่ส่งเอง)
// - SYSTEM-13A1: ระหว่างขั้นค้าง ฉบับในเครื่องที่ถูกต้องมีได้แค่ "สำเนางานครู" หรือ "ฉบับคลาวด์ที่จดไว้" — อย่างอื่น = ครูแก้ระหว่างทาง
//   → ทุกทางเลือก (ใช้ของเครื่อง/ใช้ของคลาวด์/ย้อนกลับ) หยุดพร้อมเหตุผล ไม่เขียน ไม่ส่ง เก็บครบทั้งฉบับล่าสุด สำเนาเดิม และฉบับคลาวด์
// - SYSTEM-13B: ทางเลือกสามฉบับ (chooseCopy) + "สำเนาที่เก็บไว้" (kept, สูงสุด 5, restoreKept/discardKept)
//   ก่อนแทนที่ จดทุกฉบับที่จะหลุดไว้ใน kept (เทียบเนื้อหากันซ้ำ) · ไม่ลบสำเนาโดยปริยาย · ตรวจ บัญชี/ห้อง/เป้าหมาย/ฉบับที่ครูเห็น (hash)
//   ซ้ำก่อนเขียน ไม่ตรง = ทบทวนใหม่ · ทำภายใต้ lock เดียวกับการส่ง · ขั้นค้าง (choice) ทำต่อได้ และระหว่างค้างไม่ส่ง
// - สถานะซิงค์ตรวจโครงสร้างครบ (snapshot ตรงห้อง/วัน/ชนิด, version, mutation, hash, nested) — เสีย = แจ้ง ไม่ส่ง ไม่เขียนทับ
import { accountKey, readAccountJson, writeAccountJson, type StorageLike } from "@/lib/account-storage/account-storage";
import {
  listLocalDayDates,
  loadRoutineActivities,
  ROUTINE_STORE_NAMES,
  writeActivitiesDoc,
  writeCheckDayDoc,
  type RoomAccess,
} from "@/lib/account-storage/routine-check-store";
import { isActivity, isCheckDay, isIsoTime, isThaiDate, type CheckDay, type RoutineActivity } from "@/lib/routine-check/domain";
import { stableJson, type SyncStatus } from "@/lib/routine-check/sync-contract";
import type { CloudFailReason, CloudReply, RoutineCloudAdapter } from "./adapter";

export type SyncTarget = { kind: "day"; date: string } | { kind: "activities" };
type Doc = CheckDay | RoutineActivity[];

export interface SyncMeta {
  v: 1;
  baseVersion: number;
  syncedHash: string | null;
  inflight: { mutationId: string; hash: string; snapshot: Doc; baseVersion: number; at: string } | null;
  conflict: { serverVersion: number | null; server: Doc | null; at: string; resolving?: "keep-local" } | null;
  /** hash = เนื้อหาที่ล้มเหลว (แก้เนื้อหาแล้วจึงลองใหม่ได้) */
  failure: { reason: CloudFailReason | "storage"; retryable: boolean; message: string; at: string; hash?: string } | null;
  /** สำเนางานครูก่อน "ใช้ของคลาวด์" + ฉบับคลาวด์ที่ใช้ · phase: applying → applied (ย้อนได้) / undoing → (ลบ) */
  localBackup: { doc: Doc; at: string; server: { version: number; doc: Doc }; phase: "applying" | "applied" | "undoing" } | null;
  optIn?: boolean;
  /** สำเนาที่เก็บไว้ (13B) — ลบได้เฉพาะเมื่อครูกดทิ้ง */
  kept?: KeptCopy[];
  /** การเลือก/คืนสำเนาที่ยังไม่ครบ: จดฉบับที่จะใช้และ hash ฉบับก่อนเริ่ม · ลองใหม่ใช้ข้อมูลนี้ */
  choice?: Choice | null;
}
export type KeptCopy = { id: string; label: "latest" | "original" | "cloud"; doc: Doc; at: string; cloudVersion?: number };
type Choice = { which: "latest" | "original" | "cloud" | "kept"; doc: Doc; from: string | null; at: string; cloudVersion?: number; keptId?: string };
/** ฉบับที่ครูเห็นตอนตัดสินใจ (hash เนื้อหา) — ส่งกลับมาตอนยืนยันเพื่อตรวจว่าไม่มีอะไรเปลี่ยน */
export type SeenCopies = { local: string | null; original: string | null; cloud: string | null; cloudVersion: number | null };
export const KEPT_LIMIT = 5;
interface Enrolled {
  v: 1;
  at: string;
  localOnlyDates: string[];
  localOnlyActivities: boolean;
}

export type TargetStatus = SyncStatus | "none";
export interface TargetState {
  status: TargetStatus;
  failure: SyncMeta["failure"];
  conflict: SyncMeta["conflict"];
  /** ย้อนกลับได้ (ใช้ของคลาวด์เสร็จครบแล้ว) */
  hasBackup: boolean;
  resolving: boolean;
  /** ขั้น "ใช้ของคลาวด์/ย้อนกลับ" ค้างอยู่: interrupted = ทำต่อได้ · edited = ครูแก้ระหว่างทาง ระบบหยุดไว้ */
  recovery: null | "interrupted" | "edited" | "changed";
  /** ฉบับที่แผงแสดงให้เลือก (เอกสารจริง) + hash สำหรับยืนยัน */
  copies: { original: Doc | null; cloud: Doc | null; cloudVersion: number | null };
  seen: SeenCopies;
  kept: Array<KeptCopy & { hash: string }>;
  choice: Pick<Choice, "which" | "keptId" | "at"> | null;
}

/** FNV-1a 2×32 บิตของ stableJson — เทียบเนื้อหา ไม่ขึ้นกับลำดับ key */
export function contentHash(v: unknown): string {
  const s = stableJson(v);
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x5bd1e995) >>> 0;
  }
  return `${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}`;
}

const metaName = (roomId: string, t: SyncTarget) => (t.kind === "day" ? `routine.sync.v1:${roomId}:day:${t.date}` : `routine.sync.v1:${roomId}:activities`);
const enrolledName = (roomId: string) => `routine.sync.v1:${roomId}:enrolled`;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isDocFor = (t: SyncTarget, v: unknown, roomId: string): v is Doc =>
  t.kind === "day" ? isCheckDay(v) && v.roomId === roomId && v.date === t.date : Array.isArray(v) && v.every(isActivity);
const isVersion = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isHash = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{16}$/.test(v);
const isIso = (v: unknown): v is string => typeof v === "string" && isIsoTime(v);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAIL_REASONS: ReadonlySet<string> = new Set(["network", "session", "forbidden", "invalid", "history", "invalid-cloud", "storage"]);
const BACKUP_PHASES: ReadonlySet<string> = new Set(["applying", "applied", "undoing"]);
const KEPT_LABELS: ReadonlySet<string> = new Set(["latest", "original", "cloud"]);
const CHOICES: ReadonlySet<string> = new Set(["latest", "original", "cloud", "kept"]);

/** สถานะซิงค์ของเป้าหมายนี้ต้องตรงโครงสร้างที่ engine ใช้จริงทุกชั้น (ไม่เดา/ไม่ซ่อม) */
function isMetaFor(t: SyncTarget, roomId: string) {
  const doc = (d: unknown) => isDocFor(t, d, roomId);
  return (v: unknown): v is SyncMeta => {
    if (!isObj(v) || v.v !== 1 || !isVersion(v.baseVersion) || !(v.syncedHash === null || isHash(v.syncedHash))) return false;
    if (v.optIn !== undefined && typeof v.optIn !== "boolean") return false;
    const inf = v.inflight;
    if (inf !== null) {
      if (!isObj(inf) || typeof inf.mutationId !== "string" || !UUID_RE.test(inf.mutationId) || !isHash(inf.hash) || !isVersion(inf.baseVersion) || !isIso(inf.at)) return false;
      if (!doc(inf.snapshot) || contentHash(inf.snapshot) !== inf.hash) return false;
    }
    const c = v.conflict;
    if (c !== null) {
      if (!isObj(c) || !(c.serverVersion === null || isVersion(c.serverVersion)) || !isIso(c.at)) return false;
      if (!(c.server === null || (c.serverVersion !== null && doc(c.server)))) return false;
      if (c.resolving !== undefined && c.resolving !== "keep-local") return false;
    }
    const f = v.failure;
    if (f !== null) {
      if (!isObj(f) || typeof f.reason !== "string" || !FAIL_REASONS.has(f.reason) || typeof f.retryable !== "boolean" || typeof f.message !== "string" || !isIso(f.at)) return false;
      if (f.hash !== undefined && !isHash(f.hash)) return false;
    }
    if (v.kept !== undefined) {
      if (!Array.isArray(v.kept) || v.kept.length > KEPT_LIMIT) return false;
      for (const k of v.kept) {
        if (!isObj(k) || typeof k.id !== "string" || !UUID_RE.test(k.id) || !KEPT_LABELS.has(k.label as string) || !doc(k.doc) || !isIso(k.at)) return false;
        if (k.cloudVersion !== undefined && !isVersion(k.cloudVersion)) return false;
      }
      if (new Set(v.kept.map((k: { id: string }) => k.id)).size !== v.kept.length) return false;
    }
    if (v.choice !== undefined && v.choice !== null) {
      const ch = v.choice;
      if (!isObj(ch) || !CHOICES.has(ch.which as string) || !doc(ch.doc) || !(ch.from === null || isHash(ch.from)) || !isIso(ch.at)) return false;
      if (ch.cloudVersion !== undefined && !isVersion(ch.cloudVersion)) return false;
      if (ch.keptId !== undefined && (typeof ch.keptId !== "string" || !UUID_RE.test(ch.keptId))) return false;
      if (ch.which === "cloud" && !isVersion(ch.cloudVersion)) return false;
      if (ch.which === "kept" && typeof ch.keptId !== "string") return false;
    }
    const b = v.localBackup;
    if (b !== null) {
      if (!isObj(b) || !doc(b.doc) || !isIso(b.at) || typeof b.phase !== "string" || !BACKUP_PHASES.has(b.phase)) return false;
      if (!isObj(b.server) || !isVersion(b.server.version) || !doc(b.server.doc)) return false;
      if (b.phase !== "applied" && c === null) return false; // ขั้นที่ยังไม่จบต้องอยู่ในสถานะทบทวนเสมอ
    }
    return true;
  };
}
const isEnrolled = (v: unknown): v is Enrolled =>
  isObj(v) &&
  v.v === 1 &&
  isIso(v.at) &&
  Array.isArray(v.localOnlyDates) &&
  v.localOnlyDates.every((d) => isThaiDate(d)) &&
  new Set(v.localOnlyDates).size === v.localOnlyDates.length &&
  typeof v.localOnlyActivities === "boolean";
const RETRYABLE: ReadonlySet<string> = new Set(["network", "session"]);
export const EDITED_DURING_RECOVERY =
  "มีการแก้ในเครื่องระหว่างการกู้คืนที่ค้างอยู่ — ระบบหยุดไว้เพื่อไม่ทับงานใหม่ (ฉบับล่าสุดในเครื่อง สำเนาเดิม และฉบับคลาวด์ยังเก็บครบ)";
const freshMeta = (): SyncMeta => ({ v: 1, baseVersion: 0, syncedHash: null, inflight: null, conflict: null, failure: null, localBackup: null });

export interface EngineDeps {
  storage: StorageLike | null;
  adapter: RoutineCloudAdapter;
  /** บัญชีของ session ที่ server ยืนยันตอนนี้ (null = ไม่มี/หมดอายุ) — เรียกใหม่ก่อนทุกการส่ง */
  verifySession: () => Promise<string | null>;
  /** กันหลายแท็บส่งพร้อมกัน: คืน false เมื่อแท็บอื่นถือ lock อยู่ */
  withLock: <T>(name: string, fn: () => Promise<T>) => Promise<{ ran: true; value: T } | { ran: false }>;
  newId: () => string;
  now?: () => Date;
}

export type FlushResult = { sent: number; stopped: null | "session" | "busy" | "disposed" | "storage" };
type Ok = { ok: true } | { ok: false; message: string };

export function createRoutineSyncEngine(accountId: string, deps: EngineDeps) {
  let disposed = false;
  const now = () => (deps.now ? deps.now() : new Date()).toISOString();
  const S = deps.storage;

  // ─── สถานะ (ต่อบัญชีเสมอ: คีย์อยู่ใต้ classplus:acct:<accountId>) ───
  const readMeta = (a: RoomAccess, t: SyncTarget) => readAccountJson(S, a.userId, metaName(a.roomId, t), isMetaFor(t, a.roomId));
  const writeMeta = (a: RoomAccess, t: SyncTarget, m: SyncMeta) => writeAccountJson(S, a.userId, metaName(a.roomId, t), m);
  const readEnrolled = (a: RoomAccess) => readAccountJson(S, a.userId, enrolledName(a.roomId), isEnrolled);

  /** ฉบับในเครื่อง: null = ยังไม่มีบันทึก (วันว่าง / กิจกรรมชุดเริ่มต้นที่ยังไม่เคยเขียน) */
  function readLocal(a: RoomAccess, t: SyncTarget): { ok: true; doc: Doc | null } | { ok: false; message: string } {
    if (t.kind === "day") {
      const r = readAccountJson(S, a.userId, ROUTINE_STORE_NAMES.day(a.roomId, t.date), isCheckDay);
      return r.ok ? { ok: true, doc: r.value } : { ok: false, message: r.message };
    }
    const r = loadRoutineActivities(a, S);
    return r.ok ? { ok: true, doc: r.value.isDefault ? null : r.value.activities } : { ok: false, message: r.message };
  }
  const writeLocal = (a: RoomAccess, t: SyncTarget, doc: Doc) => (t.kind === "day" ? writeCheckDayDoc(a, doc, S) : writeActivitiesDoc(a, doc, S));
  const guardAccess = (a: RoomAccess) => a.userId === accountId;
  /** ขั้นค้าง: ฉบับในเครื่องต้องเป็นสำเนางานครูหรือฉบับคลาวด์ที่จดไว้เท่านั้น — ไม่ใช่ = ครูแก้ระหว่างทาง */
  const editedMidway = (localDoc: Doc | null, b: NonNullable<SyncMeta["localBackup"]>) =>
    localDoc === null || (contentHash(localDoc) !== contentHash(b.doc) && contentHash(localDoc) !== contentHash(b.server.doc));

  /** ลงทะเบียนห้องครั้งแรก: จดข้อมูลที่มีในเครื่องก่อนเปิดซิงค์ไว้เป็น local-only (ไม่ส่งเอง) */
  function enroll(a: RoomAccess): { ok: true; enrolled: Enrolled } | { ok: false; message: string } {
    if (!guardAccess(a)) return { ok: false, message: "บัญชีไม่ตรงกับ engine" };
    const cur = readEnrolled(a);
    if (!cur.ok) return { ok: false, message: cur.message };
    if (cur.value) return { ok: true, enrolled: cur.value };
    const dates = listLocalDayDates(a, S);
    if (!dates.ok) return { ok: false, message: dates.message };
    const acts = readLocal(a, { kind: "activities" });
    if (!acts.ok) return { ok: false, message: acts.message };
    const e: Enrolled = { v: 1, at: now(), localOnlyDates: dates.value, localOnlyActivities: acts.doc !== null };
    const w = writeAccountJson(S, a.userId, enrolledName(a.roomId), e);
    return w.ok ? { ok: true, enrolled: e } : { ok: false, message: w.message };
  }
  const isLocalOnly = (e: Enrolled, t: SyncTarget) => (t.kind === "day" ? e.localOnlyDates.includes(t.date) : e.localOnlyActivities);

  function stateOf(a: RoomAccess, t: SyncTarget): TargetState | { error: string } {
    const e = readEnrolled(a);
    if (!e.ok) return { error: e.message };
    const m = readMeta(a, t);
    if (!m.ok) return { error: m.message };
    const l = readLocal(a, t);
    if (!l.ok) return { error: l.message };
    const meta = m.value;
    const lb = meta?.localBackup;
    const ch = meta?.choice ?? null;
    const lh = l.doc === null ? null : contentHash(l.doc);
    const recovery: TargetState["recovery"] = ch
      ? pendingChoiceStatus(ch, meta?.conflict ?? null, lh)
      : lb && lb.phase !== "applied"
        ? editedMidway(l.doc, lb)
          ? "edited"
          : "interrupted"
        : null;
    const original = lb && lb.phase !== "applied" ? lb.doc : null;
    const cloud = meta?.conflict?.server ?? null;
    const base = {
      failure: meta?.failure ?? null,
      conflict: meta?.conflict ?? null,
      hasBackup: lb?.phase === "applied",
      resolving: meta?.conflict?.resolving === "keep-local",
      recovery,
      copies: { original, cloud, cloudVersion: meta?.conflict?.serverVersion ?? null },
      seen: { local: lh, original: original ? contentHash(original) : null, cloud: cloud ? contentHash(cloud) : null, cloudVersion: meta?.conflict?.serverVersion ?? null },
      kept: (meta?.kept ?? []).map((k) => ({ ...k, hash: contentHash(k.doc) })),
      choice: ch ? { which: ch.which, keptId: ch.keptId, at: ch.at } : null,
    };
    if (meta?.conflict) return { ...base, status: "conflict" };
    if (ch) return { ...base, status: "pending" };
    if (!meta) {
      if (l.doc === null) return { ...base, status: "none" };
      if (!e.value || isLocalOnly(e.value, t)) return { ...base, status: "local" };
      return { ...base, status: "pending" };
    }
    if (meta.failure && !meta.failure.retryable && (l.doc === null || !meta.failure.hash || contentHash(l.doc) === meta.failure.hash)) return { ...base, status: "failed" };
    if (l.doc !== null && contentHash(l.doc) === meta.syncedHash && !meta.inflight) return { ...base, status: "synced" };
    if (l.doc === null && !meta.inflight && meta.syncedHash === null) return { ...base, status: "none" };
    return { ...base, status: meta.failure?.retryable ? "failed" : "pending" };
  }

  /** ต้องส่งหรือไม่ (รวมคำขอที่ค้างจาก timeout/reload) · "corrupt" = สถานะ/ข้อมูลเสีย: ไม่ส่ง แจ้งผู้เรียก */
  function needsSend(a: RoomAccess, t: SyncTarget): boolean | "corrupt" {
    const m = readMeta(a, t);
    if (!m.ok) return "corrupt";
    if (m.value?.choice) return false; // การเลือก/คืนสำเนายังไม่ครบ: ไม่ส่งจนกว่าจะเสร็จ
    if (m.value?.inflight) return true;
    const st = stateOf(a, t);
    if ("error" in st) return "corrupt";
    if (st.status === "conflict") return st.resolving;
    return st.status === "pending" || (st.status === "failed" && !!st.failure?.retryable);
  }

  function scanTargets(a: RoomAccess): { targets: SyncTarget[]; corrupt: boolean } {
    const dates = listLocalDayDates(a, S);
    const all: SyncTarget[] = [{ kind: "activities" }];
    if (dates.ok) for (const d of dates.value) all.push({ kind: "day", date: d });
    let corrupt = !dates.ok;
    const targets: SyncTarget[] = [];
    for (const t of all) {
      const n = needsSend(a, t);
      if (n === "corrupt") corrupt = true;
      else if (n) targets.push(t);
    }
    return { targets, corrupt };
  }
  const pendingTargets = (a: RoomAccess) => scanTargets(a).targets;

  /** ส่งเป้าหมายเดียว — คืน "session" เมื่อต้องหยุดทั้งรอบ */
  async function sendOne(a: RoomAccess, t: SyncTarget): Promise<"sent" | "skip" | "session" | "storage" | "disposed"> {
    const m0 = readMeta(a, t);
    if (!m0.ok) return "storage";
    let meta = m0.value ?? freshMeta();
    if (meta.conflict && meta.conflict.resolving !== "keep-local") return "skip";
    if (!meta.inflight) {
      const l = readLocal(a, t);
      if (!l.ok || l.doc === null) return "skip";
      if (meta.conflict?.resolving === "keep-local" && meta.conflict.serverVersion !== null) meta = { ...meta, baseVersion: meta.conflict.serverVersion };
      meta = { ...meta, inflight: { mutationId: deps.newId(), hash: contentHash(l.doc), snapshot: l.doc, baseVersion: meta.baseVersion, at: now() }, failure: null };
      const w = writeMeta(a, t, meta); // จับ snapshot+mutation ก่อนส่ง — เขียนไม่ได้ = ไม่ส่ง
      if (!w.ok) return "storage";
    }
    const inflight = meta.inflight!;
    const who = await deps.verifySession();
    if (disposed) return "disposed";
    if (who !== accountId) return "session";
    const reply: CloudReply<Doc> =
      t.kind === "day"
        ? await deps.adapter.saveDay(a.roomId, { expectedVersion: inflight.baseVersion, doc: inflight.snapshot as CheckDay, mutationId: inflight.mutationId })
        : await deps.adapter.saveActivities(a.roomId, { expectedVersion: inflight.baseVersion, activities: inflight.snapshot as RoutineActivity[], mutationId: inflight.mutationId });
    // อ่านสถานะใหม่หลัง await: แท็บอื่นอาจจัดการคำขอนี้ไปแล้ว → ทิ้งคำตอบนี้
    const m1 = readMeta(a, t);
    if (!m1.ok) return "storage";
    const cur = m1.value;
    if (!cur || cur.inflight?.mutationId !== inflight.mutationId) return "skip";
    if (reply.kind === "error" && disposed) return "disposed"; // บริบทเก่า: ไม่บันทึกความล้มเหลว (คำขอเดิมจะส่งซ้ำได้)
    let next: SyncMeta;
    if (reply.kind === "saved" || reply.kind === "duplicate") {
      next = { ...cur, baseVersion: reply.version, syncedHash: inflight.hash, inflight: null, failure: null, conflict: null };
    } else if (reply.kind === "conflict") {
      if (reply.server && reply.serverVersion !== null && contentHash(reply.server) === inflight.hash) {
        next = { ...cur, baseVersion: reply.serverVersion, syncedHash: inflight.hash, inflight: null, failure: null, conflict: null }; // คลาวด์มีเนื้อหาเดียวกันแล้ว
      } else {
        next = { ...cur, inflight: null, failure: null, conflict: { serverVersion: reply.serverVersion, server: reply.server, at: now() } };
      }
    } else if (reply.kind === "error" && RETRYABLE.has(reply.reason)) {
      next = { ...cur, failure: { reason: reply.reason, retryable: true, message: reply.message, at: now() } }; // inflight เดิมคงไว้ส่งซ้ำ
    } else {
      if (reply.kind !== "error") return "skip";
      // ไม่ลองซ้ำ · ถ้าเป็นการ "ใช้ของเครื่อง" ที่ประวัติรวมไม่ได้ → เก็บทั้งสองฉบับ (conflict เดิม) ให้ครูตัดสินใหม่
      const conflict = cur.conflict ? { serverVersion: cur.conflict.serverVersion, server: cur.conflict.server, at: cur.conflict.at } : null;
      next = { ...cur, inflight: null, conflict, failure: { reason: reply.reason, retryable: false, message: reply.message, at: now(), hash: inflight.hash } };
    }
    const w = writeMeta(a, t, next);
    if (!w.ok) return "storage";
    if (reply.kind === "error" && reply.reason === "session") return "session";
    return "sent";
  }

  /** ส่งทุกอย่างที่ต้องส่งของห้องนี้ (ทีละรายการ, ไม่วนซ้ำในตัว — ผู้เรียกตั้งเวลาเอง) */
  async function flush(a: RoomAccess, opts: { maxSends?: number } = {}): Promise<FlushResult> {
    if (disposed) return { sent: 0, stopped: "disposed" };
    if (!guardAccess(a)) return { sent: 0, stopped: "session" };
    const e = enroll(a);
    if (!e.ok) return { sent: 0, stopped: "storage" };
    const r = await deps.withLock(`routine-sync:${accountId}`, async () => {
      let sent = 0;
      let corrupt = false;
      const max = opts.maxSends ?? 20;
      const end = (): FlushResult => ({ sent, stopped: corrupt ? "storage" : null });
      for (let i = 0; i < max; i++) {
        const scan = scanTargets(a);
        corrupt = corrupt || scan.corrupt;
        const targets = scan.targets;
        if (!targets.length) return end();
        let progressed = false;
        for (const t of targets) {
          const res = await sendOne(a, t);
          if (res === "sent") {
            sent++;
            progressed = true;
          } else if (res !== "skip") return { sent, stopped: res } as FlushResult;
          if (sent >= max) return end();
        }
        // ทุกเป้าหมายล้มเหลวแบบลองซ้ำได้ → หยุดรอรอบถัดไป (ไม่วนเร็ว)
        const stillRetrying = pendingTargets(a).every((t) => {
          const m = readMeta(a, t);
          return m.ok && !!m.value?.failure?.retryable;
        });
        if (!progressed || stillRetrying) return end();
      }
      return end();
    });
    return r.ran ? r.value : { sent: 0, stopped: "busy" };
  }

  /** ดึงฉบับคลาวด์เข้าเครื่องตามกติกา (ไม่ทับงานที่ยังไม่ซิงค์ — ต่างกัน = conflict) */
  async function pull(a: RoomAccess, from: string, to: string): Promise<{ ok: true; written: string[]; conflicts: string[] } | { ok: false; message: string; reason: string }> {
    if (disposed || !guardAccess(a)) return { ok: false, message: "บริบทเปลี่ยนแล้ว", reason: "disposed" };
    const e = enroll(a);
    if (!e.ok) return { ok: false, message: e.message, reason: "storage" };
    const who = await deps.verifySession();
    if (disposed) return { ok: false, message: "บริบทเปลี่ยนแล้ว", reason: "disposed" };
    if (who !== accountId) return { ok: false, message: "ต้องเข้าสู่ระบบบัญชีเดิมก่อน", reason: "session" };
    const cloud = await deps.adapter.loadRange(a.roomId, from, to);
    if (disposed) return { ok: false, message: "บริบทเปลี่ยนแล้ว", reason: "disposed" };
    if (!cloud.ok) return { ok: false, message: cloud.message, reason: cloud.reason };
    const r = await deps.withLock(`routine-sync:${accountId}`, async () => {
      const written: string[] = [];
      const conflicts: string[] = [];
      const items: Array<{ t: SyncTarget; version: number; doc: Doc; label: string }> = cloud.value.days.map((d) => ({ t: { kind: "day", date: d.date }, version: d.version, doc: d.doc, label: d.date }));
      if (cloud.value.activities) items.push({ t: { kind: "activities" }, version: cloud.value.activities.version, doc: cloud.value.activities.activities, label: "activities" });
      for (const it of items) {
        const res = applyCloud(a, it.t, it.version, it.doc);
        if (res === "written") written.push(it.label);
        if (res === "conflict") conflicts.push(it.label);
        if (res === "storage") return { ok: false as const, message: "บันทึกข้อมูลจากคลาวด์ลงเครื่องไม่สำเร็จ", reason: "storage" };
      }
      return { ok: true as const, written, conflicts };
    });
    return r.ran ? r.value : { ok: false, message: "แท็บอื่นกำลังซิงค์อยู่", reason: "busy" };
  }

  function applyCloud(a: RoomAccess, t: SyncTarget, version: number, doc: Doc): "same" | "written" | "conflict" | "skip" | "storage" {
    if (!isDocFor(t, doc, a.roomId)) return "skip";
    const m = readMeta(a, t);
    const l = readLocal(a, t);
    if (!m.ok || !l.ok) return "storage";
    const meta = m.value;
    const cloudHash = contentHash(doc);
    if (meta?.inflight || meta?.conflict) {
      if (meta.conflict && !meta.conflict.resolving && (meta.conflict.serverVersion === null || version > meta.conflict.serverVersion)) {
        return writeMeta(a, t, { ...meta, conflict: { ...meta.conflict, serverVersion: version, server: doc, at: now() } }).ok ? "conflict" : "storage";
      }
      return "skip"; // คำขอค้าง/กำลังทบทวน: ไม่แตะ
    }
    if (meta?.choice) return "skip"; // รอให้การคืนสำเนาจบก่อนเขียนข้อมูลจากคลาวด์
    const localHash = l.doc === null ? null : contentHash(l.doc);
    if (localHash === cloudHash) {
      if (meta && meta.baseVersion === version && meta.syncedHash === cloudHash) return "same";
      return writeMeta(a, t, { ...(meta ?? freshMeta()), baseVersion: version, syncedHash: cloudHash, failure: null }).ok ? "same" : "storage";
    }
    const acceptCloud = () => {
      // เขียนข้อมูลก่อน แล้วจึงสถานะ (สถานะเขียนไม่ได้ = ครั้งหน้าเห็นเนื้อหาเท่ากันแล้วซ่อมเอง)
      const w = writeLocal(a, t, doc);
      if (!w.ok) return "storage" as const;
      return writeMeta(a, t, { ...(meta ?? freshMeta()), baseVersion: version, syncedHash: cloudHash, failure: null }).ok ? ("written" as const) : ("storage" as const);
    };
    if (l.doc === null) return acceptCloud(); // เครื่องยังไม่มีบันทึก
    if (meta && localHash === meta.syncedHash) return version > meta.baseVersion ? acceptCloud() : "skip"; // เครื่องไม่มีงานค้าง → ตามคลาวด์
    if (meta && version <= meta.baseVersion) return "skip"; // คลาวด์ยังไม่ขยับ: งานค้างในเครื่องจะถูกส่งตามปกติ
    // เครื่องมีฉบับที่ต่างและยังไม่ซิงค์ (หรือข้อมูลเดิมก่อนเปิดซิงค์) → เก็บทั้งสองฉบับให้ครูเลือก
    return writeMeta(a, t, { ...(meta ?? freshMeta()), conflict: { serverVersion: version, server: doc, at: now() } }).ok ? "conflict" : "storage";
  }

  /**
   * ครูเลือกฉบับ — ไม่มีค่าเริ่มต้น · ทุกขั้นทำต่อได้หลังล้ม/โหลดหน้าใหม่ และคืน ok เฉพาะเมื่อครบทุกขั้น
   * ใช้ของคลาวด์: (1) จดสำเนางานครู+ฉบับคลาวด์ phase=applying (ยังขัดกัน) → (2) เขียนฉบับคลาวด์ลงเครื่อง →
   *   (3) ซิงค์แล้ว phase=applied · ลองใหม่ที่ phase applying/undoing ใช้สำเนาเดิมเสมอ (ไม่อ่านเครื่องที่อาจเป็นฉบับคลาวด์แล้ว)
   * ใช้ของเครื่อง: ถ้ามีขั้นค้าง คืนสำเนางานครูลงเครื่องก่อน แล้วจึงตั้งให้ส่ง (server ยังตรวจประวัติ)
   */
  function resolve(a: RoomAccess, t: SyncTarget, choice: "keep-local" | "use-server"): Ok {
    if (!guardAccess(a)) return { ok: false, message: "บัญชีไม่ตรง" };
    const m = readMeta(a, t);
    if (!m.ok) return { ok: false, message: m.message };
    const meta = m.value;
    const c = meta?.conflict;
    if (meta?.choice) return { ok: false, message: "จัดการรายการเลือกฉบับที่ค้างก่อน" };
    if (!meta || !c) return { ok: false, message: "ไม่มีรายการที่ต้องทบทวนแล้ว" };
    const pending = meta.localBackup && meta.localBackup.phase !== "applied" ? meta.localBackup : null;
    if (pending) {
      const l = readLocal(a, t);
      if (!l.ok) return { ok: false, message: l.message };
      if (editedMidway(l.doc, pending)) return { ok: false, message: EDITED_DURING_RECOVERY }; // ก่อนเขียนอะไรทั้งสิ้น
    }

    if (choice === "keep-local") {
      if (c.serverVersion === null) return { ok: false, message: "ยังโหลดฉบับคลาวด์ไม่ได้ — โหลดใหม่ก่อนเลือก" };
      if (pending) {
        const w = writeLocal(a, t, pending.doc); // คืนงานครูก่อน (ทำซ้ำได้)
        if (!w.ok) return { ok: false, message: w.message };
      }
      const w = writeMeta(a, t, { ...meta, localBackup: pending ? null : meta.localBackup, conflict: { ...c, resolving: "keep-local" }, failure: null });
      return w.ok ? { ok: true } : { ok: false, message: w.message };
    }

    // use-server
    const server = c.server !== null && c.serverVersion !== null ? { version: c.serverVersion, doc: c.server } : pending?.server ?? null;
    if (!server) return { ok: false, message: "ไม่มีฉบับคลาวด์ให้ใช้" };
    let backup = pending;
    if (!backup) {
      const l = readLocal(a, t);
      if (!l.ok) return { ok: false, message: l.message };
      if (l.doc === null) return { ok: false, message: "ไม่มีฉบับในเครื่องให้สำรอง" };
      backup = { doc: l.doc, at: now(), server, phase: "applying" };
    } else backup = { ...backup, server, phase: "applying" };
    const w1 = writeMeta(a, t, { ...meta, localBackup: backup });
    if (!w1.ok) return { ok: false, message: w1.message };
    const w2 = writeLocal(a, t, server.doc);
    if (!w2.ok) return { ok: false, message: w2.message };
    const w3 = writeMeta(a, t, { ...meta, localBackup: { ...backup, phase: "applied" }, baseVersion: server.version, syncedHash: contentHash(server.doc), conflict: null, failure: null, inflight: null });
    return w3.ok ? { ok: true } : { ok: false, message: w3.message };
  }

  /**
   * ย้อน "ใช้ของคลาวด์": (1) กลับสถานะทบทวนก่อน phase=undoing (ไม่ส่งเอง) → (2) คืนงานครูลงเครื่อง → (3) ลบสำเนา
   * ฉบับคลาวด์ที่เก็บไว้ทบทวน = ฉบับที่ซิงค์ล่าสุดในเครื่อง · มีงานใหม่ที่ยังไม่ซิงค์ = ไม่ย้อน (ไม่ทิ้งงานใหม่)
   */
  function undoUseServer(a: RoomAccess, t: SyncTarget): Ok {
    if (!guardAccess(a)) return { ok: false, message: "บัญชีไม่ตรง" };
    const m = readMeta(a, t);
    if (!m.ok) return { ok: false, message: m.message };
    const meta = m.value;
    const b = meta?.localBackup;
    if (meta?.choice) return { ok: false, message: "จัดการรายการเลือกฉบับที่ค้างก่อน" };
    if (!meta || !b) return { ok: false, message: "ไม่มีฉบับเครื่องที่สำรองไว้" };
    const l = readLocal(a, t);
    if (!l.ok) return { ok: false, message: l.message };
    const cur = l.doc === null ? null : contentHash(l.doc);
    let server = b.server;
    if (b.phase === "applied") {
      if (cur !== meta.syncedHash || l.doc === null) return { ok: false, message: "มีงานใหม่หลังใช้ฉบับคลาวด์ที่ยังไม่ซิงค์ — รอซิงค์ก่อนจึงย้อนกลับได้" };
      server = { version: meta.baseVersion, doc: l.doc };
    } else if (editedMidway(l.doc, b)) {
      return { ok: false, message: EDITED_DURING_RECOVERY };
    }
    const conflict = meta.conflict ?? { serverVersion: server.version, server: server.doc, at: now() };
    const w1 = writeMeta(a, t, { ...meta, conflict, inflight: null, localBackup: { ...b, server, phase: "undoing" } });
    if (!w1.ok) return { ok: false, message: w1.message };
    const w2 = writeLocal(a, t, b.doc);
    if (!w2.ok) return { ok: false, message: w2.message };
    const w3 = writeMeta(a, t, { ...meta, conflict, inflight: null, localBackup: null });
    return w3.ok ? { ok: true } : { ok: false, message: w3.message };
  }

  // ─── 13B: ทางเลือกสามฉบับ + สำเนาที่เก็บไว้ ───
  type ChoiceResult = { ok: true } | { ok: false; code: "busy" | "changed" | "edited" | "cap" | "pending" | "state" | "storage" | "context"; message: string };
  const fail = (code: Exclude<ChoiceResult, { ok: true }>["code"], message: string): ChoiceResult => ({ ok: false, code, message });

  /** เพิ่มสำเนา (เทียบเนื้อหากันซ้ำ) — คืน null เมื่อเกิน KEPT_LIMIT */
  function addKept(existing: KeptCopy[], adds: Array<{ label: KeptCopy["label"]; doc: Doc; cloudVersion?: number }>, alsoSkip: string[]): KeptCopy[] | null {
    const out = [...existing];
    const have = new Set([...existing.map((k) => contentHash(k.doc)), ...alsoSkip]);
    for (const x of adds) {
      const h = contentHash(x.doc);
      if (have.has(h)) continue;
      have.add(h);
      out.push({ id: deps.newId(), label: x.label, doc: x.doc, at: now(), ...(x.cloudVersion !== undefined ? { cloudVersion: x.cloudVersion } : {}) });
    }
    return out.length > KEPT_LIMIT ? null : out;
  }

  function pendingChoiceStatus(ch: Choice, conflict: SyncMeta["conflict"], localHash: string | null) {
    if (localHash !== ch.from && localHash !== contentHash(ch.doc)) return "edited";
    if (ch.cloudVersion !== undefined && conflict && conflict.serverVersion !== ch.cloudVersion) return "changed";
    return "interrupted";
  }

  /** ทำขั้นที่เหลือของ choice ที่จดไว้: (2) เขียนฉบับที่เลือกลงเครื่อง (3) ปิดรายการ — ทำซ้ำได้ */
  function finishChoice(a: RoomAccess, t: SyncTarget, meta: SyncMeta, localDoc: Doc | null): ChoiceResult {
    const ch = meta.choice!;
    const lh = localDoc === null ? null : contentHash(localDoc);
    const target = contentHash(ch.doc);
    const status = pendingChoiceStatus(ch, meta.conflict, lh);
    if (status === "edited") return fail("edited", EDITED_DURING_RECOVERY);
    if (status === "changed") return fail("changed", "คลาวด์มีฉบับใหม่ — กลับไปทบทวนก่อนเลือก");
    if (lh !== target) {
      const w = writeLocal(a, t, ch.doc);
      if (!w.ok) return fail("storage", w.message);
    }
    let next: SyncMeta;
    if (ch.which === "cloud") next = { ...meta, choice: null, baseVersion: ch.cloudVersion!, syncedHash: target, conflict: null, inflight: null, failure: null };
    else if (meta.conflict) next = { ...meta, choice: null, conflict: { ...meta.conflict, resolving: "keep-local" }, failure: null };
    else next = { ...meta, choice: null, failure: null }; // ไม่มีข้อขัดกัน: ฉบับที่คืนจะรอซิงค์ตามปกติ (server ตรวจประวัติ)
    const w = writeMeta(a, t, next);
    return w.ok ? { ok: true } : fail("storage", w.message);
  }

  const sameSeen = (x: SeenCopies, y: SeenCopies) => x.local === y.local && x.original === y.original && x.cloud === y.cloud && x.cloudVersion === y.cloudVersion;
  const locked = async (fn: () => ChoiceResult): Promise<ChoiceResult> => {
    const r = await deps.withLock(`routine-sync:${accountId}`, async () => disposed ? fail("context", "บัญชี/บริบทเปลี่ยนแล้ว — เปิดหน้าใหม่ก่อน") : fn());
    return r.ran ? r.value : fail("busy", "แท็บอื่นกำลังซิงค์หรือทำรายการของบัญชีนี้ — ลองอีกครั้ง");
  };

  /**
   * เลือกฉบับเมื่อการกู้คืนถูกหยุด (recovery = edited): latest = ฉบับในเครื่อง · original = สำเนาก่อนใช้ของคลาวด์ · cloud = ฉบับคลาวด์
   * (1) ตรวจบริบท + ฉบับที่ครูเห็น → จดอีกสองฉบับลง kept + choice · (2) เขียนฉบับที่เลือก · (3) ปิดรายการ
   * cloud = ซิงค์แล้วทันที · latest/original = ส่งต่อยอดฉบับคลาวด์ (server ตรวจประวัติ ไม่ผ่าน = แจ้ง ข้อมูลคงอยู่)
   */
  async function chooseCopy(a: RoomAccess, t: SyncTarget, which: "latest" | "original" | "cloud", seen: SeenCopies): Promise<ChoiceResult> {
    if (!guardAccess(a) || disposed) return fail("context", "บัญชี/บริบทเปลี่ยนแล้ว — เปิดหน้าใหม่ก่อน");
    return locked(() => {
      const m = readMeta(a, t);
      if (!m.ok) return fail("storage", m.message);
      const l = readLocal(a, t);
      if (!l.ok) return fail("storage", l.message);
      const meta = m.value;
      if (meta?.choice) {
        if (meta.choice.which !== which) return fail("pending", "มีรายการเลือกฉบับค้างอยู่ — ทำรายการเดิมต่อก่อน");
        return finishChoice(a, t, meta, l.doc);
      }
      const c = meta?.conflict;
      const lb = meta?.localBackup;
      if (!meta || !c || !lb || lb.phase === "applied" || l.doc === null || !editedMidway(l.doc, lb)) return fail("state", "ไม่มีการกู้คืนที่หยุดไว้ให้เลือก — โหลดสถานะใหม่");
      if (c.server === null || c.serverVersion === null) return fail("state", "ยังไม่มีฉบับคลาวด์ — โหลดใหม่ก่อนเลือก");
      const cur: SeenCopies = { local: contentHash(l.doc), original: contentHash(lb.doc), cloud: contentHash(c.server), cloudVersion: c.serverVersion };
      if (!sameSeen(cur, seen)) return fail("changed", "ข้อมูลเปลี่ยนระหว่างดู — ทบทวนฉบับใหม่อีกครั้ง");
      const copies = { latest: l.doc, original: lb.doc, cloud: c.server };
      const others = (["latest", "original", "cloud"] as const).filter((w) => w !== which).map((w) => ({ label: w, doc: copies[w], ...(w === "cloud" ? { cloudVersion: c.serverVersion! } : {}) }));
      const kept = addKept(meta.kept ?? [], others, [contentHash(copies[which])]);
      if (!kept) return fail("cap", `สำเนาที่เก็บไว้เต็ม (${KEPT_LIMIT}) — ทิ้งสำเนาที่ไม่ใช้ก่อน`);
      const next: SyncMeta = { ...meta, kept, localBackup: null, choice: { which, doc: copies[which], from: cur.local, at: now(), cloudVersion: c.serverVersion } };
      const w = writeMeta(a, t, next);
      if (!w.ok) return fail("storage", w.message);
      return finishChoice(a, t, next, l.doc);
    });
  }

  /** คืนสำเนาที่เก็บไว้ (ใช้ได้ทั้งตอนซิงค์แล้ว/รอซิงค์/ขัดกัน) — ฉบับปัจจุบันถูกเก็บเข้า kept ก่อนเสมอ */
  async function restoreKept(a: RoomAccess, t: SyncTarget, id: string, seen: SeenCopies): Promise<ChoiceResult> {
    if (!guardAccess(a) || disposed) return fail("context", "บัญชี/บริบทเปลี่ยนแล้ว — เปิดหน้าใหม่ก่อน");
    return locked(() => {
      const m = readMeta(a, t);
      if (!m.ok) return fail("storage", m.message);
      const l = readLocal(a, t);
      if (!l.ok) return fail("storage", l.message);
      const meta = m.value;
      if (!meta) return fail("state", "ไม่พบสำเนานี้แล้ว");
      if (meta.choice) {
        if (meta.choice.which !== "kept" || meta.choice.keptId !== id) return fail("pending", "มีรายการเลือกฉบับค้างอยู่ — ทำรายการเดิมต่อก่อน");
        return finishChoice(a, t, meta, l.doc);
      }
      if (meta.localBackup && meta.localBackup.phase !== "applied") return fail("state", "มีการกู้คืนที่หยุดไว้ — เลือกฉบับในแผงทบทวนก่อน");
      const entry = (meta.kept ?? []).find((k) => k.id === id);
      if (!entry) return fail("state", "ไม่พบสำเนานี้แล้ว");
      const lh = l.doc === null ? null : contentHash(l.doc);
      const current = stateOf(a, t);
      if ("error" in current) return fail("storage", current.error);
      if (!sameSeen(current.seen, seen)) return fail("changed", "ข้อมูลเปลี่ยนระหว่างดู — ทบทวนใหม่อีกครั้ง");
      if (lh === contentHash(entry.doc)) return { ok: true };
      const kept = addKept(meta.kept ?? [], l.doc ? [{ label: "latest", doc: l.doc }] : [], []);
      if (!kept) return fail("cap", `สำเนาที่เก็บไว้เต็ม (${KEPT_LIMIT}) — ทิ้งสำเนาที่ไม่ใช้ก่อน`);
      const next: SyncMeta = {
        ...meta,
        kept,
        choice: { which: "kept", keptId: id, doc: entry.doc, from: lh, at: now(), cloudVersion: meta.conflict?.serverVersion ?? undefined },
      };
      const w = writeMeta(a, t, next);
      if (!w.ok) return fail("storage", w.message);
      return finishChoice(a, t, next, l.doc);
    });
  }

  /** กลับไปทบทวนโดยเก็บฉบับของรายการที่ค้างและปล่อยฉบับในเครื่องไว้ตามเดิม */
  async function cancelChoice(a: RoomAccess, t: SyncTarget, at: string, seen: SeenCopies): Promise<ChoiceResult> {
    if (!guardAccess(a) || disposed) return fail("context", "บัญชี/บริบทเปลี่ยนแล้ว — เปิดหน้าใหม่ก่อน");
    return locked(() => {
      const m = readMeta(a, t);
      if (!m.ok) return fail("storage", m.message);
      const meta = m.value;
      const ch = meta?.choice;
      if (!meta || !ch || ch.at !== at) return fail("changed", "รายการเปลี่ยนแล้ว — ทบทวนใหม่อีกครั้ง");
      const current = stateOf(a, t);
      if ("error" in current) return fail("storage", current.error);
      if (!sameSeen(current.seen, seen)) return fail("changed", "ข้อมูลเปลี่ยนระหว่างดู — ทบทวนใหม่อีกครั้ง");
      const kept = addKept(meta.kept ?? [], [{
        label: ch.which === "kept" ? "original" : ch.which,
        doc: ch.doc,
        cloudVersion: ch.which === "cloud" ? ch.cloudVersion : undefined,
      }], current.seen.local === null ? [] : [current.seen.local]);
      if (!kept) return fail("cap", `สำเนาที่เก็บไว้เต็ม (${KEPT_LIMIT}) — ทิ้งสำเนาที่ไม่ใช้ก่อน`);
      const conflict = meta.conflict ? { ...meta.conflict, resolving: undefined } : null;
      const w = writeMeta(a, t, { ...meta, kept, choice: null, conflict });
      return w.ok ? { ok: true } : fail("storage", w.message);
    });
  }

  /** ทิ้งสำเนา — มาจากปุ่มที่ครูยืนยันเท่านั้น */
  async function discardKept(a: RoomAccess, t: SyncTarget, id: string): Promise<ChoiceResult> {
    if (!guardAccess(a) || disposed) return fail("context", "บัญชี/บริบทเปลี่ยนแล้ว — เปิดหน้าใหม่ก่อน");
    return locked(() => {
      const m = readMeta(a, t);
      if (!m.ok) return fail("storage", m.message);
      const meta = m.value;
      if (!meta || !(meta.kept ?? []).some((k) => k.id === id)) return fail("state", "ไม่พบสำเนานี้แล้ว");
      if (meta.choice?.keptId === id) return fail("pending", "สำเนานี้กำลังถูกคืน — ทำรายการเดิมต่อก่อน");
      const w = writeMeta(a, t, { ...meta, kept: (meta.kept ?? []).filter((k) => k.id !== id) });
      return w.ok ? { ok: true } : fail("storage", w.message);
    });
  }

  /** แผนนำข้อมูลเดิมในเครื่องขึ้นคลาวด์ (ดูอย่างเดียว ไม่เขียน) */
  async function uploadPlan(a: RoomAccess): Promise<{ ok: true; items: Array<{ target: SyncTarget; action: "upload" | "same" | "review"; cloudVersion: number }> } | { ok: false; message: string }> {
    const e = enroll(a);
    if (!e.ok) return { ok: false, message: e.message };
    const targets: SyncTarget[] = e.enrolled.localOnlyDates.map((date) => ({ kind: "day" as const, date }));
    if (e.enrolled.localOnlyActivities) targets.push({ kind: "activities" });
    const waiting = targets.filter((t) => {
      const st = stateOf(a, t);
      return !("error" in st) && st.status === "local";
    });
    if (!waiting.length) return { ok: true, items: [] };
    const dates = waiting.flatMap((t) => (t.kind === "day" ? [t.date] : [])).sort();
    const cloudDays = new Map<string, { version: number; doc: Doc }>();
    let cloudActs: { version: number; doc: Doc } | null = null;
    const ranges: Array<[string, string]> = dates.length ? chunkDates(dates) : [["2000-01-01", "2000-01-01"]];
    for (const [f, to] of ranges) {
      if ((await deps.verifySession()) !== accountId) return { ok: false, message: "ต้องเข้าสู่ระบบบัญชีเดิมก่อน" };
      const r = await deps.adapter.loadRange(a.roomId, f, to);
      if (!r.ok) return { ok: false, message: r.message };
      for (const d of r.value.days) cloudDays.set(d.date, { version: d.version, doc: d.doc });
      if (r.value.activities) cloudActs = { version: r.value.activities.version, doc: r.value.activities.activities };
    }
    const items = waiting.map((t) => {
      const l = readLocal(a, t);
      const c = t.kind === "day" ? cloudDays.get(t.date) : cloudActs;
      if (!c) return { target: t, action: "upload" as const, cloudVersion: 0 };
      return { target: t, action: l.ok && l.doc && contentHash(l.doc) === contentHash(c.doc) ? ("same" as const) : ("review" as const), cloudVersion: c.version, cloudDoc: c.doc };
    });
    return { ok: true, items: items.map(({ target, action, cloudVersion }) => ({ target, action, cloudVersion })) };
  }

  /** ครูยืนยันรายการที่เลือกจากแผน: upload → รอซิงค์ · same → ซิงค์แล้ว · review → เก็บทั้งสองฉบับ */
  async function applyUploadChoice(a: RoomAccess, chosen: SyncTarget[]): Promise<{ ok: true; queued: number } | { ok: false; message: string }> {
    const plan = await uploadPlan(a);
    if (!plan.ok) return plan;
    const key = (t: SyncTarget) => (t.kind === "day" ? t.date : "activities");
    const want = new Set(chosen.map(key));
    let queued = 0;
    for (const it of plan.items) {
      if (!want.has(key(it.target))) continue;
      const l = readLocal(a, it.target);
      if (!l.ok || l.doc === null) continue;
      let meta: SyncMeta = { ...freshMeta(), optIn: true };
      if (it.action === "same") meta = { ...meta, baseVersion: it.cloudVersion, syncedHash: contentHash(l.doc) };
      if (it.action === "review") {
        const p = await deps.adapter.loadRange(a.roomId, it.target.kind === "day" ? it.target.date : "2000-01-01", it.target.kind === "day" ? it.target.date : "2000-01-01");
        if (!p.ok) return { ok: false, message: p.message };
        const server = it.target.kind === "day" ? p.value.days[0]?.doc ?? null : p.value.activities?.activities ?? null;
        meta = { ...meta, conflict: { serverVersion: it.cloudVersion, server, at: now() } };
      }
      const w = writeMeta(a, it.target, meta);
      if (!w.ok) return { ok: false, message: w.message };
      if (it.action === "upload") queued++;
    }
    return { ok: true, queued };
  }

  return {
    accountId,
    enroll,
    stateOf,
    flush,
    pull,
    resolve,
    undoUseServer,
    uploadPlan,
    applyUploadChoice,
    chooseCopy,
    restoreKept,
    cancelChoice,
    discardKept,
    /** สลับบัญชี/ออกจากระบบ: คำตอบที่ยังค้างจะไม่บันทึกความล้มเหลวลงบริบทเดิม */
    dispose: () => {
      disposed = true;
    },
    get disposed() {
      return disposed;
    },
  };
}
export type RoutineSyncEngine = ReturnType<typeof createRoutineSyncEngine>;

function chunkDates(sorted: string[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let start = sorted[0];
  let prev = sorted[0];
  const days = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
  for (const d of sorted.slice(1)) {
    if (days(start, d) > 60) {
      out.push([start, prev]);
      start = d;
    }
    prev = d;
  }
  out.push([start, prev]);
  return out.filter(([f, t]) => isThaiDate(f) && isThaiDate(t));
}

/** ข้อมูลคีย์บัญชี (ใช้ในเทสต์/ดีบัก) */
export const routineSyncKeys = { metaName, enrolledName, accountKey };
