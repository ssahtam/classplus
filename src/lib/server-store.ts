// 📌 หน้าที่: เก็บข้อมูล server แบบถาวรใน Supabase (migration 20261120130000_app_server_stores.sql)
// - ใช้ session ของผู้ใช้ (RLS ตัดสินสิทธิ์) — ไม่ใช้ service role
// - ถ้ายังไม่ได้ apply migration (ไม่พบตาราง/ฟังก์ชัน) คืน MISSING → route ใช้ memory store เดิมแทน
import { createClient } from "@/lib/supabase/server";

export const MISSING = Symbol("server-store-missing");
export type Missing = typeof MISSING;

type DbError = { code?: string; message?: string } | null;
type Db = Awaited<ReturnType<typeof createClient>>;

let clientFactory: () => Promise<Db> = createClient;

/** เทสต์เท่านั้น: ฉีด client ปลอม; null = คืนค่าเดิม */
export function setServerStoreClientForTests(factory: (() => Promise<unknown>) | null): void {
  if (process.env.NODE_ENV === "production") throw new Error("setServerStoreClientForTests is test-only");
  clientFactory = (factory as (() => Promise<Db>) | null) ?? createClient;
}

const MISSING_CODES = new Set(["42P01", "42883", "3F000", "PGRST202", "PGRST205", "PGRST106"]);

export function isMissingRelation(error: DbError, status?: number): boolean {
  if (!error) return false;
  if (error.code && MISSING_CODES.has(error.code)) return true;
  if (status === 404) return true;
  return /unknown table|no route|schema cache|does not exist/i.test(error.message || "");
}

export class ServerStoreError extends Error {}

async function db(): Promise<Db | null> {
  try {
    return await clientFactory();
  } catch {
    return null;
  }
}

/** ผลลัพธ์จาก PostgREST: MISSING เมื่อไม่มีตาราง, throw เมื่อผิดพลาดอื่น */
function unwrap<T>(res: { data: T | null; error: DbError; status?: number }): T | null | Missing {
  if (res.error) {
    if (isMissingRelation(res.error, res.status)) return MISSING;
    throw new ServerStoreError(res.error.message || "server store error");
  }
  return res.data;
}

// ─── Payment: slip orders + used refs ───────────────────────────────

export interface SlipOrderRow {
  order_id: string;
  user_id?: string;
  user_email: string | null;
  customer_name: string;
  tier: string;
  amount: number;
  plan_name: string;
  trans_ref: string;
  slip_data_url?: string;
  status: "pending" | "approved" | "rejected";
  license_key: string | null;
  created_at: string;
  reviewed_at: string | null;
}

/** "ok" = บันทึกแล้ว, "used" = สลิปนี้เคยใช้แล้ว (ทุกเครื่อง/ทุกบัญชี) */
export async function markSlipRefsUsed(refs: string[]): Promise<"ok" | "used" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const unique = [...new Set(refs.filter((r) => r && r.length >= 8))];
  const res = await client.from("payment_used_slip_refs").insert(unique.map((ref) => ({ ref })));
  if (res.error?.code === "23505") return "used";
  const out = unwrap(res);
  return out === MISSING ? MISSING : "ok";
}

export async function insertSlipOrder(row: Omit<SlipOrderRow, "status" | "license_key" | "created_at" | "reviewed_at" | "user_id">): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("payment_slip_orders").insert(row));
  return out === MISSING ? MISSING : "ok";
}

export async function getSlipOrder(orderId: string): Promise<SlipOrderRow | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(
    await client.from("payment_slip_orders")
      .select("order_id,user_id,user_email,customer_name,tier,amount,plan_name,trans_ref,status,license_key,created_at,reviewed_at")
      .eq("order_id", orderId).maybeSingle()
  );
  return out as SlipOrderRow | null | Missing;
}

export async function listSlipOrders(): Promise<SlipOrderRow[] | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("payment_slip_orders").select("*").order("created_at", { ascending: false }).limit(200));
  return out === MISSING ? MISSING : ((out as SlipOrderRow[] | null) ?? []);
}

export async function reviewSlipOrder(orderId: string, status: "approved" | "rejected", licenseKey: string | null): Promise<SlipOrderRow | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(
    await client.from("payment_slip_orders")
      .update({ status, license_key: licenseKey, reviewed_at: new Date().toISOString() })
      .eq("order_id", orderId).eq("status", "pending")
      .select("order_id,user_email,customer_name,tier,amount,plan_name,trans_ref,status,license_key,created_at,reviewed_at")
      .maybeSingle()
  );
  return out as SlipOrderRow | null | Missing;
}

// ─── Leave requests ──────────────────────────────────────────────────

export interface LeaveRow {
  id: string;
  class_id: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  reviewer_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export async function insertLeave(row: { id: string; class_id: string; payload: Record<string, unknown> }): Promise<"ok" | "exists" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const res = await client.from("leave_requests").insert({ ...row, status: "pending" });
  if (res.error?.code === "23505") return "exists";
  const out = unwrap(res);
  return out === MISSING ? MISSING : "ok";
}

export async function upsertLeaveAsTeacher(row: { id: string; class_id: string; payload: Record<string, unknown>; status: string; reviewer_note: string | null; reviewed_at: string | null }): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("leave_requests").upsert(row, { onConflict: "id" }));
  return out === MISSING ? MISSING : "ok";
}

