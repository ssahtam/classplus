import { NextRequest, NextResponse } from "next/server";
import type { TeacherUserRecord } from "@/lib/admin-hub";
import { forbiddenResponse, getServerUser, isAdminUser, unauthorizedResponse, type ServerUser } from "@/lib/server-auth";
import { MISSING, getRegisteredTeachers, getSchoolHub, saveRegisteredTeachers, saveSchoolHub } from "@/lib/server-store";

/** ฐานข้อมูลเป็นหลัก (app_school_hub / app_registered_teachers); MISSING = ยังไม่ apply migration → memory */
async function dbView(user: ServerUser, admin: boolean) {
  const school = await getSchoolHub(user.id);
  if (school === MISSING) return MISSING;
  const teachers = admin ? await getRegisteredTeachers() : [];
  return {
    registeredTeachers: teachers === MISSING ? [] : teachers,
    schoolClassrooms: school?.school_classrooms ?? [],
    schoolTeachers: school?.school_teachers ?? [],
    updatedAt: new Date().toISOString(),
  };
}

export interface SchoolClassroomAdminRecord {
  id: string;
  grade: string;
  roomName: string;
  homeroomTeacher: string;
  studentCount: number;
  subjectCount: number;
  pp5Status: "approved" | "pending" | "in_progress";
  submissionDate?: string;
  gpa: number;
}

export interface SchoolTeacherAssignmentRecord {
  id: string;
  name: string;
  role: "teacher" | "homeroom" | "head_academic";
  assignedRooms: string[];
  subjects: string[];
  status: "active" | "leave";
}

interface SchoolState {
  schoolClassrooms: SchoolClassroomAdminRecord[];
  schoolTeachers: SchoolTeacherAssignmentRecord[];
}

interface AdminHubServerState {
  /** รายชื่อครูทั้งระบบ — อ่าน/เขียนได้เฉพาะผู้ดูแลระบบ (ADMIN_EMAILS) */
  registeredTeachers: TeacherUserRecord[];
  /** ข้อมูลโรงเรียนแยกตามบัญชีผู้ใช้ (user.id) — ไม่แชร์ข้ามบัญชี */
  schools: Record<string, SchoolState>;
  updatedAt: string;
}

const globalForAdminHub = globalThis as unknown as {
  __adminHubServerStore_v2?: AdminHubServerState;
};

function getAdminHubStore(): AdminHubServerState {
  if (!globalForAdminHub.__adminHubServerStore_v2) {
    globalForAdminHub.__adminHubServerStore_v2 = {
      registeredTeachers: [],
      schools: {},
      updatedAt: new Date().toISOString(),
    };
  }
  return globalForAdminHub.__adminHubServerStore_v2;
}

function viewFor(store: AdminHubServerState, userId: string, admin: boolean) {
  const school = store.schools[userId] ?? { schoolClassrooms: [], schoolTeachers: [] };
  return {
    registeredTeachers: admin ? store.registeredTeachers : [],
    schoolClassrooms: school.schoolClassrooms,
    schoolTeachers: school.schoolTeachers,
    updatedAt: store.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  const user = await getServerUser(req);
  if (!user) return unauthorizedResponse();
  const admin = isAdminUser(user);
  const fromDb = await dbView(user, admin);
  const store = getAdminHubStore();
  return NextResponse.json(
    { ok: true, data: fromDb === MISSING ? viewFor(store, user.id, admin) : fromDb },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const user = await getServerUser(req);
    if (!user) return unauthorizedResponse();
    const admin = isAdminUser(user);
    const body = await req.json();
    const store = getAdminHubStore();

    if (Array.isArray(body?.registeredTeachers) && !admin) {
      return forbiddenResponse("เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขรายชื่อครูทั้งระบบได้");
    }
    const schoolPatch: { school_classrooms?: unknown[]; school_teachers?: unknown[] } = {};
    if (Array.isArray(body?.schoolClassrooms)) schoolPatch.school_classrooms = body.schoolClassrooms;
    if (Array.isArray(body?.schoolTeachers)) schoolPatch.school_teachers = body.schoolTeachers;
    const teachersSaved = Array.isArray(body?.registeredTeachers) ? await saveRegisteredTeachers(body.registeredTeachers) : "ok";
    const schoolSaved = Object.keys(schoolPatch).length ? await saveSchoolHub(user.id, schoolPatch) : "ok";
    if (teachersSaved !== MISSING && schoolSaved !== MISSING) {
      const view = await dbView(user, admin);
      if (view !== MISSING) return NextResponse.json({ ok: true, data: view });
    }

    if (Array.isArray(body?.registeredTeachers)) {
      store.registeredTeachers = body.registeredTeachers;
    }
    const school = store.schools[user.id] ?? { schoolClassrooms: [], schoolTeachers: [] };
    if (Array.isArray(body?.schoolClassrooms)) {
      school.schoolClassrooms = body.schoolClassrooms;
    }
    if (Array.isArray(body?.schoolTeachers)) {
      school.schoolTeachers = body.schoolTeachers;
    }
    store.schools[user.id] = school;
    store.updatedAt = new Date().toISOString();

    return NextResponse.json({
      ok: true,
      data: viewFor(store, user.id, admin),
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to update admin hub store" },
      { status: 500 }
    );
  }
}
