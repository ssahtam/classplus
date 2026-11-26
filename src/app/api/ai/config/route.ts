// 📌 หน้าที่: ตรวจสอบและตั้งค่า Gemini API Key สำหรับระบบ AI สร้างแผนการสอน (เฉพาะ Admin เท่านั้น)
// ป้องกันความปลอดภัยระดับ Production: บล็อกผู้ใช้ทั่วไปไม่ให้เข้าถึงหรือเขียนทับ Key ส่วนกลางของระบบ
import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/promptpay-qr";

export async function GET() {
  const envKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    "";

  return NextResponse.json({
    hasKey: Boolean(envKey && envKey.trim().length > 10),
    model: process.env.GEMINI_MODEL || "gemini-flash-lite-latest",
    status: "ready",
    multiTenantReady: true,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const adminPassword = body?.adminPassword || request.headers.get("x-admin-password") || "";

    // 🔒 ตรวจสอบสิทธิ์ Admin สูงสุด ไม่อนุญาตให้ผู้ใช้ทั่วไปแอบแก้ไขคีย์ของระบบ
    if (!verifyAdminPassword(adminPassword)) {
      return NextResponse.json(
        {
          error: "UNAUTHORIZED_ADMIN",
          message: "ต้องใช้รหัสผ่านผู้ดูแลระบบ (Admin) ในการจัดการการเชื่อมต่อ AI ส่วนกลาง",
        },
        { status: 401 }
      );
    }

    const apiKey = (body?.apiKey || "").trim();
    if (!apiKey) {
      return NextResponse.json({ error: "กรุณาระบุ API Key" }, { status: 400 });
    }

    // ทดสอบเรียก Gemini API เพื่อตรวจสอบความถูกต้องของคีย์
    const testUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const testRes = await fetch(testUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "ping" }] }],
        generationConfig: { maxOutputTokens: 5 },
      }),
    });

    if (!testRes.ok) {
      const errText = await testRes.text();
      return NextResponse.json(
        {
          error: `API Key ไม่สามารถใช้งานได้ (${testRes.status}): ${errText.slice(0, 150)}`,
        },
        { status: 400 }
      );
    }

    // อัปเดต runtime environment variable ในหน่วยความจำเท่านั้น (ไม่เขียนไฟล์ .env.local จาก API)
    // ค่าถาวร: ตั้ง GEMINI_API_KEY ใน Environment Variables ของ hosting (เช่น Vercel) เอง
    process.env.GEMINI_API_KEY = apiKey;

    return NextResponse.json({
      success: true,
      message: "เชื่อมต่อกับ Google Gemini API สำเร็จ (ใช้ได้จนกว่าเซิร์ฟเวอร์รีสตาร์ท — ตั้งค่าถาวรที่ Environment Variables ของ hosting)",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "เกิดข้อผิดพลาดในการตรวจสอบคีย์" },
      { status: 500 }
    );
  }
}
