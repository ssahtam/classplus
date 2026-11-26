import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { studentPortalEnabled } from "@/lib/student-portal/server-config";

const reply = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function publication(req: NextRequest, write: boolean) {
  if (!studentPortalEnabled())
    return write
      ? reply({ error: "unavailable" }, 503)
      : reply({ enabled: false });
  if (write && req.headers.get("origin") !== req.nextUrl.origin)
    return reply({ error: "invalid_origin" }, 403);
  const room = req.nextUrl.searchParams.get("room"),
    id = req.nextUrl.searchParams.get("id");
  if (!room || !id) return reply({ enabled: true, error: "missing_task" }, 400);
  const db = await createClient();
  const body = write ? await req.json().catch(() => null) : null;
  if (req.method === "PUT") {
    if (
      !Number.isFinite(body?.score) ||
      typeof body.feedback !== "string" ||
      body.feedback.length > 4000 ||
      !Number.isInteger(body.version) ||
      !Number.isInteger(body.gradeVersion) ||
      typeof body.student !== "string" ||
      typeof body.receipt !== "string"
    )
      return reply({ error: "invalid_grade" }, 400);
    const { data, error } = await db.rpc("return_student_homework_grade", {
      p_room: room,
      p_id: id,
      p_student: body.student,
      p_task_version: body.version,
      p_receipt: body.receipt,
      p_grade_version: body.gradeVersion,
      p_score: body.score,
      p_feedback: body.feedback,
    });
    if (error)
      return reply(
        { error: "grade_failed" },
        error.code === "42501"
          ? 403
          : error.code === "PT409"
            ? 409
            : error.code.startsWith("22")
              ? 400
              : 503,
      );
    return reply({ version: data });
  }
  const withdraw = req.method === "PATCH";
  if (withdraw && !Number.isInteger(body?.expected))
    return reply({ error: "invalid_version" }, 400);
  if (
    write &&
    !withdraw &&
    (!body ||
      typeof body.title !== "string" ||
      typeof body.instructions !== "string" ||
      !Number.isInteger(body.expected) ||
      !Number.isInteger(body.maxScore))
  )
    return reply({ error: "invalid_task" }, 400);
  const { data, error } = withdraw
    ? await db.rpc("withdraw_student_homework", {
        p_room: room,
        p_id: id,
        p_expected: body.expected,
      })
    : write
      ? await db.rpc("publish_student_homework", {
          p_room: room,
          p_id: id,
          p_title: body.title,
          p_instructions: body.instructions,
          p_date: body.date,
          p_time: body.time,
          p_score: body.maxScore,
          p_expected: body.expected,
        })
      : await db.rpc("teacher_student_homework", { p_room: room, p_id: id });
  if (error)
    return reply(
      { enabled: true, error: "publication_failed" },
      error.code === "42501" ? 403 : error.code === "PT409" ? 409 : 503,
    );
  if (write) return reply({ version: data });
  if (!data || data.withdrawn) return reply({ enabled: true, publication: data });
  const pin = await db.rpc("student_room_pin", { p_room: room });
  return reply({ enabled: true, publication: data, pin: pin.error ? null : pin.data });
}
export const GET = (req: NextRequest) => publication(req, false);
export const POST = (req: NextRequest) => publication(req, true);
export const PATCH = (req: NextRequest) => publication(req, true);
export const PUT = (req: NextRequest) => publication(req, true);