export async function listLeaves(classId?: string | null): Promise<LeaveRow[] | Missing> {
  const client = await db();
  if (!client) return MISSING;
  let q = client.from("leave_requests").select("*").order("created_at", { ascending: false }).limit(500);
  if (classId) q = q.eq("class_id", classId);
  const out = unwrap(await q);
  return out === MISSING ? MISSING : ((out as LeaveRow[] | null) ?? []);
}

export async function getLeaveRow(id: string): Promise<LeaveRow | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  return unwrap(await client.from("leave_requests").select("*").eq("id", id).maybeSingle()) as LeaveRow | null | Missing;
}

export async function getLeaveStatus(id: string): Promise<Pick<LeaveRow, "id" | "status" | "reviewer_note" | "reviewed_at" | "created_at"> | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.rpc("leave_request_status", { p_id: id }));
  if (out === MISSING) return MISSING;
  const rows = (out as LeaveRow[] | null) ?? [];
  return rows[0] ?? null;
}

export async function reviewLeave(id: string, status: string, reviewerNote: string | null): Promise<LeaveRow | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  return unwrap(
    await client.from("leave_requests")
      .update({ status, reviewer_note: reviewerNote, reviewed_at: new Date().toISOString() })
      .eq("id", id).select("*").maybeSingle()
  ) as LeaveRow | null | Missing;
}

export async function deleteLeave(id: string): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("leave_requests").delete().eq("id", id));
  return out === MISSING ? MISSING : "ok";
}

// ─── Admin hub ───────────────────────────────────────────────────────

export async function getSchoolHub(ownerId: string): Promise<{ school_classrooms: unknown[]; school_teachers: unknown[] } | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  return unwrap(
    await client.from("app_school_hub").select("school_classrooms,school_teachers").eq("owner_id", ownerId).maybeSingle()
  ) as { school_classrooms: unknown[]; school_teachers: unknown[] } | null | Missing;
}

export async function saveSchoolHub(ownerId: string, patch: { school_classrooms?: unknown[]; school_teachers?: unknown[] }): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(
    await client.from("app_school_hub").upsert({ owner_id: ownerId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "owner_id" })
  );
  return out === MISSING ? MISSING : "ok";
}

export async function getRegisteredTeachers(): Promise<unknown[] | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("app_registered_teachers").select("teachers").eq("id", 1).maybeSingle());
  if (out === MISSING) return MISSING;
  return ((out as { teachers: unknown[] } | null)?.teachers) ?? [];
}

export async function saveRegisteredTeachers(teachers: unknown[]): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(
    await client.from("app_registered_teachers").upsert({ id: 1, teachers, updated_at: new Date().toISOString() }, { onConflict: "id" })
  );
  return out === MISSING ? MISSING : "ok";
}

// ─── Exam links (มีเฉลย — เจ้าของเท่านั้น) ─────────────────────────────

export async function upsertExamLink(ownerId: string, examId: string, config: Record<string, unknown>): Promise<"ok" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(
    await client.from("exam_links").upsert({ owner_id: ownerId, exam_id: examId, config, updated_at: new Date().toISOString() }, { onConflict: "owner_id,exam_id" })
  );
  return out === MISSING ? MISSING : "ok";
}

export async function listExamLinks(): Promise<Array<{ exam_id: string; config: Record<string, unknown>; updated_at: string }> | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const out = unwrap(await client.from("exam_links").select("exam_id,config,updated_at").order("updated_at", { ascending: false }).limit(200));
  return out === MISSING ? MISSING : ((out as Array<{ exam_id: string; config: Record<string, unknown>; updated_at: string }> | null) ?? []);
}

// ─── Teacher link pages (/link/[slug] สาธารณะ, เจ้าของ slug แก้ได้) ─────

export async function getTeacherLinkPage(slug: string): Promise<{ slug: string; owner_id: string; config: Record<string, unknown> } | null | Missing> {
  const client = await db();
  if (!client) return MISSING;
  return unwrap(await client.from("teacher_link_pages").select("slug,owner_id,config").eq("slug", slug).maybeSingle()) as
    | { slug: string; owner_id: string; config: Record<string, unknown> }
    | null
    | Missing;
}

/** "ok" | "taken" (slug เป็นของบัญชีอื่น); บัญชีหนึ่งมีหน้าเดียว → ลบ slug เก่าของตัวเองเมื่อเปลี่ยนชื่อ */
export async function saveTeacherLinkPage(ownerId: string, slug: string, config: Record<string, unknown>): Promise<"ok" | "taken" | Missing> {
  const client = await db();
  if (!client) return MISSING;
  const existing = unwrap(await client.from("teacher_link_pages").select("owner_id").eq("slug", slug).maybeSingle());
  if (existing === MISSING) return MISSING;
  const owner = (existing as { owner_id: string } | null)?.owner_id;
  if (owner && owner !== ownerId) return "taken";
  const write = owner
    ? await client.from("teacher_link_pages").update({ config, updated_at: new Date().toISOString() }).eq("slug", slug)
    : await client.from("teacher_link_pages").insert({ slug, owner_id: ownerId, config });
  if (write.error?.code === "23505") return "taken";
  if (unwrap(write) === MISSING) return MISSING;
  unwrap(await client.from("teacher_link_pages").delete().eq("owner_id", ownerId).neq("slug", slug));
  return "ok";
}
