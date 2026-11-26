// 📌 หน้าที่: คลังข้อมูลและการจัดการระบบแอดมินโรงเรียน (School Administrator Hub)
// รองรับ: การรวบรวม ปพ.5 ทั้งโรงเรียน, การจัดการสิทธิ์และบัญชีครู, สถิติ KPI ภาพรวม และสำรองข้อมูลบนคลาวด์

export interface SchoolAdminProfile {
  isRegistered: boolean;
  schoolName: string;
  affiliation: string; // เช่น "โรงเรียนประถมศึกษา", "สช. (เอกชน)", "อปท. (เทศบาล/อบจ.)"
  educationalServiceArea: string; // เช่น "เขตพื้นที่การศึกษา"
  province: string;
  adminName: string;
  adminPosition: string; // เช่น "ผู้อำนวยการสถานศึกษา", "รองผู้อำนวยการฝ่ายวิชาการ"
  phoneNumber: string;
  email: string;
  approxTeachers: number;
  licenseKey: string;
  registeredAt: string;
  expiresAt: string;
  planName: string;
  amountPaid: number;
  paymentMethod: "promptpay_qr" | "bank_transfer" | "official_invoice";
  slipImage?: string;
}

export interface SchoolTeacherMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  assignedRoom: string; // เช่น "ป.5/1"
  subjectGroup: string;
  role: "homeroom" | "subject_teacher" | "academic_head" | "deputy_director" | "director";
  roleLabel: string;
  status: "active" | "pending_invite" | "inactive";
  studentsCount: number;
  pp5Submitted: boolean;
  pp5SubmittedAt?: string;
  attendanceRate: number; // e.g. 96.5%
}

export interface SchoolGradebookSummary {
  id: string;
  roomName: string;
  gradeLevel: string; // "ป.1", "ป.2", ... "ป.6"
  homeroomTeacher: string;
  totalStudents: number;
  submittedSheets: number; // 0-5 sheets
  status: "complete" | "in_progress" | "not_submitted";
  lastUpdated: string;
  averageGpa: number;
  attendanceRate: number;
  downloadUrl?: string;
}

export interface SchoolCloudBackupLog {
  id: string;
  timestamp: string;
  fileSize: string;
  status: "success" | "running" | "failed";
  backupType: "auto_nightly" | "manual_admin";
  recordsCount: number;
}

export const SCHOOL_ADMIN_STORAGE_KEY = "classplus_school_admin_profile_v1";
export const SCHOOL_ADMIN_EVENT_NAME = "classplus_school_admin_updated";

export const DEFAULT_SCHOOL_ADMIN_PROFILE: SchoolAdminProfile = {
  isRegistered: false,
  schoolName: "โรงเรียนอนุบาลวัดสระแก้ว",
  affiliation: "โรงเรียนประถมศึกษา",
  educationalServiceArea: "สำนักงานเขตพื้นที่การศึกษาประถมศึกษา เขต ๑",
  province: "สระแก้ว",
  adminName: "ดร. สมเกียรติ ยิ่งยืน",
  adminPosition: "ผู้อำนวยการสถานศึกษา",
  phoneNumber: "081-234-5678",
  email: "admin@wat-sakaeo.ac.th",
  approxTeachers: 18,
  licenseKey: "SCH-2026-9901-8842",
  registeredAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
  planName: "Class+ School Admin (99 บ./ปี)",
  amountPaid: 99,
  paymentMethod: "promptpay_qr",
};

export const INITIAL_SCHOOL_TEACHERS: SchoolTeacherMember[] = [
  {
    id: "tch-1",
    name: "ครูสมศรี ใจดีเลิศ",
    email: "somsri@school.ac.th",
    phone: "089-765-4321",
    assignedRoom: "ป.1/1",
    subjectGroup: "ภาษาไทยและคณิตศาสตร์",
    role: "homeroom",
    roleLabel: "ครูประจำชั้น",
    status: "active",
    studentsCount: 22,
    pp5Submitted: true,
    pp5SubmittedAt: "2026-10-24 14:30",
    attendanceRate: 98.2,
  },
  {
    id: "tch-2",
    name: "ครูมานพ รักเรียน",
    email: "manop@school.ac.th",
    phone: "086-554-1234",
    assignedRoom: "ป.2/1",
    subjectGroup: "วิทยาศาสตร์และเทคโนโลยี",
    role: "homeroom",
    roleLabel: "ครูประจำชั้น",
    status: "active",
    studentsCount: 24,
    pp5Submitted: true,
    pp5SubmittedAt: "2026-10-25 10:15",
    attendanceRate: 97.5,
  },
  {
    id: "tch-3",
    name: "ครูปิยะดา วงศ์สุวรรณ",
    email: "piyada@school.ac.th",
    phone: "085-112-9988",
    assignedRoom: "ป.3/1",
    subjectGroup: "ภาษาอังกฤษ",
    role: "academic_head",
    roleLabel: "หัวหน้าฝ่ายวิชาการ",
    status: "active",
    studentsCount: 25,
    pp5Submitted: true,
    pp5SubmittedAt: "2026-10-25 16:40",
    attendanceRate: 96.8,
  },
  {
    id: "tch-4",
    name: "ครูธีรศักดิ์ มั่นคง",
    email: "teerasak@school.ac.th",
    phone: "084-332-1100",
    assignedRoom: "ป.4/1",
    subjectGroup: "คณิตศาสตร์",
    role: "homeroom",
    roleLabel: "ครูประจำชั้น",
    status: "active",
    studentsCount: 26,
    pp5Submitted: true,
    pp5SubmittedAt: "2026-10-26 09:20",
    attendanceRate: 97.1,
  },
  {
    id: "tch-5",
    name: "ครูตัวอย่าง ใจดี",
    email: "teacher5@example.com",
    phone: "081-000-0005",
    assignedRoom: "ป.5/1",
    subjectGroup: "เทคโนโลยีและการคำนวณ",
    role: "homeroom",
    roleLabel: "ครูประจำชั้น & ไอที",
    status: "active",
    studentsCount: 23,
    pp5Submitted: true,
    pp5SubmittedAt: "2026-10-26 11:45",
    attendanceRate: 98.5,
  },
  {
    id: "tch-6",
    name: "ครูสุพัตรา สดใส",
    email: "supattra@school.ac.th",
    phone: "081-998-7766",
    assignedRoom: "ป.6/1",
    subjectGroup: "สังคมศึกษา ศาสนาและวัฒนธรรม",
    role: "homeroom",
    roleLabel: "ครูประจำชั้น",
    status: "active",
    studentsCount: 28,
    pp5Submitted: false,
    attendanceRate: 95.4,
  },
];

