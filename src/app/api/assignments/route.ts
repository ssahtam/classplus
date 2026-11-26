import { NextRequest, NextResponse } from "next/server";
import { studentPortalEnabled } from "@/lib/student-portal/server-config";
import type { AssignmentItem, StudentSubmission } from "@/lib/assignments-data";
import { getServerUser, unauthorizedResponse } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

// 📌 ระบบงานมอบหมายแบบเดิม (ใช้เมื่อยังไม่เปิด Student Portal)
// 🛡️ ครู: อ่านทั้งหมด/ซิงก์ต้องล็อกอิน และเห็นเฉพาะงานของตัวเอง
//    นักเรียน: อ่านเฉพาะห้องที่ระบุ + เห็นเฉพาะงานส่งของตัวเอง, ส่งงานได้แต่แก้คะแนน/คำติชมไม่ได้
// ระบบถาวร/ยืนยันตัวนักเรียน = Student Portal (STUDENT_PORTAL_* → route นี้ตอบ 410)
const MAX_IMAGE_CHARS = 3_000_000;

interface GlobalAssignmentsStore {
  /** แยกตามครู (user.id) — ไม่มีข้อมูลตัวอย่างฝังใน server */
  byOwner: Map<string, AssignmentItem[]>;
  updatedAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __classroomAssignmentsStore_v2: GlobalAssignmentsStore | undefined;
}

function getAssignmentsStore(): GlobalAssignmentsStore {
  if (!globalThis.__classroomAssignmentsStore_v2) {
    globalThis.__classroomAssignmentsStore_v2 = { byOwner: new Map(), updatedAt: Date.now() };
  }
  return globalThis.__classroomAssignmentsStore_v2;
}

function allAssignments(store: GlobalAssignmentsStore): AssignmentItem[] {
  return [...store.byOwner.values()].flat();
}

function mergeSubmissions(
  existing: Record<string, StudentSubmission> = {},
  incoming: Record<string, StudentSubmission> = {}
): Record<string, StudentSubmission> {
  const merged: Record<string, StudentSubmission> = { ...existing };
  for (const [key, sub] of Object.entries(incoming)) {
    const prev = merged[key];
    if (!prev) {
      merged[key] = sub;
      continue;
    }
    // Prefer submission that has a student image/note or teacher grade
    merged[key] = {
      ...prev,
      ...sub,
      status:
        sub.status !== "missing"
          ? sub.status
          : prev.status !== "missing"
          ? prev.status
          : "missing",
      score: sub.score !== null && sub.score !== undefined ? sub.score : prev.score,
      feedback: sub.feedback ?? prev.feedback,
      image: sub.image ?? prev.image,
      studentNote: sub.studentNote ?? prev.studentNote,
      submittedAt: sub.submittedAt ?? prev.submittedAt,
    };
    if (Number.isFinite(Date.parse(prev.submittedAt ?? ""))) {
      merged[key].image = prev.image;
      merged[key].studentNote = prev.studentNote;
      merged[key].submittedAt = prev.submittedAt;
    }
  }
  return merged;
}

export async function GET(req: NextRequest) {
  if (studentPortalEnabled()) return NextResponse.json({ error: "use_student_portal" }, { status: 410 });
  const store = getAssignmentsStore();
  const classroomId = req.nextUrl.searchParams.get("classroomId");
  const studentId = req.nextUrl.searchParams.get("studentId");
  const teacherView = classroomId === null && studentId === null && !req.nextUrl.searchParams.has("roomName");
  if (teacherView) {
    const user = await getServerUser(req);
    if (!user) return unauthorizedResponse();
    return NextResponse.json(
      { ok: true, updatedAt: store.updatedAt, assignments: store.byOwner.get(user.id) ?? [] },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const list = allAssignments(store).filter(a => classroomId && a.classroomId === classroomId).map(a => ({
    ...a,
    submissions: studentId && Object.hasOwn(a.submissions, studentId)
      ? { [studentId]: a.submissions[studentId] } : {},
  }));

  return NextResponse.json({
    ok: true,
    updatedAt: store.updatedAt,
    assignments: list,
  });
}

export async function POST(req: NextRequest) {
  if (studentPortalEnabled()) return NextResponse.json({ error: "use_student_portal" }, { status: 410 });
  try {
    const body = await req.json();
    const action = body?.action || "sync_all";
    const store = getAssignmentsStore();

    if (action === "submit") {
      const assignmentId = String(body.assignmentId || "");
      const { classroomId, studentId, image, studentNote } = body;
      if (typeof classroomId !== "string" || !classroomId || typeof studentId !== "string" || !studentId ||
          (image !== undefined && typeof image !== "string") ||
          (studentNote !== undefined && typeof studentNote !== "string") || !(image || studentNote?.trim()) ||
          (typeof image === "string" && (image.length > MAX_IMAGE_CHARS || !image.startsWith("data:image/"))) ||
          (typeof studentNote === "string" && studentNote.length > 5000)) {
        return NextResponse.json({ ok: false, error: "INVALID_SUBMISSION" }, { status: 400 });
      }
      let ownerList: AssignmentItem[] | undefined;
      let idx = -1;
      for (const list of store.byOwner.values()) {
        idx = list.findIndex(a => a.id === assignmentId && a.classroomId === classroomId);
        if (idx >= 0) { ownerList = list; break; }
      }
      if (!ownerList || idx < 0) return NextResponse.json({ ok: false, error: "ASSIGNMENT_NOT_FOUND" }, { status: 404 });

      const target = ownerList[idx];
      const previous = target.submissions[studentId];
      const now = new Date();
      const deadline = Date.parse(`${target.dueDate}T${target.dueTime || "23:59"}:59.999+07:00`);
      const status = now.getTime() > deadline ? "late" : "on_time";
      const submission: StudentSubmission = {
        status, studentNote, image, score: previous?.score ?? null, feedback: previous?.feedback,
        submittedAt: now.toISOString(),
      };
      const nextSubmissions = { ...target.submissions, [studentId]: submission };

      ownerList[idx] = {
        ...target,
        submissions: nextSubmissions,
      };
      store.updatedAt = Date.now();

      return NextResponse.json({
        ok: true,
        updatedAt: store.updatedAt,
        assignmentId, classroomId, studentId, submission,
        stars: previous && previous.status !== "missing" ? 0 : status === "late" ? 3 : 5,
      });
    }

    if (action === "sync_all" && Array.isArray(body?.assignments)) {
      const user = await getServerUser(req);
      if (!user) return unauthorizedResponse();
      const incomingList = body.assignments as AssignmentItem[];
      const byId = new Map<string, AssignmentItem>();

      for (const existing of store.byOwner.get(user.id) ?? []) {
        byId.set(existing.id, existing);
      }

      for (const item of incomingList) {
        if (!item || !item.id) continue;
        const prev = byId.get(item.id);
        byId.set(item.id, {
          ...prev,
          ...item,
          submissions: mergeSubmissions(prev?.submissions, item.submissions),
        });
      }

      const merged = Array.from(byId.values());
      store.byOwner.set(user.id, merged);
      store.updatedAt = Date.now();

      return NextResponse.json({
        ok: true,
        updatedAt: store.updatedAt,
        assignments: merged,
      });
    }

    return NextResponse.json({ ok: false, error: "INVALID_ACTION" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "ASSIGNMENTS_API_ERROR" },
      { status: 500 }
    );
  }
}
