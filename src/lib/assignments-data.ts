// 📌 หน้าที่: Data Layer และ Helper Functions สำหรับระบบการบ้าน/ใบงาน (Assignments Engine)
// เชื่อมโยงระหว่างหน้าครู (/dashboard/assignments) และหน้านักเรียน (/student) แบบ Cross-Device Real-time Sync
import { SHARED_DEMO_CLASSROOM } from "./demo-classroom-data";

export type AssignmentCategory = "homework" | "worksheet" | "project" | "quiz";

export interface StudentSubmission {
  status: "on_time" | "late" | "missing";
  score: number | null;
  feedback?: string;
  submittedAt?: string;
  image?: string;
  studentNote?: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  classroomId: string;
  roomName: string;
  subjectName: string;
  category: AssignmentCategory;
  dueDate: string;
  dueTime: string;
  maxScore: number;
  createdAt: string;
  submissions: Record<string, StudentSubmission>;
}

export const ASSIGNMENTS_STORAGE_KEY = "teacher_hub_assignments_v2";

export const INITIAL_ASSIGNMENTS: AssignmentItem[] = [
  {
    id: "assign-1",
    title: "ใบงานที่ 1: ตรรกะและการแก้ปัญหาเชิงคำนวณ",
    description: "ให้นักเรียนเขียนอัลกอริทึมแก้ปัญหาตามใบงานกิจกรรม 5 ขั้นตอน พร้อมวาดผังงาน (Flowchart) ให้เรียบร้อย",
    classroomId: SHARED_DEMO_CLASSROOM.id,
    roomName: SHARED_DEMO_CLASSROOM.roomName,
    subjectName: SHARED_DEMO_CLASSROOM.subjectName,
    category: "worksheet",
    dueDate: "2026-10-20",
    dueTime: "16:30",
    maxScore: 10,
    createdAt: "2026-10-15",
    submissions: {
      "demo-s1": { status: "on_time", score: 10, feedback: "เขียนผังงานได้ถูกต้อง ชัดเจนมากครับ", submittedAt: "15:20" },
      "demo-s2": { status: "on_time", score: 9, feedback: "เรียบร้อยดี ลายมือสวยงาม", submittedAt: "15:35" },
      "demo-s3": { status: "late", score: 8, feedback: "ส่งช้ากว่ากำหนดเล็กน้อย แต่เนื้อหาครบถ้วน", submittedAt: "17:10" },
      "demo-s4": { status: "on_time", score: 10, feedback: "ยอดเยี่ยมมาก", submittedAt: "14:50" },
      "demo-s5": { status: "missing", score: null },
      "demo-s6": { status: "on_time", score: 9, submittedAt: "16:00" },
      "demo-s7": { status: "missing", score: null },
      "demo-s8": { status: "on_time", score: 10, submittedAt: "13:40" },
    },
  },
  {
    id: "assign-2",
    title: "การบ้านบทที่ 2: วงจรไฟฟ้าเบื้องต้น",
    description: "ทำแบบฝึกหัดในสมุดหน้า 34-36 วาดแผนภาพวงจรไฟฟ้าแบบอนุกรมและแบบขนาน พร้อมระบุการไหลของกระแสไฟฟ้า",
    classroomId: SHARED_DEMO_CLASSROOM.id,
    roomName: SHARED_DEMO_CLASSROOM.roomName,
    subjectName: SHARED_DEMO_CLASSROOM.subjectName,
    category: "homework",
    dueDate: "2026-10-25",
    dueTime: "23:59",
    maxScore: 10,
    createdAt: "2026-10-17",
    submissions: {
      "demo-s1": { status: "on_time", score: null, submittedAt: "18:45", studentNote: "ส่งแล้วครับครู หน้า 34-36 ครับ" },
    },
  },
  {
    id: "assign-3",
    title: "โครงงานสิ่งประดิษฐ์: หุ่นยนต์คัดแยกขยะอัตโนมัติ",
    description: "รวมกลุ่ม 3-4 คน จัดทำชิ้นงานโมเดลจำลองพร้อมนำเสนอหน้าชั้นเรียน 5 นาที ถ่ายรูปโมเดลและผังความคิดส่งที่นี่",
    classroomId: SHARED_DEMO_CLASSROOM.id,
    roomName: SHARED_DEMO_CLASSROOM.roomName,
    subjectName: SHARED_DEMO_CLASSROOM.subjectName,
    category: "project",
    dueDate: "2026-11-05",
    dueTime: "15:00",
    maxScore: 20,
    createdAt: "2026-10-17",
    submissions: {},
  },
];

