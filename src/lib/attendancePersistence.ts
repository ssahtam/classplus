import type { SupabaseClient } from "@supabase/supabase-js";

export class AttendanceWriteError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export class AttendanceReadError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export const ATTENDANCE_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireAttendanceUuid(value: string, fieldName = "ID"): string {
  const trimmed = value.trim();
  if (!trimmed || !ATTENDANCE_UUID_REGEX.test(trimmed)) {
    throw new AttendanceReadError(`Invalid ${fieldName} format`, 422);
  }
  return trimmed;
}

export interface AttendanceWriteInput {
  studentIds: string[];
  classId?: string;
  status: "present" | "absent" | "leave" | "late";
  date?: string;
}

export interface AttendanceReadFilters {
  classId?: string;
  studentId?: string;
  date?: string;
}

export interface AttendanceRecordResult {
  studentId: string;
  classId: string;
  date: string;
  status: string;
}

export function attendanceDateInThailand(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function requireAttendanceDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AttendanceWriteError("Invalid attendance date", 422);
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AttendanceWriteError("Invalid attendance date", 422);
  }
  return value;
}

// Uses the caller's cookie-authenticated client; schema.sql defines the conflict key and RLS.
export async function persistAttendance(
  client: SupabaseClient, userId: string, input: AttendanceWriteInput,
  today = attendanceDateInThailand(),
) {
  const date = requireAttendanceDate(input.date ?? today);
  const ids = [...new Set(input.studentIds)];
  if (!ids.length) throw new AttendanceWriteError("No students selected", 422);
  const { data: students, error: studentError } = await client.from("students")
    .select("id, classroom_id").in("id", ids);
  if (studentError) throw new AttendanceWriteError("Unable to verify students", 500);
  if (!students || students.length !== ids.length ||
      students.some(s => !ids.includes(s.id) || (input.classId && s.classroom_id !== input.classId))) {
    throw new AttendanceWriteError("Student or classroom not accessible", 403);
  }
  const classIds = [...new Set(students.map(s => String(s.classroom_id)))];
  const { data: rooms, error: roomError } = await client.from("classrooms")
    .select("id").in("id", classIds).eq("user_id", userId);
  if (roomError) throw new AttendanceWriteError("Unable to verify classroom ownership", 500);
  if (!rooms || classIds.some(id => !rooms.some(room => room.id === id))) {
    throw new AttendanceWriteError("Classroom not accessible", 403);
  }
  const rows = students.map(s => ({
    student_id: s.id, classroom_id: s.classroom_id, user_id: userId, date, status: input.status,
  }));
  const { data: saved, error } = await client.from("attendance")
    .upsert(rows, { onConflict: "student_id,date" })
    .select("student_id, classroom_id, date, status");
  if (error || !saved || saved.length !== rows.length) {
    throw new AttendanceWriteError("Unable to persist attendance history", 500);
  }
  // Historical corrections must not overwrite today's status cache.
  if (date === today) {
    const { data: updated, error: updateError } = await client.from("students")
      .update({ attendance_status: input.status }).in("id", ids).select("id");
    if (updateError || !updated || updated.length !== ids.length) {
      throw new AttendanceWriteError("History saved; current status update failed. Retry safely.", 500);
    }
  }
  return saved.map(row => ({
    studentId: row.student_id, classId: row.classroom_id, date: row.date, status: row.status,
  }));
}

export async function readAttendance(
  client: SupabaseClient,
  userId: string,
  filters: AttendanceReadFilters = {}
): Promise<AttendanceRecordResult[]> {
  let validatedClassId: string | undefined;
  let validatedStudentId: string | undefined;
  let validatedDate: string | undefined;

  if (filters.classId !== undefined) {
    if (!filters.classId || typeof filters.classId !== "string" || !filters.classId.trim()) {
      throw new AttendanceReadError("Invalid classId format", 422);
    }
    validatedClassId = requireAttendanceUuid(filters.classId, "classId");
  }

  if (filters.studentId !== undefined) {
    if (!filters.studentId || typeof filters.studentId !== "string" || !filters.studentId.trim()) {
      throw new AttendanceReadError("Invalid studentId format", 422);
    }
    validatedStudentId = requireAttendanceUuid(filters.studentId, "studentId");
  }

  if (filters.date !== undefined) {
    if (!filters.date || typeof filters.date !== "string" || !filters.date.trim()) {
      throw new AttendanceReadError("Invalid attendance date", 422);
    }
    try {
      validatedDate = requireAttendanceDate(filters.date.trim());
    } catch {
      throw new AttendanceReadError("Invalid attendance date", 422);
    }
  }

  // Verify room ownership for authenticated user
  let userRoomIds: string[] = [];
  if (validatedClassId) {
    const { data: rooms, error: roomError } = await client
      .from("classrooms")
      .select("id")
      .eq("id", validatedClassId)
      .eq("user_id", userId);

    if (roomError) throw new AttendanceReadError("Unable to verify classroom ownership", 500);
    if (!rooms || rooms.length === 0) throw new AttendanceReadError("Classroom not accessible", 403);
    userRoomIds = [validatedClassId];
  } else {
    const { data: rooms, error: roomsError } = await client
      .from("classrooms")
      .select("id")
      .eq("user_id", userId);

    if (roomsError) throw new AttendanceReadError("Unable to verify classrooms", 500);
    userRoomIds = (rooms || []).map((r: { id: string }) => r.id);
    if (userRoomIds.length === 0) {
      return [];
    }
  }

  // If studentId filter is provided, verify student exists and belongs to user's classroom
  if (validatedStudentId) {
    const { data: students, error: studentError } = await client
      .from("students")
      .select("id, classroom_id")
      .eq("id", validatedStudentId);

    if (studentError) throw new AttendanceReadError("Unable to verify student", 500);
    if (!students || students.length === 0 || !userRoomIds.includes(students[0].classroom_id)) {
      throw new AttendanceReadError("Student not accessible", 403);
    }
  }

  let query = client
    .from("attendance")
    .select("student_id, classroom_id, date, status")
    .eq("user_id", userId);

  if (validatedClassId) {
    query = query.eq("classroom_id", validatedClassId);
  } else {
    query = query.in("classroom_id", userRoomIds);
  }

  if (validatedStudentId) {
    query = query.eq("student_id", validatedStudentId);
  }

  if (validatedDate) {
    query = query.eq("date", validatedDate);
  }

  const { data: rows, error: queryError } = await query;
  if (queryError) {
    throw new AttendanceReadError("Unable to read attendance records", 500);
  }

  if (!rows || rows.length === 0) {
    return [];
  }

  return rows.map((row: { student_id: string; classroom_id: string; date: string; status: string }) => ({
    studentId: row.student_id,
    classId: row.classroom_id,
    date: row.date,
    status: row.status,
  }));
}
