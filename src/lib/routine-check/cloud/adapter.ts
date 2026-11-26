// 📌 หน้าที่: ต่อคลาวด์ของบันทึกประจำวัน (SYSTEM-13) — เรียก RPC เดิมผ่าน Supabase client ของผู้ใช้ที่ล็อกอิน
// - routine_save_days (ส่งทีละวัน) / routine_save_activities / routine_load_range — ตรวจรูปแบบคำตอบทุกครั้ง
// - คืนผลตาม contract: saved / duplicate / conflict (+ฉบับคลาวด์) / error(reason)
// - HTTP 409 (PT409: routine_conflict_race / routine_version) = อ่านฉบับล่าสุดแล้วคืน conflict ให้ครูทบทวน
//   ไม่ retry วน ไม่แปลงเป็น network error · อ่านฉบับล่าสุดไม่สำเร็จ = conflict ที่ต้องโหลดฉบับคลาวด์ใหม่
// - คำตอบผิดรูป = error "invalid-cloud" (ไม่เขียนอะไรลงเครื่อง)
import { isActivity, isCheckDay, type CheckDay, type RoutineActivity } from "@/lib/routine-check/domain";
import type { FailReason } from "@/lib/routine-check/sync-contract";

export type CloudFailReason = FailReason | "invalid-cloud";
export type CloudReply<T> =
  | { kind: "saved" | "duplicate"; version: number }
  | { kind: "conflict"; serverVersion: number | null; server: T | null }
  | { kind: "error"; reason: CloudFailReason; message: string };

type RpcError = { code?: string; message?: string; details?: string; hint?: string } | null;
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcError; status?: number }>;
}

export type CloudDay = { date: string; version: number; doc: CheckDay };
export type CloudRange = { activities: { version: number; activities: RoutineActivity[] } | null; days: CloudDay[] };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isVersion = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isActivityList = (v: unknown): v is RoutineActivity[] => Array.isArray(v) && v.every(isActivity) && new Set(v.map((a: RoutineActivity) => a.id)).size === v.length;

/** จัดประเภทความล้มเหลว — 409 = "race" (ผู้เรียกต้องอ่านฉบับล่าสุด) */
export function classifyRpcError(error: RpcError, status: number | undefined): CloudFailReason | "race" {
  const text = `${error?.code ?? ""} ${error?.message ?? ""}`;
  if (status === 409 || error?.code === "PT409" || /routine_conflict_race|routine_version/.test(text)) return "race";
  if (/routine_unauthenticated|JWT|PGRST30[0-9]/.test(text) || error?.code === "28000" || status === 401) return "session";
  if (/routine_forbidden/.test(text) || error?.code === "42501" || status === 403) return "forbidden";
  if (/routine_history/.test(text) || error?.code === "23514") return "history";
  if (/routine_invalid|routine_mutation_reused/.test(text) || error?.code === "22023" || error?.code === "23505") return "invalid";
  if (status === undefined || status === 0 || status === 408 || status === 429 || status >= 500 || /fetch|network|timeout|Failed to/i.test(text)) return "network";
  return "invalid";
}

const errorReply = <T,>(reason: CloudFailReason, message: string): CloudReply<T> => ({ kind: "error", reason, message });

async function call(client: RpcClient, fn: string, args: Record<string, unknown>) {
  try {
    const { data, error, status } = await client.rpc(fn, args);
    return { data, error, status };
  } catch (e) {
    return { data: null, error: { message: String((e as Error)?.message ?? e) }, status: 0 };
  }
}

