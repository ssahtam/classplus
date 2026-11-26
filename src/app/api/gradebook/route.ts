// 📌 หน้าที่: API สมุดคะแนน (SYSTEM-6 / B5A) — ยืนยันบัญชีฝั่ง server และตรวจว่าห้องเป็นของบัญชีนั้นก่อนอ่าน/เขียนทุกแหล่ง
// - ไม่มี session → 401 · ห้องไม่ใช่ของบัญชี/ไม่มีอยู่ → 403 · payload ผิด/รหัสนอกห้อง → 400 · ตรวจไม่ได้ → 503
//   ทุกกรณีที่ไม่ผ่านไม่คืน/ไม่เขียนข้อมูลจากหน่วยความจำ
// - ไม่เชื่อ userId ที่ client ส่งมา; หน่วยความจำ server แยก namespace ตามบัญชี + ห้อง และไม่ใช่การบันทึกถาวร
// - SYSTEM-6A: GET อ่านครบทุกหน้า · POST ตรวจเจ้าของ assignment ID กับข้อมูลฝั่ง server ก่อนเขียน (ดู gradebook-server.ts)
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listStudents } from "@/lib/roster";
import {
  GRADEBOOK_STATUS_HTTP,
  ROOM_ID_REGEX,
  checkGradebookPayload,
  gradebookMemoryKey,
  type ClassGradebookData,
  type GradebookAccessStatus,
} from "@/lib/gradebook-access";
import { applyAssignmentWrites, planAssignmentWrites, readDbGradebook, uuidsInOtherRoomMemory } from "@/lib/gradebook-server";

export const dynamic = "force-dynamic";

const MEMORY_NOTE = "หน่วยความจำ server ชั่วคราว (หายเมื่อ server เริ่มใหม่) — ไม่ใช่การบันทึกถาวร";

const globalForGradebook = globalThis as unknown as {
  __gradebookServerStore_v2?: Map<string, ClassGradebookData>;
};

function getGradebookStore(): Map<string, ClassGradebookData> {
  if (!globalForGradebook.__gradebookServerStore_v2) globalForGradebook.__gradebookServerStore_v2 = new Map();
  return globalForGradebook.__gradebookServerStore_v2;
}

function deny(status: GradebookAccessStatus, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, status, message, ...extra }, { status: GRADEBOOK_STATUS_HTTP[status] });
}

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Access = { ok: true; supabase: Supabase; userId: string; classId: string } | { ok: false; response: NextResponse };

/** บัญชีจาก session ฝั่ง server + ห้องต้องเป็นของบัญชีนั้น */
async function resolveAccess(classIdRaw: unknown): Promise<Access> {
  const classId = typeof classIdRaw === "string" ? classIdRaw.trim() : "";
  let supabase: Supabase;
  let userId: string | null = null;
  try {
    supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      const status = Number((error as { status?: number }).status ?? 0);
      const name = String((error as { name?: string }).name ?? "");
      if (name === "AuthSessionMissingError" || status === 401 || status === 403) {
        return { ok: false, response: deny("unauthenticated", "ต้องเข้าสู่ระบบก่อนใช้สมุดคะแนน") };
      }
      return { ok: false, response: deny("error", "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ") };
    }
    userId = data.user?.id ?? null;
  } catch {
    return { ok: false, response: deny("error", "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ") };
  }
  if (!userId) return { ok: false, response: deny("unauthenticated", "ต้องเข้าสู่ระบบก่อนใช้สมุดคะแนน") };
  if (!ROOM_ID_REGEX.test(classId)) return { ok: false, response: deny("forbidden", "ห้องเรียนนี้ไม่อยู่ในบัญชีที่เข้าสู่ระบบ") };

  const { data: rooms, error: roomError } = await supabase
    .from("classrooms")
    .select("id")
    .eq("id", classId)
    .eq("user_id", userId)
    .limit(1);
  if (roomError) return { ok: false, response: deny("error", "ตรวจสอบห้องเรียนไม่สำเร็จ") };
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return { ok: false, response: deny("forbidden", "ห้องเรียนนี้ไม่อยู่ในบัญชีที่เข้าสู่ระบบ") };
  }
  return { ok: true, supabase, userId, classId };
}

export async function GET(req: NextRequest) {
  const access = await resolveAccess(req.nextUrl.searchParams.get("classId"));
  if (!access.ok) return access.response;
  const { supabase, userId, classId } = access;

  // ฐานข้อมูล — อ่านหลังตรวจเจ้าของห้องแล้วเท่านั้น ครบทุกหน้า; ล้มเหลว/ไม่ครบ = error ไม่คืนหน่วยความจำหรือผลบางส่วนแทน
  const db = await readDbGradebook(supabase, classId);
  if (!db.ok) return deny("error", db.message);
  if (db.assignments.length > 0) {
    return NextResponse.json({
      ok: true,
      source: "supabase",
      data: { classId, assignments: db.assignments, scores: db.scores, updatedAt: new Date().toISOString() },
    });
  }

  const existing = getGradebookStore().get(gradebookMemoryKey(userId, classId)) ?? null;
  return NextResponse.json({ ok: true, source: "server-memory", note: MEMORY_NOTE, data: existing });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return deny("invalid", "รูปแบบข้อมูลไม่ถูกต้อง");
  }
  const access = await resolveAccess((body as { classId?: unknown } | null)?.classId);
  if (!access.ok) return access.response;
  const { supabase, userId, classId } = access;

  // รายชื่อจริงของห้อง (ครบทุกหน้า) — ใช้ตรวจ studentId ที่ส่งเข้ามา
  const roster = await listStudents(supabase, [classId], { expectedUserId: userId });
  if (roster.status === "unauthenticated") return deny("unauthenticated", roster.message || "ต้องเข้าสู่ระบบก่อนใช้สมุดคะแนน");
  if (roster.status === "forbidden") return deny("forbidden", "ห้องเรียนนี้ไม่อยู่ในบัญชีที่เข้าสู่ระบบ");
  if (roster.status === "error") return deny("error", roster.message || "ตรวจรายชื่อนักเรียนไม่สำเร็จ");

  const check = checkGradebookPayload(body, new Set(roster.data.map((s) => s.id)));
  if (!check.ok) {
    return deny("invalid", check.message, {
      invalidStudentIds: check.invalidStudentIds ?? [],
      invalidAssignmentIds: check.invalidAssignmentIds ?? [],
    });
  }

  // ชิ้นงาน UUID: ตรวจกับข้อมูลฝั่ง server ก่อนเขียนใดๆ (ไม่เชื่อรายการที่ client ส่งมา)
  const store = getGradebookStore();
  const plan = await planAssignmentWrites(supabase, classId, check.assignments, uuidsInOtherRoomMemory(store, userId, classId));
  if (!plan.ok) {
    return deny(plan.status, plan.message, { invalidStudentIds: [], invalidAssignmentIds: plan.invalidAssignmentIds ?? [] });
  }
  const database = await applyAssignmentWrites(supabase, classId, plan);

  const record: ClassGradebookData = { classId, assignments: check.assignments, scores: check.scores, updatedAt: new Date().toISOString() };
  store.set(gradebookMemoryKey(userId, classId), record);
  return NextResponse.json({ ok: true, persistence: "server-memory", note: MEMORY_NOTE, database, data: record });
}
