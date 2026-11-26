// 📌 หน้าที่: ตัวช่วยจัดการระบบ Authentication, ข้อความแจ้งเตือนภาษาไทย, และ Guest Mode
import { FREE_ACCESS } from "@/lib/features";

/**
 * แปลงข้อความ Error ภาษาอังกฤษจาก Supabase ให้เป็นภาษาไทยที่สุภาพ เข้าใจง่าย และตรงจุด
 */
export function getThaiAuthErrorMessage(error: unknown): string {
  if (!error) return "";
  const msg = typeof error === "string" ? error : error instanceof Error ? error.message : String(error);

  const lower = msg.toLowerCase();

  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) {
    return "อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่อีกครั้ง";
  }
  if (lower.includes("user already registered") || lower.includes("email already in use")) {
    return "อีเมลนี้มีบัญชีในระบบแล้ว กรุณาเข้าสู่ระบบหรือใช้ฟังก์ชันลืมรหัสผ่าน";
  }
  if (lower.includes("email not confirmed") || lower.includes("email link is invalid or has expired")) {
    return "อีเมลนี้ยังไม่ได้ยืนยัน กรุณาตรวจสอบกล่องจดหมายของคุณเพื่อกดยืนยันตัวตนก่อนเข้าสู่ระบบ";
  }
  if (lower.includes("password should be at least")) {
    return "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "มีการส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง";
  }
  if (lower.includes("network") || lower.includes("failed to fetch")) {
    return "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต";
  }
  if (lower.includes("token has expired") || lower.includes("session expired")) {
    return "เซสชันของคุณหมดอายุแล้ว กรุณาเข้าสู่ระบบใหม่อีกครั้ง";
  }
  if (lower.includes("user not found")) {
    return "ไม่พบบัญชีผู้ใช้นี้ในระบบ";
  }
  if (lower.includes("anonymous sign-in")) {
    return "เกิดข้อผิดพลาดในการเข้าสู่ระบบแบบผู้เยี่ยมชม";
  }

  // ค่าทั่วไป fallback
  return msg;
}

// คีย์สำหรับจัดการ Guest Mode และ Session
export const GUEST_MODE_COOKIE = "guest_mode";
export const GUEST_MODE_STORAGE_KEY = "teacher_hub_guest_mode";
export const SESSION_LAST_ACTIVE_KEY = "teacher_hub_last_active_timestamp";
export const REMEMBER_ME_STORAGE_KEY = "teacher-hub-remember-me";
export const REMEMBERED_EMAIL_KEY = "teacher-hub-remembered-email";

/**
 * รายการฟีเจอร์พรีเมียมที่จำกัดสำหรับแพ็กเกจฟรี (ต้องมีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP)
 */
