// 📌 หน้าที่: อ่านรายชื่อห้อง/นักเรียนจาก Supabase ด้วย client ที่ยืนยันตัวตนของผู้ใช้ (B1 Roster contract)
// - ใช้ client ของผู้ใช้เท่านั้น (cookie session) ห้ามใช้ service-role
// - ขอบเขตบัญชีตาม schema.sql: classrooms.user_id = เจ้าของ, students.classroom_id → classrooms.id
// - กรอง user_id ซ้ำกับ RLS เพื่อไม่พึ่ง RLS อย่างเดียว (ยังไม่ยืนยัน Live RLS)
// - อ่านอย่างเดียว ไม่มีการเขียน ไม่มี fallback เป็น demo
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import type {
  RosterOptions,
  RosterResult,
  RosterRoom,
  RosterRoomSummary,
  RosterStudent,
} from "./types";

export const ROSTER_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROOM_COLUMNS = "id, room_name, subject_name";
const STUDENT_COLUMNS = "id, classroom_id, number, name, points";

type AuthResolution =
  | { kind: "user"; userId: string }
  | { kind: "unauthenticated"; message: string }
  | { kind: "error"; message: string };

/** SYSTEM-8A: หลักฐาน scope ของผล listStudents — เก็บนอกตัวผล (แก้/คัดลอกผลแล้วไม่ติดไป) */
export interface VerifiedStudentScope {
  readonly userId: string;
  /** ห้องที่ตรวจความเป็นเจ้าของแล้วและดึงรายชื่อครบ */
  readonly roomIds: readonly string[];
  /** รหัสนักเรียนของแต่ละห้อง ณ ตอนดึง (ห้องว่าง = []) */
  readonly studentIdsByRoom: ReadonlyMap<string, readonly string[]>;
}
const STUDENT_SCOPES = new WeakMap<object, VerifiedStudentScope>();

function withScope(res: RosterResult<RosterStudent>, userId: string, roomIds: string[]): RosterResult<RosterStudent> {
  const byRoom = new Map<string, string[]>(roomIds.map((id) => [id, []]));
  for (const s of res.data) byRoom.get(s.roomId)?.push(s.id);
  res.verifiedRoomIds = [...roomIds];
  STUDENT_SCOPES.set(res, Object.freeze({ userId, roomIds: Object.freeze([...roomIds]), studentIdsByRoom: byRoom }));
  return res;
}

/** scope ที่ตรวจแล้วของผลที่ listStudents สร้างเอง — ผลที่สร้าง/คัดลอกจากที่อื่น = null */
export function verifiedStudentScope(res: RosterResult<RosterStudent> | null | undefined): VerifiedStudentScope | null {
  return res && typeof res === "object" ? STUDENT_SCOPES.get(res) ?? null : null;
}

function result<T>(partial: Omit<RosterResult<T>, "data" | "source"> & { data?: T[] }): RosterResult<T> {
  return { source: "supabase", data: [], ...partial };
}

/** ยืนยันตัวตนจาก client ตัวเดียวกับที่ใช้ query (getUser ตรวจกับ Auth server ไม่ใช่แค่อ่าน cookie) */
export async function resolveRosterUser(
  client: SupabaseClient,
  options: RosterOptions = {}
): Promise<AuthResolution> {
  let userId: string | null = null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error) {
      const name = String((error as { name?: string }).name ?? "");
      const status = Number((error as { status?: number }).status ?? 0);
      if (name === "AuthSessionMissingError" || status === 401 || status === 403) {
        return { kind: "unauthenticated", message: "ต้องเข้าสู่ระบบก่อนดูข้อมูลห้องเรียน" };
      }
      return { kind: "error", message: "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ" };
    }
    userId = data.user?.id ?? null;
  } catch {
    return { kind: "error", message: "ตรวจสอบการเข้าสู่ระบบไม่สำเร็จ" };
  }
  if (!userId || !ROSTER_UUID_REGEX.test(userId)) {
    return { kind: "unauthenticated", message: "ต้องเข้าสู่ระบบก่อนดูข้อมูลห้องเรียน" };
  }
  if (options.expectedUserId !== undefined && options.expectedUserId !== userId) {
    return { kind: "unauthenticated", message: "บัญชีที่เข้าสู่ระบบเปลี่ยนไป กรุณาเข้าสู่ระบบใหม่" };
  }
  return { kind: "user", userId };
}

