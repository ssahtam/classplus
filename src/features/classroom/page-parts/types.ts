// 📌 หน้าที่: ชนิดข้อมูลของหน้าห้องเรียน (ย้ายจาก app/dashboard/classroom/page.tsx — PHASE-1 แยกไฟล์ ไม่เปลี่ยนพฤติกรรม)
export type AttendanceStatus = "present" | "absent" | "leave" | "late" | null;
export type LeaveSubType = "ลากิจ" | "ลาป่วย";

export interface Classroom {
  id: string;
  roomName: string;
  subjectName: string;
  isHomeroom?: boolean;
  buildingRoom?: string;
  gradeLevel?: string;
  colorTag?: string;
  pin?: string;
}

export interface Student {
  id: string;
  classId: string;
  name: string;
  number: number;
  studentCode?: string;
  points: number;
  avatar: string;
  photo?: string;
  gender?: "male" | "female";
  attendanceStatus?: AttendanceStatus;
}


export type ClassroomViewMode = "grid" | "radial_stage" | "seating" | "table" | "overview" | "teams" | "mascot_stage" | "projector";
export type StudentSortMode = "number" | "points_desc" | "name";
export type AttendanceFilter = "all" | "present" | "absent" | "leave" | "late" | "unchecked";

export interface AttendanceRecord {
  student_id: string;
  date: string;
  status: Exclude<AttendanceStatus, null>;
}

export interface StudentAttendanceSummary {
  student: Student;
  present: number;
  absent: number;
  leave: number;
  late: number;
  attendanceRate: number | null;
}

export const formatAttendanceDate = (date: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid attendance date: ${date}`);
  return `${match[1]}-${match[2]}-${match[3]}`;
};

export type RoutineKey = "milk" | "teeth" | "lunch" | "saving" | "cleaning";
