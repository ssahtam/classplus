// 📌 หน้าที่: API สำหรับออก License Key ของ Class+ (ฝั่ง Server เท่านั้น — ไม่มี Secret อยู่ใน Client Bundle)
// 🛡️ สิทธิ์การออกคีย์:
//    - ผู้ดูแลระบบ (ADMIN_EMAILS) ออกได้ทุก Tier
//    - ครู/สถานศึกษาที่เข้าสู่ระบบแล้ว ออกได้เฉพาะ Tier โรงเรียน (SCH365) สำหรับสมัคร School Admin
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateClassPlusLicenseKeys } from "@/lib/license-server";
import {
  LICENSE_TIER_META,
  isLicenseTierCode,
} from "@/lib/license-types";

const SELF_SERVICE_TIER = "SCH365";

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const rawTier = String(body?.tier || "").trim().toUpperCase();
    if (!isLicenseTierCode(rawTier)) {
      return NextResponse.json(
        { ok: false, error: "ไม่พบประเภท License Key ที่ระบุ กรุณาเลือกแพ็กเกจใหม่อีกครั้ง" },
        { status: 400 }
      );
    }

    const requestedCount = Number(body?.count ?? 1);
    const count = Math.max(1, Math.min(50, Number.isFinite(requestedCount) ? Math.floor(requestedCount) : 1));

    const supabaseConfigured = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    let isAdmin = false;
    let isAuthenticated = false;

    if (supabaseConfigured) {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user?.email) {
          isAuthenticated = true;
          isAdmin = getAdminEmails().includes(user.email.toLowerCase());
        } else if (user?.id) {
          isAuthenticated = true;
        }
      } catch {
        /* การตรวจสอบสิทธิ์ล้มเหลว ให้ถือว่ายังไม่เข้าสู่ระบบ */
      }

      // โหมดนักพัฒนาบนเครื่อง local (สอดคล้องกับ middleware: dev_session)
      if (!isAuthenticated && process.env.NODE_ENV !== "production") {
        if (req.cookies.get("dev_session")?.value === "true") {
          isAuthenticated = true;
          isAdmin = true;
        }
      }

      if (!isAuthenticated) {
        return NextResponse.json(
          { ok: false, error: "กรุณาเข้าสู่ระบบก่อนออก License Key" },
          { status: 401 }
        );
      }

      if (!isAdmin && rawTier !== SELF_SERVICE_TIER) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "บัญชีนี้ไม่มีสิทธิ์ออก License Key ประเภทนี้ กรุณาติดต่อผู้ดูแลระบบ หรือสมัครแพ็กเกจผ่านช่องทางชำระเงิน",
          },
          { status: 403 }
        );
      }
    }
    // หากยังไม่ได้ตั้งค่า Supabase (โหมดใช้งานออฟไลน์ในเครื่องเดียว)
    // ระบบจะอนุญาตให้ออกคีย์ได้จากฝั่ง Server โดย Secret ยังคงไม่รั่วไปยัง Browser

    const keys = generateClassPlusLicenseKeys(rawTier, count);
    const meta = LICENSE_TIER_META[rawTier];

    return NextResponse.json({
      ok: true,
      tier: rawTier,
      count: keys.length,
      keys,
      licenseKey: keys[0],
      meta,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "ไม่สามารถออก License Key ได้ในขณะนี้" },
      { status: 500 }
    );
  }
}
