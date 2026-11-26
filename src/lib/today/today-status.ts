// 📌 หน้าที่: สถานะ "วันนี้" ของหน้าแรก (SYSTEM-4 / B3) — คำนวณเฉพาะสิ่งที่พิสูจน์ได้จากแหล่งจริง
//
// การเช็คชื่อวันนี้ (ต่อห้อง) มาจาก Supabase `attendance` เท่านั้น:
// - ห้อง/นักเรียนจาก Roster contract (classrooms.user_id = บัญชีนี้) — ไม่แก้ contract
// - วันที่ = วันนี้ตามเวลาไทย (`attendanceDateInThailand`) ตรงคอลัมน์ `date` (unique: student_id + date)
// - นับเฉพาะแถวของนักเรียนปัจจุบันในห้องนั้น โหลดครบทุกหน้า (fetchAllPages, count exact)
// ความหมาย: "complete" = นักเรียนทุกคนมีบันทึกวันนี้ในระบบ · "partial" = มีบางคน
//           "none-found" = ไม่พบบันทึกในระบบ (≠ ยังไม่เช็ค: อาจเช็คในเครื่อง/ช่องทางอื่นที่ไม่ซิงก์)
// โหลดไม่สำเร็จ / ข้อมูลไม่สอดคล้อง → error/unknown ไม่ใช่ 0
import type { SupabaseClient } from "@supabase/supabase-js";
import { attendanceDateInThailand } from "@/lib/attendancePersistence";
import { fetchReportAttendance } from "@/lib/attendanceReportEngine";
import { listStudents, type RosterResult, type RosterRoomSummary, type RosterStudent } from "@/lib/roster";

export const ATTENDANCE_STATUSES = ["present", "absent", "leave", "late"] as const;
export type TodayAttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export type RoomAttendanceToday =
  | { kind: "complete"; recorded: number; total: number; counts: Record<TodayAttendanceStatus, number> }
  | { kind: "partial"; recorded: number; total: number }
  | { kind: "none-found"; total: number }
  | { kind: "no-students" }
  | { kind: "unknown"; reason: string };

export type TodayAttendanceResult =
  | { status: "ready"; date: string; rooms: Record<string, RoomAttendanceToday> }
  | { status: "error"; date: string; message: string }
  | { status: "unknown"; date: string; reason: string };

export interface AttendanceRowLike {
  student_id?: unknown;
  classroom_id?: unknown;
  date?: unknown;
  status?: unknown;
}

/** pure: สรุปสถานะต่อห้องจากรายชื่อนักเรียนปัจจุบัน + แถว attendance ของวันนั้น */
export function summarizeRoomAttendance(
  rooms: Pick<RosterRoomSummary, "id" | "studentCount">[],
  students: Pick<RosterStudent, "id" | "roomId">[],
  rows: AttendanceRowLike[],
  date: string
): Record<string, RoomAttendanceToday> {
  const roomOfStudent = new Map(students.map((s) => [s.id, s.roomId]));
  const out: Record<string, RoomAttendanceToday> = {};
  for (const room of rooms) {
    const roster = students.filter((s) => s.roomId === room.id);
    // รายชื่อเปลี่ยนระหว่างโหลดสรุปกับโหลดรายชื่อ → ไม่สรุป
    if (roster.length !== room.studentCount) {
      out[room.id] = { kind: "unknown", reason: "รายชื่อนักเรียนเปลี่ยนระหว่างโหลด" };
      continue;
    }
    if (roster.length === 0) {
      out[room.id] = { kind: "no-students" };
      continue;
    }
    const seen = new Map<string, TodayAttendanceStatus>();
    let invalid = false;
    for (const row of rows) {
      const studentId = String(row.student_id ?? "");
      if (row.classroom_id !== room.id || roomOfStudent.get(studentId) !== room.id) continue;
      if (row.date !== date || !ATTENDANCE_STATUSES.includes(row.status as TodayAttendanceStatus)) {
        invalid = true;
        break;
      }
      seen.set(studentId, row.status as TodayAttendanceStatus);
    }
    if (invalid) {
      out[room.id] = { kind: "unknown", reason: "พบข้อมูลการเช็คชื่อที่ตีความไม่ได้" };
    } else if (seen.size === 0) {
      out[room.id] = { kind: "none-found", total: roster.length };
    } else if (seen.size < roster.length) {
      out[room.id] = { kind: "partial", recorded: seen.size, total: roster.length };
    } else {
      const counts = { present: 0, absent: 0, leave: 0, late: 0 } as Record<TodayAttendanceStatus, number>;
      for (const status of seen.values()) counts[status] += 1;
      out[room.id] = { kind: "complete", recorded: seen.size, total: roster.length, counts };
    }
  }
  return out;
}

