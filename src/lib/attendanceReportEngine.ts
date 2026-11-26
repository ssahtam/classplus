import type { SupabaseClient } from "@supabase/supabase-js";
import type { RosterResult, RosterRoom, RosterStudent } from "@/lib/roster/types";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";

/**
 * SYSTEM-2A: อ่านการเช็คชื่อของรายงานให้ครบทุกหน้า (ตัวกรองเดิม: ห้อง + นักเรียน + ช่วงวัน)
 * เรียง date → student_id → classroom_id (unique student_id,date) ; หน้าใดล้ม/ไม่ครบ → error ไม่คืนผลบางส่วน
 */
export async function fetchReportAttendance(
  client: SupabaseClient,
  roomIds: string[],
  studentIds: string[],
  fromDate: string,
  toDate: string
): Promise<{ data: any[] | null; error: { message: string } | null }> {
  if (roomIds.length === 0 || studentIds.length === 0) return { data: [], error: null };
  const paged = await fetchAllPages<{ student_id?: unknown; classroom_id?: unknown; date?: unknown }>(
    (from, to) =>
      client
        .from("attendance")
        .select("student_id, classroom_id, date, status", { count: "exact" })
        .in("classroom_id", roomIds)
        .in("student_id", studentIds)
        .gte("date", fromDate)
        .lte("date", toDate)
        .order("date", { ascending: true })
        .order("student_id", { ascending: true })
        .order("classroom_id", { ascending: true })
        .range(from, to),
    { keyOf: (row) => `${String(row?.student_id)}|${String(row?.date)}|${String(row?.classroom_id)}` }
  );
  if (!paged.ok) return { data: null, error: { message: "โหลดข้อมูลการเช็คชื่อไม่ครบ/ไม่สำเร็จ" } };
  return { data: paged.rows, error: null };
}

export type AttendanceStatus = "present" | "absent" | "leave" | "late";

export interface ReportClassroom {
  id: string;
  roomName: string;
  subjectName: string;
}

export interface ReportStudent {
  id: string;
  classroomId: string;
  number: number;
  name: string;
  points: number;
}

export interface AttendanceRecord {
  student_id: string;
  classroom_id: string;
  date: string;
  status: AttendanceStatus;
}

export interface StudentSummary {
  student: ReportStudent;
  present: number;
  absent: number;
  leave: number;
  late: number;
  recordedDays: number;
  attendanceRate: number | null;
}

export interface ReportTotals {
  present: number;
  absent: number;
  leave: number;
  late: number;
  points: number;
  recordedDays: number;
}

export const normalizeAttendanceStatus = (status: string): AttendanceStatus | null => {
  switch (status.trim().toLowerCase()) {
    case "present":
    case "มา":
    case "มาเรียน":
    case "เข้าเรียน":
      return "present";
    case "absent":
    case "ขาด":
      return "absent";
    case "leave":
    case "ลา":
      return "leave";
    case "late":
    case "สาย":
    case "มาสาย":
    case "มาสายเรียน":
      return "late";
    default:
      return null;
  }
};

export function isExplicitDemoMode(options?: {
  search?: string;
  storageFlag?: boolean;
  envFlag?: boolean;
}): boolean {
  if (options?.envFlag) return true;
  if (options?.storageFlag) return true;
  if (options?.search) {
    const params = new URLSearchParams(options.search);
    if (params.get("demo") === "true" || params.get("mode") === "demo") return true;
  }
  if (typeof window !== "undefined") {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("demo") === "true" || params.get("mode") === "demo") return true;
      if (window.localStorage.getItem("classplus_demo_mode") === "true") return true;
    } catch {
      // ignore
    }
  }
  if (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_DEMO_MODE === "true") {
    return true;
  }
  return false;
}