function toRoom(row: unknown): RosterRoom | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  return {
    id: r.id,
    roomName: typeof r.room_name === "string" ? r.room_name : "",
    subjectName: typeof r.subject_name === "string" ? r.subject_name : "",
  };
}

function toStudent(row: unknown): RosterStudent | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id || typeof r.classroom_id !== "string") return null;
  const number = Number(r.number);
  const points = Number(r.points);
  return {
    id: r.id,
    roomId: r.classroom_id,
    number: Number.isFinite(number) ? number : 0,
    name: typeof r.name === "string" ? r.name : "",
    points: Number.isFinite(points) ? points : 0,
  };
}

function rowKey(row: unknown): string {
  return String((row as { id?: unknown } | null)?.id ?? "");
}

async function fetchOwnedRooms(
  client: SupabaseClient,
  userId: string
): Promise<{ rooms: RosterRoom[] } | { error: string }> {
  // ทุกหน้ากรองเจ้าของ; เรียง room_name แล้ว id (ตัวตัดสินชื่อห้องซ้ำ)
  const paged = await fetchAllPages<unknown>(
    (from, to) =>
      client
        .from("classrooms")
        .select(ROOM_COLUMNS, { count: "exact" })
        .eq("user_id", userId)
        .order("room_name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    { keyOf: rowKey }
  );
  if (!paged.ok) {
    return { error: paged.reason === "malformed" ? "โครงสร้างข้อมูลห้องเรียนไม่ถูกต้อง" : "โหลดข้อมูลห้องเรียนไม่ครบ/ไม่สำเร็จ" };
  }
  const rooms: RosterRoom[] = [];
  for (const row of paged.rows) {
    const room = toRoom(row);
    if (!room) return { error: "โครงสร้างข้อมูลห้องเรียนไม่ถูกต้อง" };
    rooms.push(room);
  }
  return { rooms };
}

async function fetchStudentsOfRooms(
  client: SupabaseClient,
  roomIds: string[]
): Promise<{ students: RosterStudent[] } | { error: string }> {
  if (roomIds.length === 0) return { students: [] };
  // ทุกหน้ากรองเฉพาะห้องที่ตรวจสิทธิ์แล้ว; เรียง number → classroom_id → id (เลขที่ซ้ำข้ามห้อง)
  const paged = await fetchAllPages<unknown>(
    (from, to) =>
      client
        .from("students")
        .select(STUDENT_COLUMNS, { count: "exact" })
        .in("classroom_id", roomIds)
        .order("number", { ascending: true })
        .order("classroom_id", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    { keyOf: rowKey }
  );
  if (!paged.ok) {
    return { error: paged.reason === "malformed" ? "โครงสร้างข้อมูลนักเรียนไม่ถูกต้อง" : "โหลดรายชื่อนักเรียนไม่ครบ/ไม่สำเร็จ" };
  }
  const allowed = new Set(roomIds);
  const students: RosterStudent[] = [];
  for (const row of paged.rows) {
    const student = toStudent(row);
    if (!student) return { error: "โครงสร้างข้อมูลนักเรียนไม่ถูกต้อง" };
    // ป้องกันซ้ำชั้น: แถวที่ไม่ใช่ห้องที่ตรวจสิทธิ์แล้วจะไม่ถูกส่งต่อ
    if (allowed.has(student.roomId)) students.push(student);
  }
  return { students };
}

/** ห้องทั้งหมดของบัญชีที่เข้าสู่ระบบ */
export async function listRooms(
  client: SupabaseClient,
  options: RosterOptions = {}
): Promise<RosterResult<RosterRoom>> {
  const auth = await resolveRosterUser(client, options);
  if (auth.kind !== "user") {
    return result({ status: auth.kind, userId: null, message: auth.message });
  }
  const owned = await fetchOwnedRooms(client, auth.userId);
  if ("error" in owned) return result({ status: "error", userId: auth.userId, message: owned.error });
  return result({
    status: owned.rooms.length ? "ready" : "empty",
    userId: auth.userId,
    data: owned.rooms,
  });
}

/**
 * รายชื่อนักเรียนของห้องที่ขอ ("all" = ทุกห้องของบัญชี)
 * ห้องที่ขอต้องเป็นของบัญชีนี้ทั้งหมด มิฉะนั้น forbidden และไม่คืนนักเรียนเลย
 */
export async function listStudents(
  client: SupabaseClient,
  roomIds: string[] | "all",
  options: RosterOptions = {}
): Promise<RosterResult<RosterStudent>> {
  const auth = await resolveRosterUser(client, options);
  if (auth.kind !== "user") {
    return result({ status: auth.kind, userId: null, message: auth.message });
  }
  const owned = await fetchOwnedRooms(client, auth.userId);
  if ("error" in owned) return result({ status: "error", userId: auth.userId, message: owned.error });
  const ownedIds = owned.rooms.map((room) => room.id);

  let targetIds: string[];
  if (roomIds === "all") {
    targetIds = ownedIds;
  } else {
    const requested = [...new Set(roomIds)];
    if (requested.length === 0) {
      // ไม่ได้ขอห้องใด = ไม่ได้ตรวจห้องใด (scope ว่าง)
      return withScope(result<RosterStudent>({ status: "empty", userId: auth.userId }), auth.userId, []);
    }
    const denied = requested.filter((id) => !ROSTER_UUID_REGEX.test(id) || !ownedIds.includes(id));
    if (denied.length) {
      return result({
        status: "forbidden",
        userId: auth.userId,
        message: "ไม่มีสิทธิ์เข้าถึงห้องเรียนที่เลือก",
        deniedRoomIds: denied,
      });
    }
    targetIds = requested;
  }

  const fetched = await fetchStudentsOfRooms(client, targetIds);
  if ("error" in fetched) return result({ status: "error", userId: auth.userId, message: fetched.error });
  return withScope(
    result<RosterStudent>({
      status: fetched.students.length ? "ready" : "empty",
      userId: auth.userId,
      data: fetched.students,
    }),
    auth.userId,
    targetIds
  );
}

/** ห้องทั้งหมดของบัญชี + จำนวนนักเรียนจริงต่อห้อง (หน้าแรก) */
export async function listRoomSummaries(
  client: SupabaseClient,
  options: RosterOptions = {}
): Promise<RosterResult<RosterRoomSummary>> {
  const auth = await resolveRosterUser(client, options);
  if (auth.kind !== "user") {
    return result({ status: auth.kind, userId: null, message: auth.message });
  }
  const owned = await fetchOwnedRooms(client, auth.userId);
  if ("error" in owned) return result({ status: "error", userId: auth.userId, message: owned.error });
  if (owned.rooms.length === 0) return result({ status: "empty", userId: auth.userId });

  const fetched = await fetchStudentsOfRooms(client, owned.rooms.map((room) => room.id));
  if ("error" in fetched) return result({ status: "error", userId: auth.userId, message: fetched.error });
  const counts = new Map<string, number>();
  for (const student of fetched.students) {
    counts.set(student.roomId, (counts.get(student.roomId) ?? 0) + 1);
  }
  return result({
    status: "ready",
    userId: auth.userId,
    data: owned.rooms.map((room) => ({ ...room, studentCount: counts.get(room.id) ?? 0 })),
  });
}
