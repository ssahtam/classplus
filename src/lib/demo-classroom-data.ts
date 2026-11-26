// 📌 หน้าที่: คลังข้อมูลห้องเรียนและนักเรียนเริ่มต้น (Shared Demo & Local Fallback Store)
// ช่วยให้ทุกฟีเจอร์ (ห้องเรียน, สมุดคะแนน ปพ.5, รายงานการเข้าเรียน, ร้านค้าแลกของรางวัล, วงล้อสุ่มชื่อ)
// ทำงานเชื่อมโยงข้อมูลกันได้ทันที 100% แม้ยังไม่ได้สร้างตารางในฐานข้อมูลหรือใช้งานในโหมดทดสอบ

export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = จันทร์, ..., 5 = ศุกร์, 6 = เสาร์, 7 = อาทิตย์

export interface PeriodDefinition {
  periodNumber: number;
  label: string;
  startTime: string; // "08:30"
  endTime: string;   // "09:20"
  isBreak?: boolean;
}

export const DEFAULT_THAI_SCHOOL_PERIODS: PeriodDefinition[] = [
  { periodNumber: 0, label: "กิจกรรมหน้าเสาธง & โฮมรูม", startTime: "08:00", endTime: "08:30", isBreak: false },
  { periodNumber: 1, label: "คาบที่ 1", startTime: "08:30", endTime: "09:20" },
  { periodNumber: 2, label: "คาบที่ 2", startTime: "09:20", endTime: "10:10" },
  { periodNumber: 3, label: "คาบที่ 3", startTime: "10:20", endTime: "11:10" },
  { periodNumber: 4, label: "พักรับประทานอาหารกลางวัน", startTime: "11:10", endTime: "12:10", isBreak: true },
  { periodNumber: 5, label: "คาบที่ 4 (บ่าย)", startTime: "12:10", endTime: "13:00" },
  { periodNumber: 6, label: "คาบที่ 5 (บ่าย)", startTime: "13:00", endTime: "13:50" },
  { periodNumber: 7, label: "คาบที่ 6 (บ่าย)", startTime: "14:00", endTime: "14:50" },
  { periodNumber: 8, label: "กิจกรรมพัฒนาผู้เรียน", startTime: "14:50", endTime: "15:40" },
];

export interface TimetableSlot {
  id: string;
  classId: string;
  roomName: string;          // e.g. "ป.5/1"
  subjectName: string;       // e.g. "เทคโนโลยีและการคำนวณ"
  dayOfWeek: DayOfWeek;      // 1-5 (จันทร์-ศุกร์)
  periodNumber: number;      // 1-8
  startTime: string;         // "08:30"
  endTime: string;           // "09:20"
  buildingRoom?: string;     // "ห้อง 214 อาคาร 2"
  colorTag?: string;         // "amber" | "emerald" | "sky" | "indigo" | "rose" | "purple"
  isHomeroomPeriod?: boolean;
}

export interface DemoClassroomItem {
  id: string;
  roomName: string;
  subjectName: string;
  isHomeroom?: boolean;
  buildingRoom?: string;
  gradeLevel?: string;
  colorTag?: string;
  totalStudents?: number;
}

export interface DemoStudentItem {
  id: string;
  classId: string;
  name: string;
  number: number;
  studentCode?: string;
  points: number;
  avatar: string;
  photo?: string;
  attendanceStatus?: "present" | "absent" | "leave" | "late" | null;
}

export interface DemoRewardItem {
  id: string;
  title: string;
  starsRequired: number;
  stock: number;
  icon: string;
}

export interface DemoRedemptionItem {
  id: string;
  studentName: string;
  rewardTitle: string;
  starsUsed: number;
  createdAt: string;
}

export const SHARED_DEMO_CLASSROOM: DemoClassroomItem = {
  id: "demo-room-1",
  roomName: "ป.5/1",
  subjectName: "เทคโนโลยีและการคำนวณ",
  isHomeroom: true,
  buildingRoom: "ห้อง 214 อาคาร 2",
  gradeLevel: "ป.5",
  colorTag: "amber",
  totalStudents: 23,
};

