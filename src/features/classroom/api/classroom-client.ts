import {
  Student,
  CreateStudentSchema,
  CreateStudentInput,
  UpdateAttendanceSchema,
  UpdateAttendanceInput,
  AwardPointsSchema,
  AwardPointsInput,
  AwardRoomPointsSchema,
  AwardRoomPointsInput,
} from "../schemas/classroom.schema";
import { getStoredDemoStudents, saveStoredDemoStudents } from "@/lib/demo-classroom-data";

/**
 * Client-side API functions for Classroom feature.
 * Performs pre-flight Zod validation and provides automatic offline/demo fallback.
 */

export async function fetchClassroomStudents(classId: string): Promise<Student[]> {
  try {
    const res = await fetch(`/api/classroom/students?classId=${encodeURIComponent(classId)}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch students: ${res.status}`);
    }
    const json = await res.json();
    return json.data as Student[];
  } catch (err) {
    console.warn("[classroom-client] Fallback to local storage demo dataset:", err);
    return getStoredDemoStudents() as unknown as Student[];
  }
}

export async function postCreateStudent(input: CreateStudentInput): Promise<Student> {
  // Pre-flight client-side Zod validation
  const validated = CreateStudentSchema.parse(input);

  const res = await fetch("/api/classroom/students", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validated),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || "เกิดข้อผิดพลาดในการสร้างนักเรียน");
  }

  const json = await res.json();
  return json.data as Student;
}

export async function postUpdateAttendance(input: UpdateAttendanceInput): Promise<{ studentId: string; status: string }> {
  // Pre-flight client-side Zod validation
  const validated = UpdateAttendanceSchema.parse(input);
  const isDemo = String(validated.studentId).startsWith("demo-");
  const endpoint = isDemo ? "/api/classroom/attendance?mode=demo" : "/api/classroom/attendance";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validated),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || "เกิดข้อผิดพลาดในการเช็คชื่อ");
  }

  const json = await res.json();
  return json.data;
}

export async function postAwardPoints(input: AwardPointsInput): Promise<{ studentId: string; amount: number; reason: string; newTotalPoints: number }> {
  // Pre-flight client-side Zod validation
  const validated = AwardPointsSchema.parse(input);

  const res = await fetch("/api/classroom/points", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validated),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || "เกิดข้อผิดพลาดในการมอบคะแนน");
  }

  const json = await res.json();
  if (json.success !== true || json.data?.studentId !== validated.studentId ||
      json.data?.amount !== validated.amount || !Number.isInteger(json.data?.newTotalPoints) ||
      json.data.newTotalPoints < 0) throw new Error("ยังยืนยันยอดดาวไม่ได้ กรุณาตรวจยอดอีกครั้ง");
  return json.data;
}

export async function postAwardRoomPoints(
  input: AwardRoomPointsInput
): Promise<Array<{ studentId: string; amount: number; reason: string; newTotalPoints: number }>> {
  const validated = AwardRoomPointsSchema.parse(input);

  const res = await fetch("/api/classroom/points", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validated),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || "ยังยืนยันยอดดาวทั้งห้องไม่ได้ กรุณาตรวจยอดอีกครั้ง");
  }

  const json = await res.json();
  const seen = new Set<string>();
  const valid =
    json?.success === true &&
    json?.classroomId === validated.classroomId &&
    Array.isArray(json?.data) &&
    json.data.length > 0 &&
    json.data.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const row = item as { studentId?: unknown; amount?: unknown; newTotalPoints?: unknown };
      if (typeof row.studentId !== "string" || row.studentId.length === 0 || seen.has(row.studentId)) return false;
      seen.add(row.studentId);
      return row.amount === validated.amount && Number.isInteger(row.newTotalPoints) && (row.newTotalPoints as number) >= 0;
    });
  if (!valid) throw new Error("ยังยืนยันยอดดาวทั้งห้องไม่ได้ กรุณาตรวจยอดอีกครั้ง");
  return json.data;
}
