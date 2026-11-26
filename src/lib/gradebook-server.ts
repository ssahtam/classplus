// 📌 หน้าที่: ส่วนฐานข้อมูลของ /api/gradebook (SYSTEM-6A) — แยกจาก route เพื่อทดสอบกับ Supabase stub ได้
// - GET: อ่าน assignments + student_scores ครบทุกหน้า (fetchAllPages, ORDER BY id, ตัวกรองห้อง/ชิ้นงานทุกหน้า)
//   หน้าใดล้ม/count เปลี่ยน/ไม่ครบ/รูปแบบผิด → error ทั้งชุด ไม่คืนผลบางส่วน
// - POST: ชิ้นงาน UUID ต้องตรวจกับข้อมูลฝั่ง server ก่อนเขียนใดๆ
//   · อยู่ในห้องนี้ (อ่านจาก DB ครบทุกหน้า) = งานเดิม → UPDATE เฉพาะแถวที่ id + classroom_id ตรง
//   · ไม่อยู่ในห้องนี้ / อยู่ในหน่วยความจำห้องอื่นของบัญชีนี้ → ปฏิเสธก่อน mutation และก่อนเขียนหน่วยความจำ
//     (client ไม่สร้าง UUID เอง — งานใหม่ใช้รหัส a_<เวลา> และอยู่ในหน่วยความจำเท่านั้น จึงไม่มีการ INSERT/UPSERT ด้วยรหัสจาก client)
//   · ตรวจ DB ไม่สำเร็จ → error ไม่ใช้หน่วยความจำกลบ
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import {
  ROOM_ID_REGEX,
  type ClassGradebookData,
  type GradebookAssignmentRecord,
  type GradebookScoreMap,
} from "@/lib/gradebook-access";

type Client = Pick<SupabaseClient, "from">;
type Row = Record<string, unknown>;

const rowId = (row: Row) => String(row?.id ?? "");
const isObject = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);

export type DbGradebookRead =
  | { ok: true; assignments: GradebookAssignmentRecord[]; scores: GradebookScoreMap }
  | { ok: false; message: string };

/** ชิ้นงาน + คะแนนของห้อง (ตรวจเจ้าของห้องแล้ว) ครบทุกหน้า */
export async function readDbGradebook(client: Client, classId: string, pageSize?: number): Promise<DbGradebookRead> {
  const assignmentPages = await fetchAllPages<Row>(
    (from, to) =>
      client
        .from("assignments")
        .select("id, classroom_id, title, category, max_score, weight", { count: "exact" })
        .eq("classroom_id", classId)
        .order("id", { ascending: true })
        .range(from, to),
    { keyOf: rowId, pageSize }
  );
  if (!assignmentPages.ok) return { ok: false, message: "อ่านชิ้นงานจากฐานข้อมูลไม่ครบ/ไม่สำเร็จ" };
  const assignments: GradebookAssignmentRecord[] = [];
  for (const a of assignmentPages.rows) {
    if (!isObject(a) || typeof a.id !== "string" || String(a.classroom_id) !== classId) {
      return { ok: false, message: "โครงสร้างชิ้นงานจากฐานข้อมูลไม่ถูกต้อง" };
    }
    assignments.push({
      id: a.id,
      title: String(a.title || "งาน"),
      category: String(a.category || "homework"),
      maxScore: Number(a.max_score) || 10,
      weight: Number(a.weight) || 10,
    });
  }
  if (assignments.length === 0) return { ok: true, assignments, scores: {} };

  const ids = assignments.map((a) => a.id);
  const idSet = new Set(ids);
  const scorePages = await fetchAllPages<Row>(
    (from, to) =>
      client
        .from("student_scores")
        .select("id, assignment_id, student_id, score", { count: "exact" })
        .in("assignment_id", ids)
        .order("id", { ascending: true })
        .range(from, to),
    { keyOf: rowId, pageSize }
  );
  if (!scorePages.ok) return { ok: false, message: "อ่านคะแนนจากฐานข้อมูลไม่ครบ/ไม่สำเร็จ" };
  const scores: GradebookScoreMap = {};
  for (const row of scorePages.rows) {
    const aid = String(row?.assignment_id ?? "");
    const sid = String(row?.student_id ?? "");
    const raw = row?.score;
    const value = raw === null || raw === undefined ? null : Number(raw);
    if (!idSet.has(aid) || !sid || (value !== null && !Number.isFinite(value))) {
      return { ok: false, message: "โครงสร้างคะแนนจากฐานข้อมูลไม่ถูกต้อง" };
    }
    scores[sid] = { ...(scores[sid] || {}), [aid]: value };
  }
  return { ok: true, assignments, scores };
}

