// 📌 หน้าที่: สัญญาการซิงค์บันทึกประจำวัน (SYSTEM-12A / R7A) — ฟังก์ชันล้วน ยังไม่เชื่อม UI/เครือข่าย
// - สถานะ: บันทึกในเครื่อง / รอซิงค์ / ซิงค์แล้ว / ล้มเหลว / ขัดกัน · "ซิงค์แล้ว" ได้จากคำตอบ server ที่ตรงคำขอเท่านั้น
// - ทุกรายการผูก บัญชี+ห้อง+วัน(หรือกิจกรรม) · คำตอบของบัญชีอื่น/คำขอเก่า = ไม่เปลี่ยนอะไร
// - ขัดกัน = เก็บทั้งฉบับเครื่องและฉบับคลาวด์ ให้ครูเลือก ไม่ทับอัตโนมัติ
// - ข้อมูลเดิมในเครื่องไม่อัปโหลดเอง: วางแผน (ดูตัวอย่าง) → ครูเลือก → ส่ง · ไม่ลบฉบับในเครื่อง
// - server contract: supabase/migrations/20261107120000_routine_check_cloud.sql (routine_save_days / routine_save_activities)

export type SyncStatus = "local" | "pending" | "synced" | "failed" | "conflict";
export const SYNC_LABEL: Record<SyncStatus, string> = {
  local: "บันทึกในเครื่อง (ยังไม่ส่งขึ้นคลาวด์)",
  pending: "รอซิงค์",
  synced: "ซิงค์แล้ว",
  failed: "ซิงค์ไม่สำเร็จ",
  conflict: "ข้อมูลในเครื่องกับคลาวด์ต่างกัน — รอครูทบทวน",
};

export type SyncTarget = { accountId: string; roomId: string; entity: "day"; date: string } | { accountId: string; roomId: string; entity: "activities" };
export type FailReason = "network" | "session" | "forbidden" | "invalid" | "history";

export interface SyncEntry<T = unknown> {
  target: SyncTarget;
  status: SyncStatus;
  /** ฉบับในเครื่องล่าสุด (แหล่งที่ UI อ่าน) */
  local: T;
  /** version ของคลาวด์ที่ฉบับในเครื่องต่อยอดมา (0 = ยังไม่เคยมีบนคลาวด์) */
  baseVersion: number;
  /** คำขอที่ส่ง/รอส่ง — คำตอบต้องตรง mutationId นี้ */
  mutationId: string | null;
  failure?: { reason: FailReason; retryable: boolean };
  conflict?: { serverVersion: number; server: T | null };
  /** ฉบับที่ถูกแทนตอนครูเลือก "ใช้ฉบับคลาวด์" — ย้อนกลับได้ */
  replacedLocal?: T;
}

export type ServerReply<T = unknown> =
  | { kind: "saved"; version: number }
  | { kind: "duplicate"; version: number }
  | { kind: "conflict"; serverVersion: number; server: T | null }
  | { kind: "error"; reason: FailReason };

export const targetKey = (t: SyncTarget) => `${t.accountId}|${t.roomId}|${t.entity}|${t.entity === "day" ? t.date : "-"}`;

/** ข้อมูลเดิม/ข้อมูลก่อนเปิดคลาวด์: สถานะ "บันทึกในเครื่อง" ไม่ถูกส่งเอง */
export function localOnly<T>(target: SyncTarget, local: T): SyncEntry<T> {
  return { target, status: "local", local, baseVersion: 0, mutationId: null };
}

/** ครูแก้ในเครื่อง → รอซิงค์ด้วย mutation ใหม่ (ระหว่างขัดกัน: เก็บค่าในเครื่อง ไม่ส่งจนกว่าจะทบทวน) */
export function recordLocalChange<T>(e: SyncEntry<T>, local: T, newMutationId: string): SyncEntry<T> {
  if (e.status === "conflict") return { ...e, local };
  if (e.status === "local") return { ...e, local }; // ยังไม่เลือกส่งขึ้นคลาวด์
  return { ...e, local, status: "pending", mutationId: newMutationId, failure: undefined };
}

/** เลือกส่งรายการ "บันทึกในเครื่อง" ขึ้นคลาวด์ (หลังดูตัวอย่างและยืนยัน) */
export function optInUpload<T>(e: SyncEntry<T>, newMutationId: string): SyncEntry<T> {
  return e.status === "local" ? { ...e, status: "pending", mutationId: newMutationId } : e;
}

export type Session = { userId: string | null; verifiedAt: number | null };

/** ส่งได้เมื่อ session ปัจจุบัน (ตรวจใหม่ ไม่ใช่ค่าที่จำไว้) เป็นบัญชีเดียวกับรายการ และสถานะส่งได้ */
export function canSend(e: SyncEntry, session: Session, now: number, maxAgeMs = 60_000): boolean {
  if (!session.userId || session.verifiedAt === null || now - session.verifiedAt > maxAgeMs) return false;
  if (session.userId !== e.target.accountId || !e.mutationId) return false;
  return e.status === "pending" || (e.status === "failed" && !!e.failure?.retryable);
}

