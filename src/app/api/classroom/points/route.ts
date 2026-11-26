import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AwardPointsSchema, AwardRoomPointsSchema } from "@/features/classroom/schemas/classroom.schema";
import { createClient } from "@/lib/supabase/server";

const uuid = z.string().uuid();
const awardInput = AwardPointsSchema.extend({ studentId: uuid, mutationId: uuid.optional() });
const roomAwardInput = AwardRoomPointsSchema.extend({ classroomId: uuid, mutationId: uuid.optional() });
const receipt = z.object({
  id: uuid, student_id: uuid, amount: z.number().int(), total: z.number().int().nonnegative(),
  reason: z.string(), recorded_at: z.string(),
});

function toRecord(row: z.infer<typeof receipt>) {
  return { id: row.id, studentId: row.student_id, amount: row.amount, newTotalPoints: row.total,
    reason: row.reason, timestamp: row.recorded_at };
}

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const unavailable = () => reply({ error: "ติดต่อระบบคะแนนไม่ได้ กรุณาตรวจยอดอีกครั้ง" }, 503);
const signedOut = () => reply({ error: "กรุณาเข้าสู่ระบบด้วยบัญชีครู" }, 401);

export async function GET(request: NextRequest) {
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return signedOut();
    const student = request.nextUrl.searchParams.get("studentId");
    if (student !== null && !uuid.safeParse(student).success) return reply({ error: "รหัสนักเรียนไม่ถูกต้อง" }, 422);
    let query = db.from("classroom_point_awards").select("id,student_id,amount,total,reason,recorded_at")
      .eq("teacher_id", user.id).order("recorded_at", { ascending: false }).limit(1000);
    if (student) query = query.eq("student_id", student);
    const { data, error } = await query;
    const rows = receipt.array().safeParse(data);
    if (error || !rows.success) return unavailable();
    return reply({ success: true, data: rows.data.map(toRecord), total: rows.data.length });
  } catch { return unavailable(); }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const hasStudent = !!body && typeof body === "object" && "studentId" in body;
    const hasRoom = !!body && typeof body === "object" && "classroomId" in body;
    if (hasStudent === hasRoom) return reply({ error: "ข้อมูลการให้คะแนนไม่ถูกต้อง" }, 422);

    if (hasRoom) {
      const input = roomAwardInput.safeParse(body);
      if (!input.success) return reply({ error: "ข้อมูลการให้คะแนนไม่ถูกต้อง" }, 422);
      const db = await createClient();
      const { data: { user } } = await db.auth.getUser();
      if (!user) return signedOut();
      const { classroomId, amount, reason, mutationId } = input.data;
      const { data, error } = await db.rpc("classroom_award_room_points", {
        p_classroom: classroomId, p_amount: amount, p_reason: reason, p_mutation: mutationId ?? randomUUID(),
      });
      if (error?.code === "42501") return reply({ error: "ไม่มีสิทธิ์ให้คะแนนห้องเรียนนี้" }, 403);
      if (error?.code === "PT409") return reply({ error: "รายการรางวัลเปลี่ยน กรุณาตรวจยอดอีกครั้ง" }, 409);
      if (error?.code === "22023") return reply({ error: "ไม่มีนักเรียนในห้องเรียนนี้" }, 422);
      const rows = receipt.array().min(1).safeParse(data);
      if (error || !rows.success || rows.data.some((row) => row.amount !== amount)
          || new Set(rows.data.map((row) => row.student_id)).size !== rows.data.length) return unavailable();
      return reply({
        success: true,
        classroomId,
        message: amount < 0 ? `หัก ${Math.abs(amount)} ดาวทั้งห้องสำเร็จ` : `มอบ ${amount} ดาวทั้งห้องสำเร็จ`,
        data: rows.data.map(toRecord),
      });
    }

    const input = awardInput.safeParse(body);
    if (!input.success) return reply({ error: "ข้อมูลการให้คะแนนไม่ถูกต้อง" }, 422);
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return signedOut();
    const { studentId, amount, reason, mutationId } = input.data;
    const { data, error } = await db.rpc("classroom_award_points", {
      p_student: studentId, p_amount: amount, p_reason: reason, p_mutation: mutationId ?? randomUUID(),
    }).single();
    if (error?.code === "42501") return reply({ error: "ไม่มีสิทธิ์ให้คะแนนนักเรียนคนนี้" }, 403);
    if (error?.code === "PT409") return reply({ error: "รายการรางวัลเปลี่ยน กรุณาตรวจยอดอีกครั้ง" }, 409);
    const row = receipt.safeParse(data);
    if (error || !row.success || row.data.student_id !== studentId || row.data.amount !== amount) return unavailable();
    return reply({ success: true, message: amount < 0 ? `หัก ${Math.abs(amount)} ดาวสำเร็จ` : `มอบ ${amount} ดาวสำเร็จ`, data: toRecord(row.data) });
  } catch { return unavailable(); }
}
