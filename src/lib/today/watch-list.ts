// 📌 หน้าที่: "นักเรียนที่ต้องดูแล" ของหน้าวันนี้ (PHASE-1 Today) — คำนวณจากการเช็คชื่อจริงใน Supabase `attendance` 14 วันล่าสุด
// - ห้อง/นักเรียนจาก Roster contract (classrooms.user_id = บัญชีนี้) เหมือน today-status
// - เกณฑ์: ขาด ≥ 2 ครั้ง หรือ สาย ≥ 3 ครั้ง (นับวันที่มีบันทึกเท่านั้น) — ยังไม่นับงานค้าง (งานมอบหมายยังไม่แยกบัญชีครบ)
// - โหลดไม่สำเร็จ → error (ไม่ใช่ "ไม่มีนักเรียนที่ต้องดูแล")
import type { SupabaseClient } from "@supabase/supabase-js";
import { attendanceDateInThailand } from "@/lib/attendancePersistence";
import { fetchReportAttendance } from "@/lib/attendanceReportEngine";
import { listStudents, type RosterResult, type RosterRoomSummary, type RosterStudent } from "@/lib/roster";
import type { AttendanceRowLike } from "./today-status";

export const WATCH_WINDOW_DAYS = 14;
export const WATCH_MIN_ABSENT = 2;
export const WATCH_MIN_LATE = 3;
export const WATCH_LIMIT = 5;

export interface WatchEntry {
  studentId: string;
  name: string;
  number: number;
  roomId: string;
  roomName: string;
  absent: number;
  late: number;
}

export type WatchListResult =
  | { status: "ready"; from: string; to: string; entries: WatchEntry[]; total: number }
  | { status: "error"; message: string }
  | { status: "unknown"; reason: string };

/** วันที่เริ่มช่วง (รวมวันนี้ = 14 วัน) ในรูป YYYY-MM-DD */
export function watchWindowStart(today: string, days = WATCH_WINDOW_DAYS): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

/** pure: นับขาด/สายต่อคนจากแถวเช็คชื่อ (เฉพาะนักเรียนปัจจุบันในห้องที่ตรงกัน) แล้วเลือกคนที่ถึงเกณฑ์ */
export function summarizeWatchList(
  rooms: Pick<RosterRoomSummary, "id" | "roomName">[],
  students: Pick<RosterStudent, "id" | "roomId" | "name" | "number">[],
  rows: AttendanceRowLike[],
  limit = WATCH_LIMIT
): { entries: WatchEntry[]; total: number } {
  const roomName = new Map(rooms.map((r) => [r.id, r.roomName]));
  const byId = new Map(students.map((s) => [s.id, s]));
  const counts = new Map<string, { absent: Set<string>; late: Set<string> }>();
  for (const row of rows) {
    const s = byId.get(String(row.student_id ?? ""));
    if (!s || row.classroom_id !== s.roomId || typeof row.date !== "string") continue;
    if (row.status !== "absent" && row.status !== "late") continue;
    const c = counts.get(s.id) ?? { absent: new Set<string>(), late: new Set<string>() };
    c[row.status].add(row.date);
    counts.set(s.id, c);
  }
  const all: WatchEntry[] = [];
  for (const [id, c] of counts) {
    if (c.absent.size < WATCH_MIN_ABSENT && c.late.size < WATCH_MIN_LATE) continue;
    const s = byId.get(id)!;
    all.push({ studentId: id, name: s.name, number: s.number, roomId: s.roomId, roomName: roomName.get(s.roomId) ?? "", absent: c.absent.size, late: c.late.size });
  }
  all.sort((a, b) => b.absent - a.absent || b.late - a.late || a.roomName.localeCompare(b.roomName, "th") || a.number - b.number);
  return { entries: all.slice(0, limit), total: all.length };
}

/** โหลดรายชื่อนักเรียนที่ต้องดูแล (อ่านอย่างเดียว) */
export async function loadWatchList(
  client: SupabaseClient,
  roster: RosterResult<RosterRoomSummary>,
  now: Date = new Date()
): Promise<WatchListResult> {
  if (roster.source !== "supabase") return { status: "unknown", reason: "โหมดข้อมูลตัวอย่าง ไม่คำนวณ" };
  const to = attendanceDateInThailand(now);
  const from = watchWindowStart(to);
  if (roster.status === "empty") return { status: "ready", from, to, entries: [], total: 0 };
  if (roster.status !== "ready" || !roster.userId) return { status: "unknown", reason: "ยังโหลดห้องเรียนไม่สำเร็จ" };
  const roomIds = roster.data.map((r) => r.id);
  const students = await listStudents(client, roomIds, { expectedUserId: roster.userId });
  if (students.status === "error" || students.status === "unauthenticated" || students.status === "forbidden") {
    return { status: "error", message: students.message || "โหลดรายชื่อนักเรียนไม่สำเร็จ" };
  }
  const rows = await fetchReportAttendance(client, roomIds, students.data.map((s) => s.id), from, to);
  if (rows.error || !rows.data) return { status: "error", message: rows.error?.message || "โหลดการเช็คชื่อไม่สำเร็จ" };
  return { status: "ready", from, to, ...summarizeWatchList(roster.data, students.data, rows.data) };
}