export function validateApiPayload<T>(payload: unknown, entityName: string): T[] {
  if (!payload || typeof payload !== "object") {
    throw new Error(`ข้อมูล${entityName}ที่ได้รับจากเซิร์ฟเวอร์มีรูปแบบไม่ถูกต้อง (ไม่ใช่ JSON Object)`);
  }
  const obj = payload as { success?: boolean; error?: string; data?: unknown };
  if (obj.success === false) {
    throw new Error(obj.error || `เกิดข้อผิดพลาดในการโหลดข้อมูล${entityName}`);
  }
  if (!Array.isArray(obj.data)) {
    throw new Error(`โครงสร้างข้อมูล${entityName}ไม่ถูกต้อง (data ต้องเป็น array)`);
  }
  return obj.data as T[];
}

export function filterAttendanceLogs(
  logs: Array<{
    studentId: string;
    classId?: string;
    status: string;
    date: string;
  }>,
  filters: {
    studentIds: Set<string>;
    classroomId?: string;
    fromDate: string;
    toDate: string;
  }
): AttendanceRecord[] {
  return logs
    .filter((log) => {
      if (!log || !log.studentId || !filters.studentIds.has(String(log.studentId))) return false;
      if (filters.classroomId && log.classId && log.classId !== filters.classroomId) return false;
      const logDate = String(log.date || "").slice(0, 10);
      return logDate >= filters.fromDate && logDate <= filters.toDate;
    })
    .flatMap((log) => {
      const st = normalizeAttendanceStatus(String(log.status));
      if (!st) return [];
      return [
        {
          student_id: String(log.studentId),
          classroom_id: String(log.classId || filters.classroomId || ""),
          date: String(log.date).slice(0, 10),
          status: st,
        },
      ];
    });
}

export function summarizeAttendance(records: ReadonlyArray<{status: AttendanceStatus}>) {
  const counts = {present: 0, absent: 0, leave: 0, late: 0};
  for (const {status} of records) {
    if (Object.hasOwn(counts, status)) counts[status]++;
  }
  const recordedDays = counts.present + counts.absent + counts.leave + counts.late;
  return {
    ...counts, recordedDays,
    attendanceRate: recordedDays === 0 ? null : ((counts.present + counts.late) / recordedDays) * 100,
  };
}

export function calculateStudentSummaries(
  students: ReportStudent[],
  attendance: AttendanceRecord[]
): StudentSummary[] {
  return students.map((student) => {
    const records = attendance.filter(
      (record) => record.student_id === student.id && record.classroom_id === student.classroomId
    );
    return { student, ...summarizeAttendance(records) };
  });
}

export function calculateReportTotals(summaries: StudentSummary[]): ReportTotals {
  return summaries.reduce(
    (result, row) => ({
      present: result.present + row.present,
      absent: result.absent + row.absent,
      leave: result.leave + row.leave,
      late: result.late + row.late,
      points: result.points + row.student.points,
      recordedDays: result.recordedDays + row.recordedDays,
    }),
    { present: 0, absent: 0, leave: 0, late: 0, points: 0, recordedDays: 0 }
  );
}

export interface ProcessReportLoadInput {
  isDemo: boolean;
  demoRoom?: ReportClassroom;
  demoStudentsApi?: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
  demoAttendanceApi?: () => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
  supabaseQuery?: {
    /** legacy path เท่านั้น (เมื่อไม่ส่ง roster) */
    getClassrooms?: () => Promise<{ data: any[] | null; error: { message: string } | null }>;
    /** legacy path เท่านั้น (เมื่อไม่ส่ง roster) */
    getStudents?: (selectedClassIds: string[]) => Promise<{ data: any[] | null; error: { message: string } | null }>;
    getAttendance: (
      selectedClassIds: string[],
      studentIds: string[],
      fromDate: string,
      toDate: string
    ) => Promise<{ data: any[] | null; error: { message: string } | null }>;
  };
  /** SYSTEM-2 B1: ห้อง/นักเรียนจาก Roster contract (มีแล้วใช้แทน getClassrooms/getStudents) */
  roster?: {
    listRooms: () => Promise<RosterResult<RosterRoom>>;
    listStudents: (roomIds: string[]) => Promise<RosterResult<RosterStudent>>;
  };
  selectedClassId: string;
  fromDate: string;
  toDate: string;
}