export type AssignmentWritePlan =
  | { ok: true; existing: GradebookAssignmentRecord[] }
  | { ok: false; status: "invalid" | "error"; message: string; invalidAssignmentIds?: string[] };

const FOREIGN_MESSAGE = "มีชิ้นงานที่ไม่ใช่ของห้องนี้อยู่ในข้อมูลที่ส่งมา จึงไม่บันทึก";

/**
 * แยกงานเดิมของห้องจากข้อมูลฝั่ง server (อ่านอย่างเดียว ไม่เชื่อรายการที่ client ส่งมา)
 * otherRoomMemoryIds = UUID ที่อยู่ในหน่วยความจำห้องอื่นของบัญชีนี้
 */
export async function planAssignmentWrites(
  client: Client,
  classId: string,
  assignments: GradebookAssignmentRecord[],
  otherRoomMemoryIds: Set<string>,
  pageSize?: number
): Promise<AssignmentWritePlan> {
  const uuidAssignments = assignments.filter((a) => ROOM_ID_REGEX.test(a.id));
  if (uuidAssignments.length === 0) return { ok: true, existing: [] };

  const inMemoryElsewhere = uuidAssignments.filter((a) => otherRoomMemoryIds.has(a.id)).map((a) => a.id);
  if (inMemoryElsewhere.length) {
    return { ok: false, status: "invalid", message: FOREIGN_MESSAGE, invalidAssignmentIds: inMemoryElsewhere };
  }

  const roomRows = await fetchAllPages<Row>(
    (from, to) =>
      client
        .from("assignments")
        .select("id, classroom_id", { count: "exact" })
        .eq("classroom_id", classId)
        .order("id", { ascending: true })
        .range(from, to),
    { keyOf: rowId, pageSize }
  );
  if (!roomRows.ok) return { ok: false, status: "error", message: "ตรวจชิ้นงานของห้องกับฐานข้อมูลไม่สำเร็จ" };
  const inRoom = new Set(roomRows.rows.filter((r) => String(r.classroom_id) === classId).map(rowId));

  // UUID ที่ไม่อยู่ในห้องนี้: อาจเป็นงานของห้อง/บัญชีอื่นที่ RLS ซ่อนไว้ → ปฏิเสธเสมอ (ไม่ INSERT/UPSERT ด้วยรหัสจาก client)
  const foreign = uuidAssignments.filter((a) => !inRoom.has(a.id)).map((a) => a.id);
  if (foreign.length) return { ok: false, status: "invalid", message: FOREIGN_MESSAGE, invalidAssignmentIds: foreign };
  return { ok: true, existing: uuidAssignments };
}

/** UPDATE งานเดิมที่ตรวจแล้ว เฉพาะแถวที่ id + classroom_id ของห้องนี้ตรงกัน */
export async function applyAssignmentWrites(
  client: Client,
  classId: string,
  plan: { existing: GradebookAssignmentRecord[] }
): Promise<"skipped" | "saved" | "failed"> {
  if (plan.existing.length === 0) return "skipped";
  let failed = false;
  for (const a of plan.existing) {
    const { error } = await client
      .from("assignments")
      .update({ title: a.title, category: a.category, max_score: a.maxScore, weight: a.weight })
      .eq("id", a.id)
      .eq("classroom_id", classId);
    if (error) failed = true;
  }
  return failed ? "failed" : "saved";
}

/** UUID ชิ้นงานในหน่วยความจำห้องอื่นของบัญชีเดียวกัน */
export function uuidsInOtherRoomMemory(store: Map<string, ClassGradebookData>, userId: string, classId: string): Set<string> {
  const out = new Set<string>();
  const prefix = `${userId}::`;
  for (const [key, record] of store) {
    if (!key.startsWith(prefix) || key === `${prefix}${classId}`) continue;
    for (const a of record.assignments) if (ROOM_ID_REGEX.test(a.id)) out.add(a.id);
  }
  return out;
}