/** โหลดสถานะเช็คชื่อวันนี้ของห้องใน roster (อ่านอย่างเดียว ไม่เขียน Supabase) */
export async function loadTodayAttendance(
  client: SupabaseClient,
  roster: RosterResult<RosterRoomSummary>,
  now: Date = new Date()
): Promise<TodayAttendanceResult> {
  const date = attendanceDateInThailand(now);
  if (roster.source !== "supabase") return { status: "unknown", date, reason: "โหมดข้อมูลตัวอย่าง ไม่นับการเช็คชื่อ" };
  if (roster.status === "empty") return { status: "ready", date, rooms: {} };
  if (roster.status !== "ready" || !roster.userId) {
    return { status: "unknown", date, reason: "ยังโหลดห้องเรียนไม่สำเร็จ" };
  }
  const roomIds = roster.data.map((r) => r.id);
  const students = await listStudents(client, roomIds, { expectedUserId: roster.userId });
  if (students.status === "error" || students.status === "unauthenticated" || students.status === "forbidden") {
    return { status: "error", date, message: students.message || "โหลดรายชื่อนักเรียนไม่สำเร็จ" };
  }
  const studentIds = students.data.map((s) => s.id);
  const rows = await fetchReportAttendance(client, roomIds, studentIds, date, date);
  if (rows.error || !rows.data) return { status: "error", date, message: rows.error?.message || "โหลดการเช็คชื่อไม่สำเร็จ" };
  return { status: "ready", date, rooms: summarizeRoomAttendance(roster.data, students.data, rows.data, date) };
}

export interface AttendanceTodoSummary {
  complete: number;
  partial: number;
  noneFound: number;
  unknown: number;
  noStudents: number;
}

/** สรุปจำนวนห้องตามสถานะ — เรียกเฉพาะเมื่อ status = ready */
export function countRoomsByAttendance(rooms: Record<string, RoomAttendanceToday>): AttendanceTodoSummary {
  const s: AttendanceTodoSummary = { complete: 0, partial: 0, noneFound: 0, unknown: 0, noStudents: 0 };
  for (const r of Object.values(rooms)) {
    if (r.kind === "complete") s.complete += 1;
    else if (r.kind === "partial") s.partial += 1;
    else if (r.kind === "none-found") s.noneFound += 1;
    else if (r.kind === "no-students") s.noStudents += 1;
    else s.unknown += 1;
  }
  return s;
}

/** แหล่งข้อมูลที่ยังยืนยันเจ้าของไม่ได้ → หน้าแรกแสดง "ยังตรวจสอบไม่ได้" ไม่ใช่ 0 */
export const UNVERIFIED_TASK_SOURCES = [
  {
    id: "leave",
    label: "ใบลารออนุมัติ",
    navId: "classroom",
    reason: "ใบลาเก็บในเครื่องและหน่วยความจำเซิร์ฟเวอร์ ยังไม่แยกตามบัญชี — ตรวจในห้องเรียน",
  },
  {
    id: "assignments",
    label: "งานถึงกำหนด / รอตรวจ",
    navId: "assignments",
    reason: "งานมอบหมายเก็บในเครื่อง ยังไม่แยกตามบัญชี (รอ B5) — ตรวจในหน้างานมอบหมาย",
  },
] as const;