export const INITIAL_SCHOOL_GRADEBOOKS: SchoolGradebookSummary[] = [
  {
    id: "gb-p1",
    roomName: "ชั้นประถมศึกษาปีที่ 1/1",
    gradeLevel: "ป.1",
    homeroomTeacher: "ครูสมศรี ใจดีเลิศ",
    totalStudents: 22,
    submittedSheets: 5,
    status: "complete",
    lastUpdated: "24 ต.ค. 2569",
    averageGpa: 3.52,
    attendanceRate: 98.2,
  },
  {
    id: "gb-p2",
    roomName: "ชั้นประถมศึกษาปีที่ 2/1",
    gradeLevel: "ป.2",
    homeroomTeacher: "ครูมานพ รักเรียน",
    totalStudents: 24,
    submittedSheets: 5,
    status: "complete",
    lastUpdated: "25 ต.ค. 2569",
    averageGpa: 3.41,
    attendanceRate: 97.5,
  },
  {
    id: "gb-p3",
    roomName: "ชั้นประถมศึกษาปีที่ 3/1",
    gradeLevel: "ป.3",
    homeroomTeacher: "ครูปิยะดา วงศ์สุวรรณ",
    totalStudents: 25,
    submittedSheets: 5,
    status: "complete",
    lastUpdated: "25 ต.ค. 2569",
    averageGpa: 3.48,
    attendanceRate: 96.8,
  },
  {
    id: "gb-p4",
    roomName: "ชั้นประถมศึกษาปีที่ 4/1",
    gradeLevel: "ป.4",
    homeroomTeacher: "ครูธีรศักดิ์ มั่นคง",
    totalStudents: 26,
    submittedSheets: 4,
    status: "in_progress",
    lastUpdated: "26 ต.ค. 2569",
    averageGpa: 3.35,
    attendanceRate: 97.1,
  },
  {
    id: "gb-p5",
    roomName: "ชั้นประถมศึกษาปีที่ 5/1",
    gradeLevel: "ป.5",
    homeroomTeacher: "ครูตัวอย่าง ใจดี",
    totalStudents: 23,
    submittedSheets: 5,
    status: "complete",
    lastUpdated: "26 ต.ค. 2569",
    averageGpa: 3.65,
    attendanceRate: 98.5,
  },
  {
    id: "gb-p6",
    roomName: "ชั้นประถมศึกษาปีที่ 6/1",
    gradeLevel: "ป.6",
    homeroomTeacher: "ครูสุพัตรา สดใส",
    totalStudents: 28,
    submittedSheets: 2,
    status: "in_progress",
    lastUpdated: "22 ต.ค. 2569",
    averageGpa: 3.28,
    attendanceRate: 95.4,
  },
];

export const INITIAL_CLOUD_BACKUPS: SchoolCloudBackupLog[] = [
  {
    id: "bk-1",
    timestamp: "วันนี้ 04:00 น.",
    fileSize: "14.2 MB",
    status: "success",
    backupType: "auto_nightly",
    recordsCount: 148,
  },
  {
    id: "bk-2",
    timestamp: "25 ต.ค. 2569 04:00 น.",
    fileSize: "13.9 MB",
    status: "success",
    backupType: "auto_nightly",
    recordsCount: 146,
  },
  {
    id: "bk-3",
    timestamp: "24 ต.ค. 2569 16:30 น.",
    fileSize: "13.8 MB",
    status: "success",
    backupType: "manual_admin",
    recordsCount: 145,
  },
];

// Helper Functions
export function getStoredSchoolAdminProfile(): SchoolAdminProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SCHOOL_ADMIN_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveStoredSchoolAdminProfile(profile: SchoolAdminProfile): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SCHOOL_ADMIN_STORAGE_KEY, JSON.stringify(profile));
    window.dispatchEvent(new CustomEvent(SCHOOL_ADMIN_EVENT_NAME, { detail: profile }));
  } catch {
    /* ignore */
  }
}

export function isSchoolAdminRegistered(): boolean {
  const profile = getStoredSchoolAdminProfile();
  return Boolean(profile?.isRegistered);
}
