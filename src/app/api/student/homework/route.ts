import { NextRequest, NextResponse } from "next/server";
import {
  studentPortalDatabase,
  studentSessionCookie,
} from "@/lib/student-portal/server-config";

const reply = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function homework(req: NextRequest, write: boolean) {
  const db = studentPortalDatabase();
  if (!db) return reply({ error: "unavailable" }, 503);
  const token = req.cookies.get(studentSessionCookie)?.value;
  if (!token) return reply({ error: "sign_in_required" }, 401);
  if (write && req.headers.get("origin") !== req.nextUrl.origin)
    return reply({ error: "invalid_origin" }, 403);
  const body = write ? await req.json().catch(() => null) : null;
  if (
    write &&
    (typeof body?.answer !== "string" ||
      !body.answer.trim() ||
      body.answer.length > 20000 ||
      typeof body.id !== "string" ||
      !Number.isInteger(body.version) ||
      (body.prior !== null && typeof body.prior !== "string"))
  )
    return reply({ error: "invalid_answer" }, 400);
  const { data, error } = write
    ? await db.rpc("submit_student_homework", {
        p_token: token,
        p_id: body.id,
        p_version: body.version,
        p_answer: body.answer,
        p_prior: body.prior,
        p_seen_student: body.student,
        p_seen_room: body.room,
      })
    : await db.rpc("student_homework_view", { p_token: token });
  if (error)
    return reply(
      { error: "homework_unavailable" },
      error.code === "42501" ? 401 : error.code === "PT409" ? 409 : 503,
    );
  return reply(write ? { receivedAt: data } : data);
}
export const GET = (req: NextRequest) => homework(req, false);
export const POST = (req: NextRequest) => homework(req, true);