export type ReportAccessState = "ok" | "unauthenticated" | "forbidden";

export interface ProcessReportLoadResult {
  classrooms: ReportClassroom[];
  students: ReportStudent[];
  attendance: AttendanceRecord[];
  errorMessage: string | null;
  /** มีเฉพาะเส้นทาง roster: unauthenticated = ต้องเข้าสู่ระบบ, forbidden = ห้องที่เลือกไม่ใช่ของบัญชีนี้ */
  accessState?: ReportAccessState;
  /** บัญชีที่ข้อมูลชุดนี้เป็นของ (ใช้ทิ้งผลของบัญชีก่อนหน้า) */
  userId?: string | null;
}

async function processRosterReportLoad(
  input: ProcessReportLoadInput & { roster: NonNullable<ProcessReportLoadInput["roster"]> }
): Promise<ProcessReportLoadResult> {
  const { roster, selectedClassId, fromDate, toDate } = input;
  const empty = { classrooms: [], students: [], attendance: [] };

  const rooms = await roster.listRooms();
  if (rooms.status === "unauthenticated") {
    return { ...empty, errorMessage: rooms.message || "ต้องเข้าสู่ระบบ", accessState: "unauthenticated", userId: null };
  }
  if (rooms.status === "error" || rooms.status === "forbidden") {
    return { ...empty, errorMessage: rooms.message || "โหลดข้อมูลห้องเรียนไม่สำเร็จ", accessState: "ok", userId: rooms.userId };
  }
  if (rooms.source !== "supabase") {
    return { ...empty, errorMessage: "แหล่งข้อมูลห้องเรียนไม่ถูกต้อง", accessState: "ok", userId: rooms.userId };
  }
  if (rooms.status === "empty") {
    return { ...empty, errorMessage: null, accessState: "ok", userId: rooms.userId };
  }

  const roomList: ReportClassroom[] = rooms.data.map((room) => ({
    id: room.id,
    roomName: room.roomName,
    subjectName: room.subjectName,
  }));
  const selectedClassIds = selectedClassId === "all" ? roomList.map((r) => r.id) : [selectedClassId];

  const students = await roster.listStudents(selectedClassIds);
  // SYSTEM-2A: ประเมิน status ก่อน identity — error (เช่น auth server ล่ม, userId=null) ต้องเป็น error ไม่ใช่ "session หาย"
  if (students.status === "error") {
    return { ...empty, classrooms: roomList, errorMessage: students.message || "โหลดรายชื่อนักเรียนไม่สำเร็จ", accessState: "ok", userId: rooms.userId };
  }
  if (students.status === "unauthenticated") {
    return { ...empty, errorMessage: students.message || "ต้องเข้าสู่ระบบ", accessState: "unauthenticated", userId: null };
  }
  // ready/empty/forbidden ต้องเป็นของบัญชีเดียวกับที่โหลดห้อง มิฉะนั้นปฏิเสธทั้งชุด
  if (students.userId !== rooms.userId) {
    return { ...empty, errorMessage: "บัญชีที่เข้าสู่ระบบเปลี่ยนไป กรุณาเข้าสู่ระบบใหม่", accessState: "unauthenticated", userId: null };
  }
  if (students.status === "forbidden") {
    return {
      ...empty,
      classrooms: roomList,
      errorMessage: students.message || "ไม่มีสิทธิ์เข้าถึงห้องเรียนที่เลือก",
      accessState: "forbidden",
      userId: rooms.userId,
    };
  }
  if (students.status === "empty") {
    return { ...empty, classrooms: roomList, errorMessage: null, accessState: "ok", userId: rooms.userId };
  }

  const studentList: ReportStudent[] = students.data.map((student) => ({
    id: student.id,
    classroomId: student.roomId,
    number: student.number,
    name: student.name,
    points: student.points,
  }));

  if (!input.supabaseQuery) {
    return { ...empty, classrooms: roomList, errorMessage: "ไม่ได้เชื่อมต่อฐานข้อมูล", accessState: "ok", userId: rooms.userId };
  }
  const { data: attendanceData, error: attendanceError } = await input.supabaseQuery.getAttendance(
    selectedClassIds,
    studentList.map((s) => s.id),
    fromDate,
    toDate
  );
  if (attendanceError || !Array.isArray(attendanceData)) {
    return {
      classrooms: roomList,
      students: studentList,
      attendance: [],
      errorMessage: attendanceError?.message || "โครงสร้างข้อมูลการเช็คชื่อไม่ถูกต้อง (data ไม่ใช่ array)",
      accessState: "ok",
      userId: rooms.userId,
    };
  }
  const studentIdSet = new Set(studentList.map((s) => s.id));
  const roomIdSet = new Set(selectedClassIds);
  const records = attendanceData.flatMap((record) => {
    const status = normalizeAttendanceStatus(String(record.status));
    if (!status) return [];
    const studentId = String(record.student_id);
    const classroomId = String(record.classroom_id);
    if (!studentIdSet.has(studentId) || !roomIdSet.has(classroomId)) return [];
    return [{ student_id: studentId, classroom_id: classroomId, date: record.date, status }];
  });
  return { classrooms: roomList, students: studentList, attendance: records, errorMessage: null, accessState: "ok", userId: rooms.userId };
}