export function createRoutineCloudAdapter(client: RpcClient) {
  /** ฉบับคลาวด์ของวันเดียว (null = ยังไม่มีบนคลาวด์) — ผิดรูป/ล้มเหลว = error */
  async function loadRange(roomId: string, from: string, to: string): Promise<{ ok: true; value: CloudRange } | { ok: false; reason: CloudFailReason; message: string }> {
    const r = await call(client, "routine_load_range", { p_classroom_id: roomId, p_from: from, p_to: to });
    if (r.error || r.status === 0) {
      const c = classifyRpcError(r.error, r.status);
      return { ok: false, reason: c === "race" ? "network" : c, message: r.error?.message ?? "โหลดข้อมูลคลาวด์ไม่สำเร็จ" };
    }
    const d = r.data;
    if (!isObj(d) || !Array.isArray(d.days)) return { ok: false, reason: "invalid-cloud", message: "ข้อมูลคลาวด์ผิดรูป" };
    const days: CloudDay[] = [];
    for (const x of d.days) {
      if (!isObj(x) || typeof x.date !== "string" || !isVersion(x.version) || x.version < 1 || !isCheckDay(x.doc) || x.doc.roomId !== roomId || x.doc.date !== x.date || x.date < from || x.date > to) {
        return { ok: false, reason: "invalid-cloud", message: "ข้อมูลวันจากคลาวด์ผิดรูป จึงไม่นำเข้าเครื่อง" };
      }
      days.push({ date: x.date, version: x.version, doc: x.doc });
    }
    let activities: CloudRange["activities"] = null;
    if (d.activities !== null && d.activities !== undefined) {
      const a = d.activities;
      if (!isObj(a) || !isVersion(a.version) || a.version < 1 || !isActivityList(a.activities)) return { ok: false, reason: "invalid-cloud", message: "ข้อมูลกิจกรรมจากคลาวด์ผิดรูป" };
      activities = { version: a.version, activities: a.activities };
    }
    return { ok: true, value: { activities, days } };
  }

  async function latestDay(roomId: string, date: string): Promise<CloudReply<CheckDay>> {
    const l = await loadRange(roomId, date, date);
    if (!l.ok) return l.reason === "invalid-cloud" ? errorReply(l.reason, l.message) : { kind: "conflict", serverVersion: null, server: null };
    const day = l.value.days[0];
    return { kind: "conflict", serverVersion: day?.version ?? 0, server: day?.doc ?? null };
  }

  async function saveDay(roomId: string, item: { expectedVersion: number; doc: CheckDay; mutationId: string }): Promise<CloudReply<CheckDay>> {
    if (!isCheckDay(item?.doc) || item.doc.roomId !== roomId || !isVersion(item.expectedVersion) || typeof item.mutationId !== "string") {
      return errorReply("invalid", "ข้อมูลที่จะส่งไม่ถูกต้อง จึงไม่ส่ง"); // ไม่ส่งอะไรออกเครือข่าย
    }
    const date = item.doc.date;
    const r = await call(client, "routine_save_days", {
      p_classroom_id: roomId,
      p_items: [{ date, expectedVersion: item.expectedVersion, doc: item.doc, mutationId: item.mutationId }],
    });
    if (r.error || r.status === 0) {
      const c = classifyRpcError(r.error, r.status);
      if (c === "race") return latestDay(roomId, date);
      return errorReply(c, r.error?.message ?? "ส่งข้อมูลไม่สำเร็จ");
    }
    const d = r.data;
    if (!isObj(d) || !Array.isArray(d.items) || d.items.length !== 1 || !isObj(d.items[0])) return errorReply("invalid-cloud", "คำตอบจากคลาวด์ผิดรูป");
    const it = d.items[0];
    if (it.date !== date) return errorReply("invalid-cloud", "คำตอบจากคลาวด์ไม่ใช่ของวันนี้");
    if (d.status === "saved" && (it.result === "saved" || it.result === "duplicate") && isVersion(it.version) && it.version >= 1) {
      return { kind: it.result, version: it.version };
    }
    if (d.status === "conflict" && isVersion(it.serverVersion)) {
      if (it.serverDoc === null || it.serverDoc === undefined) return { kind: "conflict", serverVersion: it.serverVersion, server: null };
      if (!isCheckDay(it.serverDoc) || it.serverDoc.roomId !== roomId || it.serverDoc.date !== date) return errorReply("invalid-cloud", "ฉบับคลาวด์ผิดรูป");
      return { kind: "conflict", serverVersion: it.serverVersion, server: it.serverDoc };
    }
    return errorReply("invalid-cloud", "คำตอบจากคลาวด์ผิดรูป");
  }

  async function saveActivities(roomId: string, item: { expectedVersion: number; activities: RoutineActivity[]; mutationId: string }): Promise<CloudReply<RoutineActivity[]>> {
    if (!isActivityList(item?.activities) || !isVersion(item.expectedVersion) || typeof item.mutationId !== "string") {
      return errorReply("invalid", "ข้อมูลกิจกรรมที่จะส่งไม่ถูกต้อง จึงไม่ส่ง");
    }
    const r = await call(client, "routine_save_activities", {
      p_classroom_id: roomId,
      p_expected_version: item.expectedVersion,
      p_activities: item.activities,
      p_mutation_id: item.mutationId,
    });
    const latest = async (): Promise<CloudReply<RoutineActivity[]>> => {
      const l = await loadRange(roomId, "2000-01-01", "2000-01-01");
      if (!l.ok) return l.reason === "invalid-cloud" ? errorReply(l.reason, l.message) : { kind: "conflict", serverVersion: null, server: null };
      return { kind: "conflict", serverVersion: l.value.activities?.version ?? 0, server: l.value.activities?.activities ?? null };
    };
    if (r.error || r.status === 0) {
      const c = classifyRpcError(r.error, r.status);
      if (c === "race") return latest();
      return errorReply(c, r.error?.message ?? "ส่งข้อมูลกิจกรรมไม่สำเร็จ");
    }
    const d = r.data;
    if (!isObj(d)) return errorReply("invalid-cloud", "คำตอบจากคลาวด์ผิดรูป");
    if (d.status === "saved" && (d.result === "saved" || d.result === "duplicate") && isVersion(d.version) && d.version >= 1) return { kind: d.result, version: d.version };
    if (d.status === "conflict" && isVersion(d.serverVersion)) {
      if (d.serverActivities === null || d.serverActivities === undefined) return { kind: "conflict", serverVersion: d.serverVersion, server: null };
      if (!isActivityList(d.serverActivities)) return errorReply("invalid-cloud", "ฉบับคลาวด์ผิดรูป");
      return { kind: "conflict", serverVersion: d.serverVersion, server: d.serverActivities };
    }
    return errorReply("invalid-cloud", "คำตอบจากคลาวด์ผิดรูป");
  }

  return { saveDay, saveActivities, loadRange };
}
export type RoutineCloudAdapter = ReturnType<typeof createRoutineCloudAdapter>;