/**
 * ใช้คำตอบ server กับรายการ — คืนรายการเดิม (ตัวเดิม) เมื่อคำตอบไม่ใช่ของรายการนี้:
 * บัญชีที่ตอบ ≠ บัญชีของรายการ, บัญชีที่ใช้งานอยู่ตอนนี้ ≠ บัญชีของรายการ, หรือ mutationId ไม่ตรง (คำขอเก่า/ถูกแทนแล้ว)
 */
export function applyReply<T>(e: SyncEntry<T>, reply: { accountId: string; mutationId: string; result: ServerReply<T> }, activeAccountId: string | null): SyncEntry<T> {
  if (reply.accountId !== e.target.accountId || activeAccountId !== e.target.accountId) return e;
  if (!e.mutationId || reply.mutationId !== e.mutationId) return e;
  if (e.status !== "pending" && e.status !== "failed") return e;
  const r = reply.result;
  switch (r.kind) {
    case "saved":
    case "duplicate":
      return { ...e, status: "synced", baseVersion: r.version, mutationId: null, failure: undefined, conflict: undefined };
    case "conflict":
      return { ...e, status: "conflict", conflict: { serverVersion: r.serverVersion, server: r.server }, failure: undefined };
    case "error":
      // network = ลองใหม่ได้ (mutation เดิม → server กันซ้ำ) · session = รอเข้าสู่ระบบบัญชีเดิม · forbidden/invalid/history = ไม่ลองซ้ำ
      return { ...e, status: "failed", failure: { reason: r.reason, retryable: r.reason === "network" || r.reason === "session" } };
  }
}

/** ครูทบทวนข้อขัดกัน — ต้องเลือกเอง ไม่มีค่าเริ่มต้น */
export function resolveConflict<T>(e: SyncEntry<T>, choice: "keep-local" | "use-server", newMutationId: string): SyncEntry<T> {
  if (e.status !== "conflict" || !e.conflict) return e;
  const { serverVersion, server } = e.conflict;
  if (choice === "keep-local") {
    // ส่งฉบับในเครื่องต่อยอดจาก version คลาวด์ล่าสุด (server ยังตรวจประวัติ: รอบที่ยืนยันแล้วหายไม่ได้)
    return { ...e, status: "pending", baseVersion: serverVersion, mutationId: newMutationId, conflict: undefined };
  }
  if (server === null) return e; // ไม่มีฉบับคลาวด์ให้ใช้
  return { ...e, status: "synced", local: server, baseVersion: serverVersion, mutationId: null, conflict: undefined, replacedLocal: e.local };
}

/** ย้อน "ใช้ฉบับคลาวด์": คืนฉบับในเครื่องเดิมเป็นร่างรอซิงค์ (ไม่ทับคลาวด์จนกว่าจะส่งและผ่าน version) */
export function undoUseServer<T>(e: SyncEntry<T>, newMutationId: string): SyncEntry<T> {
  if (e.replacedLocal === undefined) return e;
  return { ...e, status: "pending", local: e.replacedLocal, replacedLocal: undefined, mutationId: newMutationId };
}

/** เปลี่ยนบัญชี: เก็บเฉพาะรายการของบัญชีใหม่ — ของบัญชีเดิมไม่ถูกส่ง/ไม่ถูกลบ (อยู่ใน storage ของบัญชีนั้น) */
export function queueFor<T>(entries: SyncEntry<T>[], activeAccountId: string | null): SyncEntry<T>[] {
  return activeAccountId ? entries.filter((e) => e.target.accountId === activeAccountId) : [];
}

/** ดูตัวอย่างการอัปโหลดข้อมูลเดิมในเครื่อง: ไม่มีบนคลาวด์ = ส่งได้ · เหมือนกัน = ข้าม · ต่างกัน = ต้องทบทวน (ไม่ทับ) */
export type UploadPlanItem = { date: string; action: "upload" | "same" | "review"; cloudVersion: number };
export function planLocalUpload(local: Array<{ date: string; doc: unknown }>, cloud: Map<string, { version: number; doc: unknown }>): UploadPlanItem[] {
  return local
    .map(({ date, doc }) => {
      const c = cloud.get(date);
      if (!c) return { date, action: "upload" as const, cloudVersion: 0 };
      return { date, action: stableJson(c.doc) === stableJson(doc) ? ("same" as const) : ("review" as const), cloudVersion: c.version };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** JSON เรียง key คงที่ — เทียบเนื้อหาโดยไม่สนลำดับ key */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as Record<string, unknown>)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v);
}