export async function processReportLoad(
  input: ProcessReportLoadInput
): Promise<ProcessReportLoadResult> {
  const { isDemo, selectedClassId, fromDate, toDate } = input;

  if (isDemo) {
    if (!input.demoStudentsApi || !input.demoAttendanceApi || !input.demoRoom) {
      return {
        classrooms: [],
        students: [],
        attendance: [],
        errorMessage: "การกำหนดค่าโหมดเดโมไม่สมบูรณ์",
      };
    }
    const [stuRes, attRes] = await Promise.all([
      input.demoStudentsApi(),
      input.demoAttendanceApi(),
    ]);

    if (!stuRes.ok) {
      const errJson = (await stuRes.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errJson?.error || `โหลดข้อมูลนักเรียนไม่สำเร็จ (HTTP ${stuRes.status})`);
    }
    const stuJson = await stuRes.json().catch(() => null);
    const stuData = validateApiPayload<any>(stuJson, "นักเรียน");

    if (!attRes.ok) {
      const errJson = (await attRes.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errJson?.error || `โหลดข้อมูลการเช็คชื่อไม่สำเร็จ (HTTP ${attRes.status})`);
    }
    const attJson = await attRes.json().catch(() => null);
    const attData = validateApiPayload<any>(attJson, "การเช็คชื่อ");

    const demoRoom = input.demoRoom;
    const isClassSelected = selectedClassId === "all" || selectedClassId === demoRoom.id;
    if (!isClassSelected) {
      return {
        classrooms: [demoRoom],
        students: [],
        attendance: [],
        errorMessage: null,
      };
    }

    const activeStudents: ReportStudent[] = stuData.map((s: any, idx: number) => ({
      id: String(s.id),
      classroomId: demoRoom.id,
      number: Number(s.number ?? idx + 1),
      name: String(s.name),
      points: Number(s.points ?? 0),
    }));

    const studentIdSet = new Set(activeStudents.map((s) => s.id));
    const records = filterAttendanceLogs(attData, {
      studentIds: studentIdSet,
      classroomId: demoRoom.id,
      fromDate,
      toDate,
    });

    return {
      classrooms: [demoRoom],
      students: activeStudents,
      attendance: records,
      errorMessage: null,
    };
  }

  // Non-Demo Mode via Roster contract (SYSTEM-2 B1)
  if (input.roster) {
    return processRosterReportLoad({ ...input, roster: input.roster });
  }

  // Non-Demo Mode (Supabase, legacy query path)
  if (!input.supabaseQuery?.getClassrooms || !input.supabaseQuery.getStudents) {
    return {
      classrooms: [],
      students: [],
      attendance: [],
      errorMessage: "ไม่ได้เชื่อมต่อฐานข้อมูล",
    };
  }

  const { data: classroomData, error: classroomError } = await input.supabaseQuery.getClassrooms();
  if (classroomError) {
    return {
      classrooms: [],
      students: [],
      attendance: [],
      errorMessage: classroomError.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลห้องเรียนจากฐานข้อมูล",
    };
  }

  if (!Array.isArray(classroomData)) {
    return {
      classrooms: [],
      students: [],
      attendance: [],
      errorMessage: "โครงสร้างข้อมูลห้องเรียนไม่ถูกต้อง (data ไม่ใช่ array)",
    };
  }

  const roomList: ReportClassroom[] = classroomData.map((room) => ({
    id: String(room.id),
    roomName: room.room_name,
    subjectName: room.subject_name,
  }));

  if (roomList.length === 0) {
    return {
      classrooms: [],
      students: [],
      attendance: [],
      errorMessage: null,
    };
  }

  const selectedClassIds = selectedClassId === "all"
    ? roomList.map((r) => r.id)
    : roomList.filter((r) => r.id === selectedClassId).map((r) => r.id);

  if (selectedClassIds.length === 0 || (selectedClassId !== "all" && selectedClassIds[0] !== selectedClassId)) {
    return {
      classrooms: roomList,
      students: [],
      attendance: [],
      errorMessage: null,
    };
  }

  const { data: studentData, error: studentError } = await input.supabaseQuery.getStudents(selectedClassIds);
  if (studentError) {
    return {
      classrooms: roomList,
      students: [],
      attendance: [],
      errorMessage: studentError.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลนักเรียนจากฐานข้อมูล",
    };
  }

  if (!Array.isArray(studentData)) {
    return {
      classrooms: roomList,
      students: [],
      attendance: [],
      errorMessage: "โครงสร้างข้อมูลนักเรียนไม่ถูกต้อง (data ไม่ใช่ array)",
    };
  }

  const studentList: ReportStudent[] = studentData.map((student) => ({
    id: String(student.id),
    classroomId: String(student.classroom_id),
    number: student.number,
    name: student.name,
    points: student.points,
  }));

  // ห้องจริงไม่มีนักเรียน: คงห้องเดิม และรายชื่อว่าง (ไม่เปลี่ยนไปเดโม)
  if (studentList.length === 0) {
    return {
      classrooms: roomList,
      students: [],
      attendance: [],
      errorMessage: null,
    };
  }

  const studentIds = studentList.map((s) => s.id);
  const { data: attendanceData, error: attendanceError } = await input.supabaseQuery.getAttendance(
    selectedClassIds,
    studentIds,
    fromDate,
    toDate
  );

  if (attendanceError) {
    return {
      classrooms: roomList,
      students: studentList,
      attendance: [],
      errorMessage: attendanceError.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลการเช็คชื่อจากฐานข้อมูล",
    };
  }

  if (!Array.isArray(attendanceData)) {
    return {
      classrooms: roomList,
      students: studentList,
      attendance: [],
      errorMessage: "โครงสร้างข้อมูลการเช็คชื่อไม่ถูกต้อง (data ไม่ใช่ array)",
    };
  }

  const records = attendanceData.flatMap((record) => {
    const status = normalizeAttendanceStatus(String(record.status));
    if (!status) return [];
    return [{
      student_id: String(record.student_id),
      classroom_id: String(record.classroom_id),
      date: record.date,
      status,
    }];
  });

  return {
    classrooms: roomList,
    students: studentList,
    attendance: records,
    errorMessage: null,
  };
}
