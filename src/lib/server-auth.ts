// 📌 หน้าที่: ตรวจตัวตนผู้ใช้ฝั่ง server สำหรับ API routes (แหล่งเดียว)
// - ใช้ `supabase.auth.getUser()` เท่านั้น: ห้ามเชื่อคุกกี้ที่ client ตั้งเอง (vip_active, guest_mode, ชื่อคุกกี้ sb-*)
// - ผู้ดูแลระบบ = อีเมลจริงของผู้ใช้อยู่ใน ADMIN_EMAILS (บัญชีไม่มีอีเมลไม่ใช่แอดมิน)
// - เทสต์เรียก route handler ตรง ๆ ได้ผ่าน setServerUserResolverForTests (ไม่มีทางลัดใน production)
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseAdminEmails } from "@/lib/navigation/admin-visibility";

export type ServerUser = { id: string; email?: string | null; user_metadata?: Record<string, unknown> };
type Resolver = (request?: Request) => Promise<ServerUser | null>;

const defaultResolver: Resolver = async () => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return (data?.user as ServerUser | null) ?? null;
  } catch {
    return null;
  }
};

let resolver: Resolver = defaultResolver;

/** เทสต์เท่านั้น: แทนที่ตัวตรวจผู้ใช้; ส่ง null เพื่อคืนค่าเดิม */
export function setServerUserResolverForTests(next: Resolver | null): void {
  if (process.env.NODE_ENV === "production") throw new Error("setServerUserResolverForTests is test-only");
  resolver = next ?? defaultResolver;
}

export async function getServerUser(request?: Request): Promise<ServerUser | null> {
  return resolver(request);
}

export function isAdminUser(user: ServerUser | null | undefined): boolean {
  const email = (user?.email || "").trim().toLowerCase();
  return Boolean(email) && parseAdminEmails(process.env.ADMIN_EMAILS).includes(email);
}

const noStore = { "Cache-Control": "private, no-store" };

export function unauthorizedResponse(message = "กรุณาเข้าสู่ระบบด้วยบัญชีครู") {
  return NextResponse.json({ ok: false, error: "UNAUTHORIZED", message }, { status: 401, headers: noStore });
}

export function forbiddenResponse(message = "ไม่มีสิทธิ์เข้าถึงข้อมูลนี้") {
  return NextResponse.json({ ok: false, error: "FORBIDDEN", message }, { status: 403, headers: noStore });
}
