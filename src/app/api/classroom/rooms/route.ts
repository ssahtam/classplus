import { NextRequest, NextResponse } from "next/server";
import {
  findServerClassroomByPin,
  getServerClassrooms,
  getServerStudents,
  updateServerClassroomPin,
  upsertServerClassrooms,
  upsertServerStudents,
} from "@/lib/classroomServerStore";
import { sanitizePin } from "@/lib/omegaSecurity";
import { getServerUser, unauthorizedResponse } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rawPin = req.nextUrl.searchParams.get("pin");
  const classId = req.nextUrl.searchParams.get("classId");

  if (rawPin) {
    const cleanPin = sanitizePin(rawPin, 10);
    if (!cleanPin) {
      return NextResponse.json({ found: false, error: "INVALID_PIN" }, { status: 400 });
    }
    const found = findServerClassroomByPin(cleanPin);
    if (!found) {
      return NextResponse.json({ found: false, pin: cleanPin });
    }
    return NextResponse.json({
      found: true,
      pin: cleanPin,
      classroom: found.classroom,
      students: found.students,
    });
  }

  // ผู้ปกครองหน้า /leave ขอรายชื่อได้เฉพาะห้องที่รู้ classId; การดึงทุกห้องต้องเป็นครูที่ล็อกอิน
  if (classId) {
    return NextResponse.json({
      ok: true,
      classrooms: getServerClassrooms().filter((c) => c.id === classId),
      students: getServerStudents(classId),
    });
  }
  if (!(await getServerUser(req))) return unauthorizedResponse();
  return NextResponse.json({
    ok: true,
    classrooms: getServerClassrooms(),
    students: getServerStudents(),
  });
}

export async function POST(req: NextRequest) {
  try {
    if (!(await getServerUser(req))) return unauthorizedResponse();
    const body = await req.json();
    const action = body?.action || "sync_rooms";

    if (action === "shuffle_pin") {
      const classId = String(body.classId || "").trim();
      const pin = sanitizePin(String(body.pin || ""), 10);
      if (!classId || !pin) {
        return NextResponse.json({ ok: false, error: "MISSING_PARAMS" }, { status: 400 });
      }
      if (Array.isArray(body.classrooms)) {
        upsertServerClassrooms(body.classrooms);
      }
      const updated = updateServerClassroomPin(classId, pin);
      return NextResponse.json({
        ok: true,
        classroom: updated,
        classrooms: getServerClassrooms(),
      });
    }

    if (Array.isArray(body.classrooms) && body.classrooms.length > 0) {
      upsertServerClassrooms(body.classrooms);
    }
    if (Array.isArray(body.students) && body.students.length > 0) {
      upsertServerStudents(body.students);
    }

    return NextResponse.json({
      ok: true,
      classrooms: getServerClassrooms(),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "SYNC_FAILED" },
      { status: 500 }
    );
  }
}
