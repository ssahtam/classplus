import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/omegaSecurity";
import { studentPortalDatabase as database, studentSessionCookie as cookie } from "@/lib/student-portal/server-config";

const maxAge = 8 * 60 * 60;


function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function setCookie(response: NextResponse, value: string, seconds: number) {
  response.cookies.set(cookie, value, { httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/", maxAge: seconds });
  return response;
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin) return reply({ error: "invalid_origin" }, 403);
  const db = database();
  if (!db) return reply({ error: "student_portal_unavailable" }, 503);
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  if (!checkRateLimit("student-session:" + ip, 30, 60_000).allowed) return reply({ error: "try_later" }, 429);
  const body = await req.json().catch(() => null);
  if (typeof body?.pin !== "string" || !/^(\d{4}|\d{6})$/.test(body.pin) ||
      typeof body?.code !== "string" || !/^(?:[a-f0-9]{12}|[a-f0-9]{4}(?:-[a-f0-9]{4}){2})$/i.test(body.code.trim())) {
    return reply({ error: "invalid_credentials" }, 401);
  }
  const { data, error } = await db.rpc("open_student_session", { p_pin: body.pin, p_code: body.code });
  if (error) return reply({ error: "student_portal_unavailable" }, 503);
  if (!data || typeof data !== "string") return reply({ error: "invalid_credentials" }, 401);
  return setCookie(reply({ ok: true }), data, maxAge);
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(cookie)?.value;
  if (!token) return reply({ error: "sign_in_required" }, 401);
  const db = database();
  if (!db) return reply({ error: "student_portal_unavailable" }, 503);
  const { data, error } = await db.rpc("read_student_session", { p_token: token }).maybeSingle();
  if (error) return reply({ error: "student_portal_unavailable" }, 503);
  if (!data) return setCookie(reply({ error: "sign_in_required" }, 401), "", 0);
  return reply({ student: data });
}

export async function DELETE(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin) return reply({ error: "invalid_origin" }, 403);
  const token = req.cookies.get(cookie)?.value;
  if (token) {
    const db = database();
    if (!db) return reply({ error: "student_portal_unavailable" }, 503);
    const { error } = await db.rpc("close_student_session", { p_token: token });
    if (error) return reply({ error: "student_portal_unavailable" }, 503);
  }
  return setCookie(reply({ ok: true }), "", 0);
}
