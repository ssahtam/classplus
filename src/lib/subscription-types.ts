// 📌 หน้าที่: Type Definitions & Server-Safe Constants สำหรับระบบแพ็กเกจสมาชิกและโค้ดโปรโมชั่น (Subscription Types)
// แยกออกจาก Hook/Client APIs เพื่อให้ Server Components และ Route Handlers เรียกใช้ได้อย่างปลอดภัย

export type SubscriptionPlanId =
  | "free"
  | "trial_7d"
  | "trial_15d"
  | "trial_30d"
  | "pro_monthly"
  | "pro_term"
  | "pro_annual"
  | "school_license";

export interface SubscriptionStatus {
  isActive: boolean;
  isVip: boolean;
  planId: SubscriptionPlanId;
  planName: string;
  activatedAt?: string;
  expiresAt?: string;
  daysRemaining: number;
  redeemedCode?: string;
  redeemedHistory: string[];
}

export interface PromoCodeDef {
  code: string;
  days: number;
  planId: SubscriptionPlanId;
  planName: string;
  description: string;
  badge: string;
}

export const STORAGE_SUBSCRIPTION_KEY = "teacher_hub_subscription_v2";
export const STORAGE_VIP_UNLOCK_KEY = "teacher_hub_vip_unlock_all_v1";
export const STORAGE_CUSTOM_PROMOS_KEY = "classplus_custom_promos_v1";
export const STORAGE_MASTER_ADMIN_KEY = "classplus_master_admin_v1";
export const SUBSCRIPTION_EVENT_NAME = "teacher_hub_subscription_updated";

/** รายการโค้ดโปรโมชั่นที่ระบบรองรับ (Case-insensitive) */
export const VALID_PROMO_CODES: Record<string, PromoCodeDef> = {
  FREE7DAYS: {
    code: "FREE7DAYS",
    days: 7,
    planId: "trial_7d",
    planName: "VIP Pro (ทดลองฟรี ๗ วัน)",
    description: "สิทธิ์ปลดล็อกครบทุกฟีเจอร์พรีเมียม ๓๐ รายการ และทุกธีมห้องเรียน ๗ วันเต็ม",
    badge: "⚡ ทดลองฟรี 7 วัน",
  },
  KRU7D: {
    code: "KRU7D",
    days: 7,
    planId: "trial_7d",
    planName: "VIP Pro (ทดลองฟรี ๗ วัน)",
    description: "โค้ดสำหรับคุณครู ทดลองใช้ครบทุกระบบฟรี ๗ วัน",
    badge: "⚡ ทดลองฟรี 7 วัน",
  },
  FREE15DAYS: {
    code: "FREE15DAYS",
    days: 15,
    planId: "trial_15d",
    planName: "VIP Pro (ทดลองฟรี ๑๕ วัน - ครึ่งเดือน)",
    description: "สิทธิ์ปลดล็อกเต็มรูปแบบครึ่งเดือน (๑๕ วัน) ทั้งระบบห้องเรียน คะแนน และเอกสาร ปพ.๕",
    badge: "✨ ทดลองฟรี 15 วัน (ครึ่งเดือน)",
  },
  HALFMONTH: {
    code: "HALFMONTH",
    days: 15,
    planId: "trial_15d",
    planName: "VIP Pro (ทดลองฟรี ๑๕ วัน - ครึ่งเดือน)",
    description: "โค้ดพิเศษทดลองฟรีครึ่งเดือน ๑๕ วัน ใช้งานได้ไม่จำกัด",
    badge: "✨ ทดลองฟรี 15 วัน (ครึ่งเดือน)",
  },
  KRU15D: {
    code: "KRU15D",
    days: 15,
    planId: "trial_15d",
    planName: "VIP Pro (ทดลองฟรี ๑๕ วัน - ครึ่งเดือน)",
    description: "โค้ดพิเศษสำหรับครูไทย ทดลองใช้งานครบทุกฟังก์ชันฟรี ๑๕ วัน",
    badge: "✨ ทดลองฟรี 15 วัน",
  },
  TEACHER2026: {
    code: "TEACHER2026",
    days: 30,
    planId: "trial_30d",
    planName: "VIP Pro (ต้อนรับเปิดเทอม ๓๐ วัน)",
    description: "สิทธิ์พิเศษต้อนรับปีการศึกษาใหม่ ใช้งานได้ฟรี ๓๐ วันเต็ม ๑ เดือน",
    badge: "🎁 ฟรี 1 เดือนเต็ม",
  },
  TEACHERVIP: {
    code: "TEACHERVIP",
    days: 15,
    planId: "trial_15d",
    planName: "VIP Pro (สิทธิ์ครูผู้สอน ๑๕ วัน)",
    description: "สิทธิ์พิเศษคุณครูผู้สอน ทดลองใช้งานระบบฟรี ๑๕ วัน",
    badge: "🧑‍🏫 ครูผู้สอน 15 วัน",
  },
  TEACHERPLUS: {
    code: "TEACHERPLUS",
    days: 15,
    planId: "trial_15d",
    planName: "VIP Pro (สิทธิ์ครูผู้สอน ๑๕ วัน)",
    description: "สิทธิ์พิเศษคุณครูผู้สอน ทดลองใช้งานระบบฟรี ๑๕ วัน",
    badge: "🧑‍🏫 ครูผู้สอน 15 วัน",
  },
  CLASSPLUS30: {
    code: "CLASSPLUS30",
    days: 30,
    planId: "pro_monthly",
    planName: "Class+ PRO รายเดือน (๓๐ วัน)",
    description: "สิทธิ์สมาชิก Class+ PRO รายเดือน ปลดล็อกครบทุกฟีเจอร์ ๓๐ วัน",
    badge: "👑 Class+ PRO 30 วัน",
  },
  CLASSPLUSTERM: {
    code: "CLASSPLUSTERM",
    days: 180,
    planId: "pro_term",
    planName: "Class+ PRO รายเทอม (๑๘๐ วัน)",
    description: "สิทธิ์สมาชิก Class+ PRO ตลอดภาคเรียน ๑๘๐ วัน",
    badge: "👑 Class+ PRO รายเทอม",
  },
};
