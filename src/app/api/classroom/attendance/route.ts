import { NextRequest, NextResponse } from "next/server";
import {
  UpdateAttendanceSchema,
  BatchAttendanceSchema,
} from "@/features/classroom/schemas/classroom.schema";
import {
  recordServerAttendance,
  getServerAttendanceLogs,
  getServerStudents,
  getServerClassrooms,
} from "@/lib/classroomServerStore";
import { createClient } from "@/lib/supabase/server";
import {
  AttendanceWriteError,
  AttendanceReadError,
  attendanceDateInThailand,
  requireAttendanceDate,
  persistAttendance,
  readAttendance,
} from "@/lib/attendancePersistence";

/**
 * GET /api/classroom/attendance?classId=...&studentId=...&date=...
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");

    if (mode === "demo") {
      const hasClassId = searchParams.has("classId");
      const rawClassId = searchParams.get("classId");
      if (hasClassId && (!rawClassId || !rawClassId.trim())) {
        return NextResponse.json(
          { success: false, error: "Invalid classId format", code: "VALIDATION_ERROR" },
          { status: 422 }
        );
      }
      const cleanClassId = rawClassId?.trim();
      if (cleanClassId) {
        const demoRooms = getServerClassrooms();
        if (!cleanClassId.startsWith("demo-") || !demoRooms.some((r) => r.id === cleanClassId)) {
          return NextResponse.json(
            { success: false, error: "Only demo classrooms are allowed in demo mode", code: "FORBIDDEN" },
            { status: 403 }
          );
        }
      }

      const hasStudentId = searchParams.has("studentId");
      const rawStudentId = searchParams.get("studentId");
      if (hasStudentId && (!rawStudentId || !rawStudentId.trim())) {
        return NextResponse.json(
          { success: false, error: "Invalid studentId format", code: "VALIDATION_ERROR" },
          { status: 422 }
        );
      }
      const cleanStudentId = rawStudentId?.trim();
      if (cleanStudentId) {
        const demoStudents = getServerStudents();
        if (!cleanStudentId.startsWith("demo-") || !demoStudents.some((s) => s.id === cleanStudentId)) {
          return NextResponse.json(
            { success: false, error: "Only demo students are allowed in demo mode", code: "FORBIDDEN" },
            { status: 403 }
          );
        }
      }

      const hasDate = searchParams.has("date");
      const rawDate = searchParams.get("date");
      if (hasDate && (!rawDate || !rawDate.trim())) {
        return NextResponse.json(
          { success: false, error: "Invalid attendance date", code: "VALIDATION_ERROR" },
          { status: 422 }
        );
      }
      let cleanDate: string | undefined;
      if (rawDate) {
        try {
          cleanDate = requireAttendanceDate(rawDate.trim());
        } catch {
          return NextResponse.json(
            { success: false, error: "Invalid attendance date", code: "VALIDATION_ERROR" },
            { status: 422 }
          );
        }
      }

      const demoStudents = getServerStudents();
      const validDemoStudents = demoStudents.filter(
        (s) => s.id.startsWith("demo-") && s.classId.startsWith("demo-")
      );
      const validDemoStudentIds = new Set(validDemoStudents.map((s) => s.id));
      const demoStudentClassMap = new Map(validDemoStudents.map((s) => [s.id, s.classId]));

      const logs = getServerAttendanceLogs({
        classId: cleanClassId,
        studentId: cleanStudentId,
        date: cleanDate,
      });

      const safeLogs = logs
        .filter((log) => {
          if (!validDemoStudentIds.has(log.studentId)) return false;
          const assignedClassId = demoStudentClassMap.get(log.studentId);
          if (log.classId && !log.classId.startsWith("demo-")) return false;
          if (cleanClassId && (log.classId || assignedClassId) !== cleanClassId) return false;
          return true;
        })
        .map((log) => ({
          studentId: log.studentId,
          classId: log.classId || demoStudentClassMap.get(log.studentId) || "",
          date: log.date,
          status: log.status,
        }));

      return NextResponse.json(
        {
          success: true,
          data: safeLogs,
          total: safeLogs.length,
        },
        { status: 200 }
      );
    }

    // Normal mode: Authenticated Supabase client
    let user = null;
    let client = null;
    try {
      client = await createClient();
      const {
        data: { user: authUser },
        error: authError,
      } = await client.auth.getUser();

      if (!authError && authUser) {
        user = authUser;
      }
    } catch {
      // Cookie or client initialization failed -> unauthenticated
    }

    if (!user || !client) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const hasClassId = searchParams.has("classId");
    const rawClassId = searchParams.get("classId");
    if (hasClassId && (!rawClassId || !rawClassId.trim())) {
      return NextResponse.json(
        { success: false, error: "Invalid classId format", code: "VALIDATION_ERROR" },
        { status: 422 }
      );
    }

    const hasStudentId = searchParams.has("studentId");
    const rawStudentId = searchParams.get("studentId");
    if (hasStudentId && (!rawStudentId || !rawStudentId.trim())) {
      return NextResponse.json(
        { success: false, error: "Invalid studentId format", code: "VALIDATION_ERROR" },
        { status: 422 }
      );
    }

    const hasDate = searchParams.has("date");
    const rawDate = searchParams.get("date");
    if (hasDate && (!rawDate || !rawDate.trim())) {
      return NextResponse.json(
        { success: false, error: "Invalid attendance date", code: "VALIDATION_ERROR" },
        { status: 422 }
      );
    }

    const records = await readAttendance(client, user.id, {
      classId: rawClassId ?? undefined,
      studentId: rawStudentId ?? undefined,
      date: rawDate ?? undefined,
    });

    return NextResponse.json(
      {
        success: true,
        data: records,
        total: records.length,
      },
      { status: 200 }
    );
  } catch (error) {
    const status =
      error instanceof AttendanceReadError
        ? error.status
        : error instanceof AttendanceWriteError
        ? error.status
        : 500;
    const code =
      status === 403
        ? "FORBIDDEN"
        : status === 422
        ? "VALIDATION_ERROR"
        : status === 401
        ? "UNAUTHORIZED"
        : "DATABASE_ERROR";
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "เกิดข้อผิดพลาดในการโหลดข้อมูลการเช็คชื่อ",
        code,
      },
      { status }
    );
  }
}

/** POST /api/classroom/attendance; only explicit demo requests use the process store. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON", code: "INVALID_JSON" }, { status: 400 });
    }
    const batch = Array.isArray(body.studentIds);
    const parsed = batch ? BatchAttendanceSchema.safeParse(body) : UpdateAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid attendance input", code: "VALIDATION_ERROR" }, { status: 422 });
    }
    // Re-parse by branch to retain the existing single/batch request contracts.
    const single = batch ? null : UpdateAttendanceSchema.parse(body);
    const group = batch ? BatchAttendanceSchema.parse(body) : null;
    const ids = [...new Set(group ? group.studentIds : [single!.studentId])];
    const status = parsed.data.status;
    const today = attendanceDateInThailand();
    const date = requireAttendanceDate(parsed.data.date ?? today);
    const explicitDemo = request.nextUrl.searchParams.get("mode") === "demo";
    if (explicitDemo) {
      const students = getServerStudents();
      if ((group && !group.classId.startsWith("demo-")) || ids.some(id =>
        !id.startsWith("demo-") || !students.some(s => s.id === id && s.classId.startsWith("demo-") && (!group || s.classId === group.classId))
      )) {
        throw new AttendanceWriteError("Only demo students are allowed in demo mode", 403);
      }
      // The current store also updates status; reject historical demo edits to avoid changing today's cache.
      if (date !== today) throw new AttendanceWriteError("Historical demo edits are not supported", 422);
      const saved = ids.map(studentId => recordServerAttendance({
        studentId, status, date, leaveSubType: single?.leaveSubType ?? null,
      }));
      return NextResponse.json({ success: true, mode: "demo", data: batch ? saved : saved[0] });
    }
    const client = await createClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ success: false, error: "Authentication required", code: "UNAUTHORIZED" }, { status: 401 });
    }
    const saved = await persistAttendance(client, user.id, {
      studentIds: ids, classId: group?.classId, status, date,
    }, today);
    return NextResponse.json({ success: true, data: batch ? saved : saved[0] });
  } catch (error) {
    const status = error instanceof AttendanceWriteError ? error.status : 500;
    return NextResponse.json({
      success: false,
      error: error instanceof AttendanceWriteError ? error.message : "Unable to save attendance",
      code: status === 403 ? "FORBIDDEN" : status === 422 ? "VALIDATION_ERROR" : "ATTENDANCE_WRITE_FAILED",
    }, { status });
  }
}
