import {
  INITIAL_DEMO_CLASSROOMS,
  INITIAL_DEMO_STUDENTS,
  type DemoClassroomItem,
  type DemoStudentItem,
} from "./demo-classroom-data";

export interface ServerClassroomRecord extends DemoClassroomItem {
  pin: string;
  teacherName?: string;
  teacherId?: string;
  updatedAt?: number;
}

export interface ServerAttendanceRecord {
  studentId: string;
  classId?: string;
  status: "present" | "late" | "leave" | "absent";
  leaveSubType?: "ลากิจ" | "ลาป่วย" | null;
  date: string;
  updatedAt: string;
}

interface ClassroomServerStoreData {
  classrooms: ServerClassroomRecord[];
  students: DemoStudentItem[];
  attendanceLogs: ServerAttendanceRecord[];
}

declare global {
  // eslint-disable-next-line no-var
  var __classroomServerStore_v1: ClassroomServerStoreData | undefined;
}

function computeDefaultPin(roomName: string): string {
  if (!roomName) return "5101";
  const clean = roomName.trim();
  if (clean.includes("5/1")) return "5101";
  if (clean.includes("5/2")) return "5102";
  if (clean.includes("5/3")) return "5103";
  if (clean.includes("ม.1/1")) return "7101";
  if (clean.includes("ม.1/2")) return "7102";
  if (clean.includes("ม.2/1")) return "8101";
  if (clean.includes("ม.3/1")) return "9101";

  const match = clean.match(/([ปอมอ-๙a-zA-Z]+)?\s*([0-9]+)\s*[\/\-]\s*([0-9]+)/);
  if (match) {
    const prefix = match[1] || "";
    const grade = parseInt(match[2], 10);
    const room = parseInt(match[3], 10);
    let gradeDigit = grade % 10;
    if (prefix.includes("ม")) {
      gradeDigit = (6 + grade) % 10;
    }
    const roomDigit = Math.min(9, Math.max(1, room % 10));
    return `${gradeDigit}${roomDigit}01`;
  }

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 9000;
  }
  return String(1000 + Math.abs(hash));
}

function getInitialStore(): ClassroomServerStoreData {
  if (!globalThis.__classroomServerStore_v1) {
    globalThis.__classroomServerStore_v1 = {
      classrooms: INITIAL_DEMO_CLASSROOMS.map((cls) => ({
        ...cls,
        pin: (cls as unknown as { pin?: string }).pin || computeDefaultPin(cls.roomName),
        updatedAt: Date.now(),
      })),
      students: [...INITIAL_DEMO_STUDENTS],
      attendanceLogs: [],
    };
  }
  if (!globalThis.__classroomServerStore_v1.attendanceLogs) {
    globalThis.__classroomServerStore_v1.attendanceLogs = [];
  }
  return globalThis.__classroomServerStore_v1;
}

export function getServerClassrooms(): ServerClassroomRecord[] {
  return getInitialStore().classrooms;
}

export function getServerStudents(classId?: string): DemoStudentItem[] {
  const all = getInitialStore().students;
  if (!classId) return all;
  return all.filter((s) => s.classId === classId);
}

export function upsertServerClassrooms(
  incoming: (DemoClassroomItem & { pin?: string; teacherName?: string; teacherId?: string })[]
): ServerClassroomRecord[] {
  const store = getInitialStore();
  const byId = new Map<string, ServerClassroomRecord>();

  for (const existing of store.classrooms) {
    byId.set(existing.id, existing);
  }

  for (const item of incoming) {
    if (!item || !item.id) continue;
    const prev = byId.get(item.id);
    const resolvedPin =
      item.pin || prev?.pin || computeDefaultPin(item.roomName);
    byId.set(item.id, {
      ...prev,
      ...item,
      pin: resolvedPin,
      updatedAt: Date.now(),
    });
  }

  store.classrooms = Array.from(byId.values());
  return store.classrooms;
}

export function updateServerClassroomPin(classId: string, newPin: string): ServerClassroomRecord | null {
  const store = getInitialStore();
  let updated: ServerClassroomRecord | null = null;
  store.classrooms = store.classrooms.map((cls) => {
    if (cls.id === classId) {
      updated = { ...cls, pin: newPin, updatedAt: Date.now() };
      return updated;
    }
    return cls;
  });
  return updated;
}

export function upsertServerStudents(incoming: DemoStudentItem[]): DemoStudentItem[] {
  const store = getInitialStore();
  const byId = new Map<string, DemoStudentItem>();

  for (const existing of store.students) {
    byId.set(existing.id, existing);
  }

  for (const stu of incoming) {
    if (!stu || !stu.id) continue;
    byId.set(stu.id, {
      ...byId.get(stu.id),
      ...stu,
    });
  }

  store.students = Array.from(byId.values());
  return store.students;
}

export function findServerClassroomByPin(pin: string): {
  classroom: ServerClassroomRecord;
  students: DemoStudentItem[];
} | null {
  const cleanPin = pin.trim().replace(/\D/g, "");
  if (!cleanPin) return null;
  const store = getInitialStore();
  const matched = store.classrooms.find((c) => c.pin === cleanPin);
  if (!matched) return null;
  const students = store.students.filter(
    (s) => s.classId === matched.id || s.classId === matched.roomName
  );
  return { classroom: matched, students };
}

export function updateServerStudentById(
  studentId: string,
  patch: Partial<DemoStudentItem>
): DemoStudentItem | null {
  const store = getInitialStore();
  let updated: DemoStudentItem | null = null;
  store.students = store.students.map((stu) => {
    if (stu.id === studentId) {
      updated = { ...stu, ...patch, id: stu.id };
      return updated;
    }
    return stu;
  });
  return updated;
}

export function deleteServerStudentById(studentId: string): boolean {
  const store = getInitialStore();
  const prevLen = store.students.length;
  store.students = store.students.filter((stu) => stu.id !== studentId);
  return store.students.length < prevLen;
}

export function recordServerAttendance(input: {
  studentId: string;
  status: "present" | "late" | "leave" | "absent";
  leaveSubType?: "ลากิจ" | "ลาป่วย" | null;
  date?: string;
}): ServerAttendanceRecord {
  const store = getInitialStore();
  const targetDate = input.date || new Date().toISOString().split("T")[0];
  const updatedAt = new Date().toISOString();

  let matchedClassId: string | undefined;
  store.students = store.students.map((stu) => {
    if (stu.id === input.studentId) {
      matchedClassId = stu.classId;
      return {
        ...stu,
        attendanceStatus: input.status,
      };
    }
    return stu;
  });

  const record: ServerAttendanceRecord = {
    studentId: input.studentId,
    classId: matchedClassId,
    status: input.status,
    leaveSubType: input.leaveSubType ?? null,
    date: targetDate,
    updatedAt,
  };

  const existingIdx = store.attendanceLogs.findIndex(
    (log) => log.studentId === input.studentId && log.date === targetDate
  );
  if (existingIdx >= 0) {
    store.attendanceLogs[existingIdx] = record;
  } else {
    store.attendanceLogs.push(record);
  }

  return record;
}

export function getServerAttendanceLogs(filters?: {
  classId?: string;
  studentId?: string;
  date?: string;
}): ServerAttendanceRecord[] {
  const store = getInitialStore();
  return store.attendanceLogs.filter((log) => {
    if (filters?.classId && log.classId !== filters.classId) return false;
    if (filters?.studentId && log.studentId !== filters.studentId) return false;
    if (filters?.date && log.date !== filters.date) return false;
    return true;
  });
}
