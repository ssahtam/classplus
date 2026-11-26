import { NextRequest, NextResponse } from "next/server";
import { studentPortalEnabled } from "@/lib/student-portal/server-config";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  if (!studentPortalEnabled()) return NextResponse.json({ enabled: false }, { headers });
  const room = request.nextUrl.searchParams.get("room") ?? "";
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(room)) return NextResponse.json({ error: "invalid_room" }, { status: 400, headers });
  const db = await createClient();
  const { data, error } = await db.rpc("student_room_pin", { p_room: room });
  if (error) return NextResponse.json({ error: "pin_unavailable" }, { status: error.code === "42501" ? 403 : 503, headers });
  return NextResponse.json({ enabled: true, pin: data }, { headers });
}

export async function POST(request: NextRequest) {
  const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers });
  if (!studentPortalEnabled()) return fail(503, "unavailable");
  if (request.headers.get("origin") !== request.nextUrl.origin) return fail(403, "invalid_origin");
  const body = await request.json().catch(() => null);
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!uuid.test(body?.roomId) || !uuid.test(body?.studentId) || typeof body?.pin !== "string" ||
      !/^(\d{4}|\d{6})$/.test(body.pin)) return fail(400, "invalid_request");
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "sign_in_required");
  const { data, error } = await db.rpc("issue_student_code", { p_room: body.roomId, p_student: body.studentId, p_pin: body.pin });
  if (error) {
    if (error.code === "42501") return fail(403, "access_denied");
    if (error.code === "PT409") return fail(409, "room_pin_changed");
    return fail(503, "unavailable");
  }
  if (typeof data !== "string" || !/^[0-9A-F]{4}(?:-[0-9A-F]{4}){2}$/.test(data)) return fail(503, "unavailable");
  return NextResponse.json({ code: data, pin: body.pin }, { headers });
}