export const INITIAL_DEMO_CLASSROOMS: DemoClassroomItem[] = [
  {
    id: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "เทคโนโลยีและการคำนวณ",
    isHomeroom: true,
    buildingRoom: "ห้อง 214 อาคาร 2",
    gradeLevel: "ป.5",
    colorTag: "amber",
    totalStudents: 23,
  },
  {
    id: "demo-room-2",
    roomName: "ป.5/2",
    subjectName: "วิทยาการคำนวณ",
    isHomeroom: false,
    buildingRoom: "ห้องคอมพิวเตอร์ 1",
    gradeLevel: "ป.5",
    colorTag: "emerald",
    totalStudents: 22,
  },
  {
    id: "demo-room-3",
    roomName: "ม.1/1",
    subjectName: "คอมพิวเตอร์และปัญญาประดิษฐ์ AI",
    isHomeroom: false,
    buildingRoom: "ห้องคอมพิวเตอร์ 2",
    gradeLevel: "ม.1",
    colorTag: "indigo",
    totalStudents: 25,
  },
];

export const INITIAL_DEMO_TIMETABLE_SLOTS: TimetableSlot[] = [
  // จันทร์ (Day 1)
  {
    id: "slot-mon-1",
    classId: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "เทคโนโลยีและการคำนวณ",
    dayOfWeek: 1,
    periodNumber: 1,
    startTime: "08:30",
    endTime: "09:20",
    buildingRoom: "ห้อง 214 อาคาร 2",
    colorTag: "amber",
  },
  {
    id: "slot-mon-2",
    classId: "demo-room-2",
    roomName: "ป.5/2",
    subjectName: "วิทยาการคำนวณ",
    dayOfWeek: 1,
    periodNumber: 2,
    startTime: "09:20",
    endTime: "10:10",
    buildingRoom: "ห้องคอมพิวเตอร์ 1",
    colorTag: "emerald",
  },
  {
    id: "slot-mon-5",
    classId: "demo-room-3",
    roomName: "ม.1/1",
    subjectName: "คอมพิวเตอร์และปัญญาประดิษฐ์ AI",
    dayOfWeek: 1,
    periodNumber: 5,
    startTime: "12:10",
    endTime: "13:00",
    buildingRoom: "ห้องคอมพิวเตอร์ 2",
    colorTag: "indigo",
  },

  // อังคาร (Day 2)
  {
    id: "slot-tue-2",
    classId: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "โฮมรูมและจริยธรรม",
    dayOfWeek: 2,
    periodNumber: 2,
    startTime: "09:20",
    endTime: "10:10",
    buildingRoom: "ห้อง 214 อาคาร 2",
    colorTag: "amber",
    isHomeroomPeriod: true,
  },
  {
    id: "slot-tue-3",
    classId: "demo-room-2",
    roomName: "ป.5/2",
    subjectName: "วิทยาการคำนวณ",
    dayOfWeek: 2,
    periodNumber: 3,
    startTime: "10:20",
    endTime: "11:10",
    buildingRoom: "ห้องคอมพิวเตอร์ 1",
    colorTag: "emerald",
  },

  // พุธ (Day 3)
  {
    id: "slot-wed-1",
    classId: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "เทคโนโลยีและการคำนวณ",
    dayOfWeek: 3,
    periodNumber: 1,
    startTime: "08:30",
    endTime: "09:20",
    buildingRoom: "ห้อง 214 อาคาร 2",
    colorTag: "amber",
  },
  {
    id: "slot-wed-6",
    classId: "demo-room-3",
    roomName: "ม.1/1",
    subjectName: "คอมพิวเตอร์และปัญญาประดิษฐ์ AI",
    dayOfWeek: 3,
    periodNumber: 6,
    startTime: "13:00",
    endTime: "13:50",
    buildingRoom: "ห้องคอมพิวเตอร์ 2",
    colorTag: "indigo",
  },

  // พฤหัสบดี (Day 4)
  {
    id: "slot-thu-3",
    classId: "demo-room-2",
    roomName: "ป.5/2",
    subjectName: "วิทยาการคำนวณ",
    dayOfWeek: 4,
    periodNumber: 3,
    startTime: "10:20",
    endTime: "11:10",
    buildingRoom: "ห้องคอมพิวเตอร์ 1",
    colorTag: "emerald",
  },
  {
    id: "slot-thu-5",
    classId: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "เทคโนโลยีและการคำนวณ",
    dayOfWeek: 4,
    periodNumber: 5,
    startTime: "12:10",
    endTime: "13:00",
    buildingRoom: "ห้อง 214 อาคาร 2",
    colorTag: "amber",
  },

  // ศุกร์ (Day 5)
  {
    id: "slot-fri-2",
    classId: "demo-room-3",
    roomName: "ม.1/1",
    subjectName: "คอมพิวเตอร์และปัญญาประดิษฐ์ AI",
    dayOfWeek: 5,
    periodNumber: 2,
    startTime: "09:20",
    endTime: "10:10",
    buildingRoom: "ห้องคอมพิวเตอร์ 2",
    colorTag: "indigo",
  },
  {
    id: "slot-fri-7",
    classId: "demo-room-1",
    roomName: "ป.5/1",
    subjectName: "แนะแนวและชุมนุม",
    dayOfWeek: 5,
    periodNumber: 7,
    startTime: "14:00",
    endTime: "14:50",
    buildingRoom: "ห้อง 214 อาคาร 2",
    colorTag: "amber",
    isHomeroomPeriod: true,
  },
];