export const GUEST_LOCKED_FEATURES: Record<string, { title: string; desc: string }> = {
  "/dashboard/ai-lesson-plan": {
    title: "AI แผนการสอน 10 องค์ประกอบมาตรฐาน 🌸",
    desc: "ระบบร่างแผนการจัดการเรียนรู้ 10 องค์ประกอบตามมาตรฐานหลักสูตรแกนกลาง เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/ai-worksheet": {
    title: "ระบบสร้างข้อสอบ & ใบงาน AI 📝",
    desc: "ระบบสร้างแบบฝึกหัดและข้อสอบวิเคราะห์ตามมาตรฐานตัวชี้วัด เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/assignments": {
    title: "ระบบงานมอบหมาย & การบ้าน 📚",
    desc: "ระบบตรวจการบ้าน เช็คงานค้าง และส่งต่อผลงานนักเรียน เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/reports": {
    title: "รายงานสถิติและผลการเรียน 📈",
    desc: "ระบบวิเคราะห์พัฒนาการรายบุคคลและภาพรวมชั้นเรียน เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/student-letter": {
    title: "ระบบหนังสือลา & ขออนุญาต 📄",
    desc: "ระบบร่างหนังสือขออนุญาตและหนังสือลาพร้อมลายเซ็น เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/page-number": {
    title: "ระบบจัดเลขหน้าเอกสาร Word 📑",
    desc: "เครื่องมือจัดเลขหน้าเอกสารทางการ เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/teacher-links": {
    title: "ระบบรวมลิงก์ห้องเรียน 🔗",
    desc: "ระบบสร้างหน้าโปรไฟล์รวมลิงก์สำหรับนักเรียนและผู้ปกครอง เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/research-analysis": {
    title: "ชุดวิเคราะห์คุณภาพเครื่องมือวิจัย 📊",
    desc: "ครบ 5 โมดูล ทั้ง IOC, ข้อสอบปรนัย, ข้อสอบอัตนัย, แบบสอบถาม และคู่มือ พร้อมส่งออก Word & Excel มาตรฐานงานวิจัยและ วPA",
  },
  "/dashboard/tools/item-analysis": {
    title: "ชุดวิเคราะห์ข้อสอบ & IOC 🔬",
    desc: "เครื่องมือประเมินคุณภาพข้อสอบรายข้อและความเชื่อมั่น เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/ioc-calculator": {
    title: "เครื่องมือคำนวณ IOC 📊",
    desc: "ประเมินความสอดคล้องของผู้เชี่ยวชาญ เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/tools/bmi-calculator": {
    title: "ระบบคำนวณโภชนาการและ BMI ⚖️",
    desc: "ระบบตรวจสุขภาพและประเมินเกณฑ์การเจริญเติบโต เปิดให้ใช้งานเฉพาะคุณครูที่มีสิทธิ์ Class+ PRO หรือกรอกโค้ดสิทธิ์ VIP เท่านั้น",
  },
  "/dashboard/admin": {
    title: "ศูนย์จัดการระบบหลังบ้าน (Admin Only) 🔒",
    desc: "พื้นที่ความปลอดภัยระดับสูง สงวนสิทธิ์เฉพาะผู้ดูแลระบบ Master Admin ที่เข้าสู่ระบบเท่านั้น",
  },
};

/**
 * ตรวจสอบว่า Route ที่ระบุถูกล็อกสำหรับแพ็กเกจฟรีหรือไม่
 */
export function isRouteLockedForGuest(
  pathname: string,
  isVip: boolean = false
): { locked: boolean; info?: { title: string; desc: string } } {
  // หากมีสิทธิ์ VIP แล้ว (ทั้งจากคูปอง TEACHERVIP หรือแพ็กเกจ Pro) ให้ปลดล็อกทุกฟีเจอร์ทันที
  if (isVip || FREE_ACCESS) return { locked: false };

  for (const [route, info] of Object.entries(GUEST_LOCKED_FEATURES)) {
    if (pathname === route || pathname.startsWith(route + "/")) {
      return { locked: true, info };
    }
  }
  return { locked: false };
}

/**
 * โหมดทดลองใช้งาน (Guest Mode) ถูกยกเลิกถาวร - บังคับสมัครสมาชิก / เข้าสู่ระบบก่อนใช้งาน
 */
export function enableGuestMode() {
  clearGuestMode();
}

/**
 * ตรวจสอบสถานะโหมดทดลอง (ถูกยกเลิกแล้ว คืนค่า false เสมอ)
 */
export function isGuestModeActive(): boolean {
  return false;
}

/**
 * ล้างคุกกี้และข้อมูลโหมด Guest เก่าที่ตกค้างในเบราว์เซอร์
 */
export function clearGuestMode() {
  if (typeof document !== "undefined") {
    document.cookie = `${GUEST_MODE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    try {
      localStorage.removeItem(GUEST_MODE_STORAGE_KEY);
      localStorage.removeItem(SESSION_LAST_ACTIVE_KEY);
    } catch {
      /* ignore */
    }
  }
}

/**
 * ตรวจสอบเซสชันหมดอายุ 24 ชั่วโมง (กรณีไม่ได้กด Remember Me)
 * คืนค่า true หากเซสชันหมดอายุเกิน 24 ชั่วโมงแล้ว
 */
export function checkInactivityExpiry(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const isRemembered = localStorage.getItem(REMEMBER_ME_STORAGE_KEY) === "true";
    if (isRemembered) {
      // บันทึกเวลาล่าสุดไว้เสมอ
      localStorage.setItem(SESSION_LAST_ACTIVE_KEY, Date.now().toString());
      return false;
    }

    const lastActiveStr = localStorage.getItem(SESSION_LAST_ACTIVE_KEY);
    if (!lastActiveStr) {
      localStorage.setItem(SESSION_LAST_ACTIVE_KEY, Date.now().toString());
      return false;
    }

    const lastActive = parseInt(lastActiveStr, 10);
    const now = Date.now();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

    if (now - lastActive > TWENTY_FOUR_HOURS_MS) {
      return true; // หมดอายุ
    }

    // อัปเดตเวลาล่าสุด
    localStorage.setItem(SESSION_LAST_ACTIVE_KEY, now.toString());
    return false;
  } catch {
    return false;
  }
}
