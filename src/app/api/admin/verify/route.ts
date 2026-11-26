// 📌 หน้าที่: Server-side API สำหรับยืนยันตัวตน Master Admin อย่างปลอดภัย (Rate Limit + ไม่เปิดเผยรหัสผ่านสู่ Client)
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Rate limiting in-memory map: key -> { count: number, resetAt: number }
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local_ip";
    const now = Date.now();

    // 🛡️ 1. ป้องกัน Brute-force: จำกัดสูงสุด 5 ครั้งต่อ 1 นาที
    const rate = rateLimitMap.get(ip);
    if (rate && now < rate.resetAt) {
      if (rate.count >= 5) {
        const remainingSec = Math.ceil((rate.resetAt - now) / 1000);
        return NextResponse.json(
          {
            ok: false,
            error: `มีการกรอกรหัสผ่านผิดเกินกำหนด ระบบถูกล็อกชั่วคราวเพื่อความปลอดภัย กรุณารอ ${remainingSec} วินาที`,
            remainingSec,
          },
          { status: 429 }
        );
      }
    } else {
      rateLimitMap.set(ip, { count: 0, resetAt: now + 60000 });
    }

    // 🛡️ 2. ตรวจสอบสถานะการเข้าสู่ระบบผ่าน Supabase
    let supabaseResponse = NextResponse.next();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return req.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
            supabaseResponse = NextResponse.next();
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // หากยังไม่ได้เข้าสู่ระบบ ไม่อนุญาตให้ปลดล็อกแอดมิน
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: "กรุณาเข้าสู่ระบบบัญชีครูของท่านก่อนเข้าใช้งานศูนย์จัดการแอดมิน",
        },
        { status: 401 }
      );
    }

    // 🛡️ 3. ตรวจสอบว่าอีเมลอยู่ในรายชื่อผู้ดูแลระบบ (ADMIN_EMAILS) หรือไม่
    const adminEmails = (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    if (!user.email || !adminEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        {
          ok: false,
          error: "บัญชีของคุณไม่มีสิทธิ์เข้าถึงศูนย์ควบคุมแอดมิน (Access Denied)",
        },
        { status: 403 }
      );
    }

    // 🛡️ 4. ตรวจสอบรหัสผ่าน PIN แอดมิน (อ่านจาก Environment Variable ฝั่ง Server เท่านั้น)
    const body = await req.json().catch(() => ({}));
    const pin = (body.pin || "").toString().trim();
    // ไม่มีรหัสสำรองในโค้ด: ถ้าไม่ได้ตั้ง CLASSPLUS_ADMIN_PASSWORD จะปลดล็อกไม่ได้
    const validPassword = (process.env.CLASSPLUS_ADMIN_PASSWORD || "").trim();
    if (!validPassword) {
      return NextResponse.json(
        { ok: false, error: "ยังไม่ได้ตั้งรหัสผ่านแอดมินบนเซิร์ฟเวอร์ (CLASSPLUS_ADMIN_PASSWORD)" },
        { status: 503 }
      );
    }

    if (!pin) {
      return NextResponse.json(
        { ok: false, error: "กรุณากรอกรหัสผ่านแอดมิน" },
        { status: 400 }
      );
    }

    if (pin !== validPassword && pin.toUpperCase() !== validPassword.toUpperCase()) {
      // เพิ่มจำนวนการกรอกผิด
      const currentRate = rateLimitMap.get(ip) || { count: 0, resetAt: now + 60000 };
      currentRate.count += 1;
      rateLimitMap.set(ip, currentRate);

      const attemptsLeft = Math.max(0, 5 - currentRate.count);
      return NextResponse.json(
        {
          ok: false,
          error:
            attemptsLeft > 0
              ? `รหัสผ่านแอดมินไม่ถูกต้อง (เหลือโอกาสลองอีก ${attemptsLeft} ครั้ง)`
              : "รหัสผ่านแอดมินไม่ถูกต้อง ระบบถูกล็อกชั่วคราว 1 นาที",
          attemptsLeft,
        },
        { status: 401 }
      );
    }

    // รีเซ็ตตัวนับเมื่อกรอกถูกต้อง
    rateLimitMap.delete(ip);

    // 🛡️ 5. สร้างการตอบกลับพร้อม Token เซสชันแอดมิน
    const res = NextResponse.json({
      ok: true,
      message: "ยืนยันตัวตน Master Admin สำเร็จ ยินดีต้อนรับครับ",
      adminUser: {
        id: user.id,
        email: user.email,
      },
    });

    // ตั้งค่า Cookie แอดมินที่มีความปลอดภัยสูง (HttpOnly, SameSite Lax) อายุ 4 ชั่วโมง
    res.cookies.set("classplus_admin_session", "verified", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 4 * 60 * 60,
      path: "/",
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์แอดมิน" },
      { status: 500 }
    );
  }
}