export const INITIAL_DEMO_STUDENTS: DemoStudentItem[] = [
  // ห้อง ป.5/1 (demo-room-1, PIN: 5101) - รายชื่อมาตรฐาน 23 คนตามเกณฑ์ ปพ.5
  { id: "demo-1", classId: "demo-room-1", name: "ด.ช. กิตติศักดิ์ เจริญดี", number: 1, studentCode: "101", points: 15, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-2", classId: "demo-room-1", name: "ด.ช. ชัยวัฒน์ สุขสวัสดิ์", number: 2, studentCode: "102", points: 22, avatar: "B02", attendanceStatus: "present" },
  { id: "demo-3", classId: "demo-room-1", name: "ด.ช. ณัฐวุฒิ มีปัญญา", number: 3, studentCode: "103", points: 18, avatar: "B03", attendanceStatus: "late" },
  { id: "demo-4", classId: "demo-room-1", name: "ด.ช. ธนพล มั่นคง", number: 4, studentCode: "104", points: 12, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-5", classId: "demo-room-1", name: "ด.ช. ปวริศ เกียรติชัย", number: 5, studentCode: "105", points: 14, avatar: "B02", attendanceStatus: "present" },
  { id: "demo-6", classId: "demo-room-1", name: "ด.ช. พงศกร รัตนเดช", number: 6, studentCode: "106", points: 16, avatar: "B03", attendanceStatus: "present" },
  { id: "demo-7", classId: "demo-room-1", name: "ด.ช. ภัทรดนัย ศรีสุข", number: 7, studentCode: "107", points: 20, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-8", classId: "demo-room-1", name: "ด.ช. วรภพ ธนสมบัติ", number: 8, studentCode: "108", points: 11, avatar: "B02", attendanceStatus: "present" },
  { id: "demo-9", classId: "demo-room-1", name: "ด.ช. วุฒิชัย เจริญผล", number: 9, studentCode: "109", points: 19, avatar: "B03", attendanceStatus: "present" },
  { id: "demo-10", classId: "demo-room-1", name: "ด.ช. ศุภณัฐ ไพศาลศิลป์", number: 10, studentCode: "110", points: 13, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-11", classId: "demo-room-1", name: "ด.ช. อัครพงศ์ สุวรรณเมฆ", number: 11, studentCode: "111", points: 17, avatar: "B02", attendanceStatus: "present" },
  { id: "demo-12", classId: "demo-room-1", name: "ด.ญ. กัญญารัตน์ ศรีสมุทร", number: 12, studentCode: "112", points: 25, avatar: "G01", attendanceStatus: "present" },
  { id: "demo-13", classId: "demo-room-1", name: "ด.ญ. กานต์พิชชา วงศ์สวัสดิ์", number: 13, studentCode: "113", points: 28, avatar: "G02", attendanceStatus: "present" },
  { id: "demo-14", classId: "demo-room-1", name: "ด.ญ. ฐิติมา พงษ์ไพศาล", number: 14, studentCode: "114", points: 30, avatar: "G03", attendanceStatus: "present" },
  { id: "demo-15", classId: "demo-room-1", name: "ด.ญ. ณัชชา เจริญเวช", number: 15, studentCode: "115", points: 21, avatar: "G01", attendanceStatus: "present" },
  { id: "demo-16", classId: "demo-room-1", name: "ด.ญ. นลินรัตน์ เจริญผล", number: 16, studentCode: "116", points: 24, avatar: "G02", attendanceStatus: "present" },
  { id: "demo-17", classId: "demo-room-1", name: "ด.ญ. ปรียาภรณ์ งามพริ้ง", number: 17, studentCode: "117", points: 19, avatar: "G03", attendanceStatus: "present" },
  { id: "demo-18", classId: "demo-room-1", name: "ด.ญ. พิชญ์สินี บุญช่วย", number: 18, studentCode: "118", points: 26, avatar: "G01", attendanceStatus: "present" },
  { id: "demo-19", classId: "demo-room-1", name: "ด.ญ. ภัทรวดี มิ่งขวัญ", number: 19, studentCode: "119", points: 22, avatar: "G02", attendanceStatus: "present" },
  { id: "demo-20", classId: "demo-room-1", name: "ด.ญ. รินรดา พิทักษ์ไทย", number: 20, studentCode: "120", points: 27, avatar: "G03", attendanceStatus: "present" },
  { id: "demo-21", classId: "demo-room-1", name: "ด.ญ. วรรณิสา สดใส", number: 21, studentCode: "121", points: 17, avatar: "G01", attendanceStatus: "present" },
  { id: "demo-22", classId: "demo-room-1", name: "ด.ญ. อภิชญา รัตนมณี", number: 22, studentCode: "122", points: 29, avatar: "G02", attendanceStatus: "present" },
  { id: "demo-23", classId: "demo-room-1", name: "ด.ญ. อารียา บุญเรือง", number: 23, studentCode: "123", points: 23, avatar: "G03", attendanceStatus: "present" },

  // ห้อง ป.5/2 (demo-room-2, PIN: 5102)
  { id: "demo-201", classId: "demo-room-2", name: "ด.ช. ธนกร พลอยดี", number: 1, studentCode: "201", points: 20, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-202", classId: "demo-room-2", name: "ด.ช. ปวริศ เกียรติชัย", number: 2, studentCode: "202", points: 18, avatar: "B02", attendanceStatus: "present" },
  { id: "demo-203", classId: "demo-room-2", name: "ด.ญ. นลินรัตน์ เจริญผล", number: 3, studentCode: "203", points: 26, avatar: "G01", attendanceStatus: "present" },
  { id: "demo-204", classId: "demo-room-2", name: "ด.ญ. พิชญ์สินี บุญช่วย", number: 4, studentCode: "204", points: 24, avatar: "G02", attendanceStatus: "present" },

  // ห้อง ม.1/1 (demo-room-3, PIN: 7101)
  { id: "demo-301", classId: "demo-room-3", name: "ด.ช. ภัทรดนัย ศรีสุข", number: 1, studentCode: "301", points: 32, avatar: "B03", attendanceStatus: "present" },
  { id: "demo-302", classId: "demo-room-3", name: "ด.ช. วรภพ ธนสมบัติ", number: 2, studentCode: "302", points: 28, avatar: "B01", attendanceStatus: "present" },
  { id: "demo-303", classId: "demo-room-3", name: "ด.ญ. อภิชญา รัตนมณี", number: 3, studentCode: "303", points: 35, avatar: "G03", attendanceStatus: "present" },
  { id: "demo-304", classId: "demo-room-3", name: "ด.ญ. กานต์พิชชา วงศ์สวัสดิ์", number: 4, studentCode: "304", points: 31, avatar: "G01", attendanceStatus: "present" },
];

export const INITIAL_DEMO_REWARDS: DemoRewardItem[] = [
  { id: "demo-rw-1", title: "บัตรตามใจครู 1 วัน (เลือกที่นั่งได้)", starsRequired: 15, stock: 5, icon: "🎟️" },
  { id: "demo-rw-2", title: "สมุดโน้ตลายการ์ตูนสุดน่ารัก", starsRequired: 10, stock: 12, icon: "📚" },
  { id: "demo-rw-3", title: "ชุดดินสอสีไม้ระบายสี 12 สี", starsRequired: 12, stock: 8, icon: "🎨" },
  { id: "demo-rw-4", title: "ขนมช็อกโกแลตแท่งพิเศษ", starsRequired: 5, stock: 20, icon: "🍫" },
  { id: "demo-rw-5", title: "เข็มกลัดเด็กดีประจำสัปดาห์", starsRequired: 20, stock: 6, icon: "🏅" },
  { id: "demo-rw-6", title: "ตุ๊กตาหมีน้อยประจำโต๊ะเรียน", starsRequired: 25, stock: 3, icon: "🧸" },
];

export const INITIAL_DEMO_REDEMPTIONS: DemoRedemptionItem[] = [
  {
    id: "demo-red-1",
    studentName: "ด.ญ. ฐิติมา พงษ์ไพศาล",
    rewardTitle: "บัตรตามใจครู 1 วัน (เลือกที่นั่งได้)",
    starsUsed: 15,
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: "demo-red-2",
    studentName: "ด.ญ. กัญญารัตน์ ศรีสมุทร",
    rewardTitle: "ขนมช็อกโกแลตแท่งพิเศษ",
    starsUsed: 5,
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
];

const STUDENTS_KEY = "teacher_hub_demo_students_v1";
const REWARDS_KEY = "teacher_hub_demo_rewards_v1";
const REDEMPTIONS_KEY = "teacher_hub_demo_redemptions_v1";
const CLASSROOMS_KEY = "teacher_hub_demo_classrooms_v2";
const TIMETABLE_KEY = "teacher_hub_demo_timetable_slots_v1";

const GUEST_CLASSROOMS_KEY = "teacher_hub_guest_classrooms_v1";
const GUEST_STUDENTS_KEY = "teacher_hub_guest_students_v1";

export const GUEST_DEMO_CLASSROOMS: DemoClassroomItem[] = [
  {
    id: "demo-room-1",
    roomName: "ป.3/1 (ห้องทดลอง)",
    subjectName: "เทคโนโลยีและการคำนวณ",
    isHomeroom: true,
    buildingRoom: "ห้อง 101 อาคาร 1",
    gradeLevel: "ป.3",
    colorTag: "amber",
    totalStudents: 12,
  },
];

export function getStoredDemoClassrooms(): DemoClassroomItem[] {
  if (typeof window === "undefined") return INITIAL_DEMO_CLASSROOMS;
  try {
    const raw = localStorage.getItem(CLASSROOMS_KEY);
    if (!raw) return INITIAL_DEMO_CLASSROOMS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEMO_CLASSROOMS;
  } catch {
    return INITIAL_DEMO_CLASSROOMS;
  }
}

export function saveStoredDemoClassrooms(classes: DemoClassroomItem[], skipRemoteSync = false): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CLASSROOMS_KEY, JSON.stringify(classes));
    if (!skipRemoteSync && typeof fetch === "function") {
      fetch("/api/classroom/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_rooms", classrooms: classes }),
      }).catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

export function getStoredDemoTimetableSlots(): TimetableSlot[] {
  if (typeof window === "undefined") return INITIAL_DEMO_TIMETABLE_SLOTS;
  try {
    const raw = localStorage.getItem(TIMETABLE_KEY);
    if (!raw) return INITIAL_DEMO_TIMETABLE_SLOTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEMO_TIMETABLE_SLOTS;
  } catch {
    return INITIAL_DEMO_TIMETABLE_SLOTS;
  }
}

export function saveStoredDemoTimetableSlots(slots: TimetableSlot[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TIMETABLE_KEY, JSON.stringify(slots));
  } catch {
    /* ignore */
  }
}

function sanitizeStoredStudent(s: DemoStudentItem, fallbackList: DemoStudentItem[]): DemoStudentItem {
  const defaultItem = fallbackList.find((init) => init.id === s.id || init.number === s.number);
  let cleanName = (s.name || "").trim();
  // ตัดคำนำหน้า avatar-X ที่ติดมาผิดพลาด เช่น "avatar-1 บาส" -> "บาส"
  cleanName = cleanName.replace(/^avatar-\d+\s*/i, "").trim();
  // หากชื่อว่างหรือเป็นชื่อเล่นทดสอบ ให้แทนที่ด้วยชื่อทางการมาตรฐาน
  if ((!cleanName || ["บาส", "บา", "ดา", "ทอม", "student"].includes(cleanName)) && defaultItem) {
    cleanName = defaultItem.name;
  }
  return {
    ...s,
    name: cleanName || defaultItem?.name || `ด.ช. นักเรียน ${s.number}`,
    studentCode: s.studentCode || defaultItem?.studentCode || String(100 + s.number),
    photo: s.photo !== undefined ? (s.photo || undefined) : defaultItem?.photo,
  };
}

export function getStoredDemoStudents(): DemoStudentItem[] {
  if (typeof window === "undefined") return INITIAL_DEMO_STUDENTS;
  try {
    const raw = localStorage.getItem(STUDENTS_KEY);
    if (!raw) return INITIAL_DEMO_STUDENTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((s: DemoStudentItem) => sanitizeStoredStudent(s, INITIAL_DEMO_STUDENTS));
    }
    return INITIAL_DEMO_STUDENTS;
  } catch {
    return INITIAL_DEMO_STUDENTS;
  }
}

export function saveStoredDemoStudents(students: DemoStudentItem[], skipRemoteSync = false): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(students));
    if (!skipRemoteSync && typeof fetch === "function") {
      fetch("/api/classroom/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_rooms", students }),
      }).catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

export function getStoredDemoRewards(): DemoRewardItem[] {
  if (typeof window === "undefined") return INITIAL_DEMO_REWARDS;
  try {
    const raw = localStorage.getItem(REWARDS_KEY);
    if (!raw) return INITIAL_DEMO_REWARDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEMO_REWARDS;
  } catch {
    return INITIAL_DEMO_REWARDS;
  }
}

export function saveStoredDemoRewards(rewards: DemoRewardItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(REWARDS_KEY, JSON.stringify(rewards));
  } catch {
    /* ignore */
  }
}

export function getStoredDemoRedemptions(): DemoRedemptionItem[] {
  if (typeof window === "undefined") return INITIAL_DEMO_REDEMPTIONS;
  try {
    const raw = localStorage.getItem(REDEMPTIONS_KEY);
    if (!raw) return INITIAL_DEMO_REDEMPTIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_DEMO_REDEMPTIONS;
  } catch {
    return INITIAL_DEMO_REDEMPTIONS;
  }
}

export function saveStoredDemoRedemptions(redemptions: DemoRedemptionItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(REDEMPTIONS_KEY, JSON.stringify(redemptions));
  } catch {
    /* ignore */
  }
}