/** เผยแพร่งานของบัญชีนี้ให้หน้านักเรียน (server memory เดิม) โดยไม่แตะ storage ในเครื่อง */
export function publishAssignmentsForStudents(assignments: AssignmentItem[]): void {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  fetch("/api/assignments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "sync_all", assignments }),
  }).catch(() => {});
}

/** รับรายการจาก server เป็นระยะ (ไม่เขียน storage) — ผู้เรียกต้องกรองให้เหลือเฉพาะงานของบัญชีตนเอง */
export function subscribeToRemoteAssignments(callback: (assignments: AssignmentItem[]) => void): () => void {
  if (typeof window === "undefined") return () => {};
  let active = true;
  let lastUpdatedAt = 0;
  const poll = async () => {
    if (!active || typeof fetch !== "function") return;
    try {
      const res = await fetch("/api/assignments", { cache: "no-store" });
      if (!res.ok || !active) return;
      const data = await res.json();
      if (typeof data?.updatedAt === "number" && data.updatedAt !== lastUpdatedAt && Array.isArray(data?.assignments)) {
        lastUpdatedAt = data.updatedAt;
        callback(data.assignments);
      }
    } catch {
      /* ignore */
    }
  };
  poll();
  const timer = window.setInterval(poll, 2500);
  return () => {
    active = false;
    window.clearInterval(timer);
  };
}

/**
 * รวมเฉพาะ "การส่งงานของนักเรียน" จาก server เข้างานที่มีอยู่แล้วในบัญชีนี้ (id ตรงกัน)
 * - ไม่รับงานใหม่จาก server (อาจเป็นของบัญชีอื่น/ตัวอย่าง)
 * - ไม่รับ key สำรอง demo-s* · คะแนน/คำแนะนำที่ครูกรอกในบัญชีนี้ไม่ถูกทับ
 */
export function mergeRemoteSubmissions(own: AssignmentItem[], remote: AssignmentItem[]): AssignmentItem[] {
  const byId = new Map(remote.filter((r) => r && typeof r.id === "string").map((r) => [r.id, r]));
  let changed = false;
  const next = own.map((a) => {
    const r = byId.get(a.id);
    if (!r || r.classroomId !== a.classroomId || !r.submissions) return a;
    const subs = { ...(a.submissions || {}) };
    let touched = false;
    for (const [studentId, sub] of Object.entries(r.submissions)) {
      if (!sub || studentId.startsWith("demo-s")) continue;
      const prev = subs[studentId];
      const received = Date.parse(sub.submittedAt ?? "");
      const previous = Date.parse(prev?.submittedAt ?? "");
      const newer = Number.isFinite(received) && (!Number.isFinite(previous) || received > previous);
      const merged: StudentSubmission = {
        ...sub,
        ...(prev || {}),
        status: prev && prev.status !== "missing" ? prev.status : sub.status,
        // คะแนนมาจากครูในบัญชีนี้เท่านั้น (0 คงเป็น 0, ยังไม่ตรวจ = null)
        score: prev ? prev.score ?? null : null,
        image: newer ? sub.image : Number.isFinite(previous) ? prev?.image : prev?.image ?? sub.image,
        studentNote: newer ? sub.studentNote : Number.isFinite(previous) ? prev?.studentNote : prev?.studentNote ?? sub.studentNote,
        submittedAt: newer ? sub.submittedAt : prev?.submittedAt ?? sub.submittedAt,
      };
      if (!prev || merged.status !== prev.status || merged.score !== prev.score ||
          merged.feedback !== prev.feedback || merged.image !== prev.image ||
          merged.studentNote !== prev.studentNote || merged.submittedAt !== prev.submittedAt) {
        subs[studentId] = merged;
        touched = true;
      }
    }
    if (!touched) return a;
    changed = true;
    return { ...a, submissions: subs };
  });
  return changed ? next : own;
}

/**
 * สร้างลิงก์ส่งงานโดยตรงให้นักเรียน (Direct Assignment Link)
 */
export function generateAssignmentSubmissionLink(roomPin: string, assignmentId: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://classplus.app";
  return `${origin}/student?pin=${roomPin}&tab=homework&assignId=${assignmentId}`;
}

/**
 * สร้างลิงก์ห้องเรียนเดียวจบ รวมทุกฟังก์ชัน (Unified Classroom Portal Link)
 */
export function generateUnifiedClassroomLink(roomPin: string, roomName?: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://classplus.app";
  const query = roomName
    ? `pin=${roomPin}&room=${encodeURIComponent(roomName)}`
    : `pin=${roomPin}`;
  return `${origin}/student?${query}`;
}
