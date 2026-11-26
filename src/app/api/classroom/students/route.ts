import { NextRequest, NextResponse } from "next/server";
import {
  CreateStudentSchema,
  UpdateStudentSchema,
  StudentSchema,
} from "@/features/classroom/schemas/classroom.schema";
import {
  getServerStudents,
  upsertServerStudents,
  updateServerStudentById,
  deleteServerStudentById,
} from "@/lib/classroomServerStore";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

/**
 * GET /api/classroom/students?classId=demo-room-1
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get("classId") || "demo-room-1";

    const filtered = getServerStudents(classId);

    const parsed = z.array(StudentSchema).safeParse(filtered);
    if (!parsed.success) {
      console.error("[API:GET /students] Contract validation failed:", parsed.error.flatten());
    }

    return NextResponse.json(
      {
        success: true,
        data: filtered,
        total: filtered.length,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[API:GET /students] Internal error:", error);
    return NextResponse.json(
      {
        error: "เกิดข้อผิดพลาดในการโหลดข้อมูลนักเรียน",
        code: "INTERNAL_SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/classroom/students
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json(
        {
          error: "ข้อมูล Request Body ต้องเป็น JSON ที่ถูกต้อง",
          code: "INVALID_JSON",
        },
        { status: 400 }
      );
    }

    const validation = CreateStudentSchema.safeParse(rawBody);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "ข้อมูลไม่ผ่านการตรวจสอบความถูกต้อง",
          code: "VALIDATION_ERROR",
          details: validation.error.flatten().fieldErrors,
        },
        { status: 422 }
      );
    }

    const input = validation.data;
    const newStudent = {
      id: `student-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      classId: input.classId,
      name: input.name,
      number: input.number,
      studentCode: input.studentCode,
      points: input.points ?? 0,
      avatar: input.avatar || "avatar-1",
      photo: input.photo,
      nickname: input.nickname,
      attendanceStatus: null as null,
    };

    upsertServerStudents([newStudent]);

    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("students").upsert({
          id: newStudent.id,
          classroom_id: newStudent.classId,
          name: newStudent.name,
          student_number: newStudent.number,
          student_code: newStudent.studentCode || null,
          points: newStudent.points,
          avatar: newStudent.avatar,
          attendance_status: null,
        });
      }
    } catch {
      /* fallback to server store */
    }

    return NextResponse.json(
      {
        success: true,
        message: "เพิ่มนักเรียนสำเร็จ",
        data: newStudent,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[API:POST /students] Internal error:", error);
    return NextResponse.json(
      {
        error: "เกิดข้อผิดพลาดในการบันทึกข้อมูลนักเรียน",
        code: "INTERNAL_SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}

/**
 * PUT / PATCH /api/classroom/students
 */
export async function PUT(request: NextRequest) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json(
        {
          error: "ข้อมูล Request Body ต้องเป็น JSON ที่ถูกต้อง",
          code: "INVALID_JSON",
        },
        { status: 400 }
      );
    }

    const validation = UpdateStudentSchema.safeParse(rawBody);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "ข้อมูลอัปเดตนักเรียนไม่ถูกต้อง",
          code: "VALIDATION_ERROR",
          details: validation.error.flatten().fieldErrors,
        },
        { status: 422 }
      );
    }

    const { id, ...patch } = validation.data;
    const updated = updateServerStudentById(id, patch);
    if (!updated) {
      return NextResponse.json(
        {
          error: "ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข",
          code: "NOT_FOUND",
        },
        { status: 404 }
      );
    }

    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from("students")
          .update({
            name: updated.name,
            student_number: updated.number,
            points: updated.points,
            avatar: updated.avatar,
          })
          .eq("id", id);
      }
    } catch {
      /* fallback to server store */
    }

    return NextResponse.json(
      {
        success: true,
        message: "อัปเดตข้อมูลนักเรียนสำเร็จ",
        data: updated,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[API:PUT /students] Internal error:", error);
    return NextResponse.json(
      {
        error: "เกิดข้อผิดพลาดในการอัปเดตข้อมูลนักเรียน",
        code: "INTERNAL_SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}

export const PATCH = PUT;

/**
 * DELETE /api/classroom/students?id=...
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    let studentId = searchParams.get("id") || "";
    if (!studentId) {
      const body = await request.json().catch(() => null);
      if (body?.id) studentId = String(body.id);
    }

    if (!studentId) {
      return NextResponse.json(
        {
          error: "กรุณาระบุรหัสนักเรียน (id) ที่ต้องการลบ",
          code: "MISSING_ID",
        },
        { status: 400 }
      );
    }

    const deleted = deleteServerStudentById(studentId);
    if (!deleted) {
      return NextResponse.json(
        {
          error: "ไม่พบข้อมูลนักเรียนที่ต้องการลบ",
          code: "NOT_FOUND",
        },
        { status: 404 }
      );
    }

    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("students").delete().eq("id", studentId);
      }
    } catch {
      /* fallback to server store */
    }

    return NextResponse.json(
      {
        success: true,
        message: "ลบข้อมูลนักเรียนสำเร็จ",
        id: studentId,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[API:DELETE /students] Internal error:", error);
    return NextResponse.json(
      {
        error: "เกิดข้อผิดพลาดในการลบข้อมูลนักเรียน",
        code: "INTERNAL_SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}
