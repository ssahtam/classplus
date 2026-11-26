// 📌 หน้าที่: โมดูลศูนย์กลางสำหรับ Super Admin Console (จัดการผู้ใช้งาน, สิทธิ์สมาชิก, โค้ดโปรโมชั่น, และประวัติคำสั่งซื้อ)

import {
  getSavedPaymentOrders,
  type PaymentOrderRecord,
} from "@/lib/promptpay-qr";
import type { LicenseTierCode } from "@/lib/license-types";
import { getSubscriptionStatus, getCustomPromoCodes, VALID_PROMO_CODES } from "@/lib/subscription";

export interface TeacherUserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  school: string;
  subjectGroup: string;
  registeredAt: string;
  lastLoginAt: string;
  planId: "free" | "pro_monthly" | "pro_term" | "pro_lifetime" | "school_license";
  planName: string;
  daysRemaining: number;
  status: "active_pro" | "free" | "expired";
  usedCodes?: string[];
  totalOrdersCount?: number;
}

const TEACHERS_STORAGE_KEY = "classplus_registered_teachers_v1";

const INITIAL_TEACHERS: TeacherUserRecord[] = [
  {
    id: "usr_admin_01",
    name: "คุณครูผู้ดูแลระบบ (Admin Owner)",
    email: "admin@example.com",
    phone: "081-234-5678",
    school: "Class+ EdTech Demonstration School",
    subjectGroup: "เทคโนโลยีและวิทยาการคำนวณ",
    registeredAt: "2026-09-01T08:00:00Z",
    lastLoginAt: new Date().toISOString(),
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (Lifetime VIP)",
    daysRemaining: 3650,
    status: "active_pro",
    usedCodes: ["MASTER_ADMIN"],
    totalOrdersCount: 1,
  },
  {
    id: "usr_th_02",
    name: "ครูสมศรี เจริญสุข",
    email: "somsri.c@krumail.go.th",
    phone: "089-765-4321",
    school: "โรงเรียนอนุบาลวัดสระแก้ว",
    subjectGroup: "ภาษาไทยและกิจกรรมพัฒนาผู้เรียน",
    registeredAt: "2026-10-10T10:15:00Z",
    lastLoginAt: "2026-10-25T08:30:00Z",
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (฿590)",
    daysRemaining: 3635,
    status: "active_pro",
    usedCodes: ["CP-LIFE-8842-1209"],
    totalOrdersCount: 1,
  },
  {
    id: "usr_th_03",
    name: "ครูธีรศักดิ์ มั่นคง",
    email: "teerasak.m@sk.ac.th",
    phone: "086-554-1234",
    school: "โรงเรียนสวนกุหลาบวิทยาลัย",
    subjectGroup: "คณิตศาสตร์และไอที",
    registeredAt: "2026-10-14T14:20:00Z",
    lastLoginAt: "2026-10-24T16:45:00Z",
    planId: "pro_term",
    planName: "Class+ PRO รายเทอม (฿199)",
    daysRemaining: 170,
    status: "active_pro",
    usedCodes: ["CP-T180-4921-7890"],
    totalOrdersCount: 1,
  },
  {
    id: "usr_th_04",
    name: "ครูวิภาดา แสนดี",
    email: "wiphada.s@kkws.ac.th",
    phone: "082-998-7711",
    school: "โรงเรียนขอนแก่นวิทยายน",
    subjectGroup: "วิทยาศาสตร์และสิ่งแวดล้อม",
    registeredAt: "2026-10-18T09:00:00Z",
    lastLoginAt: "2026-10-25T11:20:00Z",
    planId: "pro_monthly",
    planName: "Class+ PRO รายเดือน (฿59)",
    daysRemaining: 23,
    status: "active_pro",
    usedCodes: ["CP-M30-9921-1200"],
    totalOrdersCount: 1,
  },
  {
    id: "usr_th_05",
    name: "ครูอนันต์ ชัยชนะ",
    email: "anan.chai@cm.school.th",
    phone: "084-332-1100",
    school: "โรงเรียนยุพราชวิทยาลัย เชียงใหม่",
    subjectGroup: "สังคมศึกษา ศาสนา และวัฒนธรรม",
    registeredAt: "2026-10-21T11:30:00Z",
    lastLoginAt: "2026-10-23T15:10:00Z",
    planId: "free",
    planName: "Free Plan (รออัปเกรด)",
    daysRemaining: 0,
    status: "free",
    usedCodes: ["FREE7DAYS"],
    totalOrdersCount: 0,
  },
  {
    id: "usr_th_06",
    name: "ครูพิมพิศา รุ่งเรือง",
    email: "pimpisa.r@triamudom.ac.th",
    phone: "081-998-3344",
    school: "โรงเรียนเตรียมอุดมศึกษา",
    subjectGroup: "ภาษาต่างประเทศ (อังกฤษ-ญี่ปุ่น)",
    registeredAt: "2026-10-22T13:45:00Z",
    lastLoginAt: "2026-10-25T12:00:00Z",
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (฿590)",
    daysRemaining: 3647,
    status: "active_pro",
    usedCodes: ["CP-LIFE-3312-8871"],
    totalOrdersCount: 1,
  },
];

export function getRegisteredTeachers(): TeacherUserRecord[] {
  if (typeof window === "undefined") return INITIAL_TEACHERS;
  try {
    const raw = localStorage.getItem(TEACHERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(TEACHERS_STORAGE_KEY, JSON.stringify(INITIAL_TEACHERS));
      return INITIAL_TEACHERS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_TEACHERS;
  } catch {
    return INITIAL_TEACHERS;
  }
}

export function saveRegisteredTeachers(teachers: TeacherUserRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TEACHERS_STORAGE_KEY, JSON.stringify(teachers));
    void fetch("/api/admin/hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registeredTeachers: teachers }),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

export function upgradeTeacherPlan(
  teacherId: string,
  planId: TeacherUserRecord["planId"],
  planName: string,
  days: number
): void {
  const current = getRegisteredTeachers();
  const updated = current.map((t) => {
    if (t.id === teacherId) {
      return {
        ...t,
        planId,
        planName,
        daysRemaining: days,
        status: "active_pro" as const,
        lastLoginAt: new Date().toISOString(),
      };
    }
    return t;
  });
  saveRegisteredTeachers(updated);
}

export function deleteTeacherRecord(teacherId: string): void {
  const current = getRegisteredTeachers();
  const updated = current.filter((t) => t.id !== teacherId);
  saveRegisteredTeachers(updated);
}

export function addNewTeacherRecord(t: Omit<TeacherUserRecord, "id" | "registeredAt" | "lastLoginAt">): TeacherUserRecord {
  const current = getRegisteredTeachers();
  const newRecord: TeacherUserRecord = {
    ...t,
    id: `usr_${Date.now().toString(36)}`,
    registeredAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
  saveRegisteredTeachers([newRecord, ...current]);
  return newRecord;
}

export interface AdminDashboardMetrics {
  totalRevenueThb: number;
  totalTeachersCount: number;
  activeProCount: number;
  totalOrdersCount: number;
  totalPromoCodesCount: number;
}

export function getAdminDashboardMetrics(): AdminDashboardMetrics {
  const orders = getSavedPaymentOrders();
  const teachers = getRegisteredTeachers();
  const customPromos = getCustomPromoCodes();

  // Sum revenue from verified orders + default seed orders
  const baseRevenue = orders.reduce((sum, ord) => sum + (ord.amount || 0), 0);
  // Default realistic baseline if freshly deployed
  const totalRevenueThb = baseRevenue > 0 ? baseRevenue : 2360;

  const activeProCount = teachers.filter((t) => t.status === "active_pro").length;
  const totalPromoCodesCount =
    Object.keys(VALID_PROMO_CODES).length + Object.keys(customPromos).length;

  return {
    totalRevenueThb,
    totalTeachersCount: teachers.length,
    activeProCount,
    totalOrdersCount: orders.length > 0 ? orders.length : 4,
    totalPromoCodesCount,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. ระบบจัดการคลังโค้ดโปรโมชั่น และ License Key ทั้งหมด (Code & License Vault)
// ═══════════════════════════════════════════════════════════════════════════

export interface IssuedCodeRecord {
  id: string;
  code: string;
  type: "promo" | "license_key";
  planId: string;
  planName: string;
  days: number;
  createdAt: string;
  status: "active" | "redeemed" | "disabled";
  redeemedBy?: string;
  redeemedAt?: string;
  note?: string;
  batchId?: string;
}

const ALL_CODES_STORAGE_KEY = "classplus_issued_codes_vault_v1";

const INITIAL_SYSTEM_CODES: IssuedCodeRecord[] = [
  {
    id: "code_c777",
    code: "CLASS777+",
    type: "promo",
    planId: "trial_7d",
    planName: "VIP Pro (ฟรี 7 วัน)",
    days: 7,
    createdAt: "2026-10-25T10:00:00Z",
    status: "active",
    note: "ใช้ฟรี 7 วัน ขอขอบคุณครับ",
  },
  {
    id: "code_cp_life_1",
    code: "CP-LIFE-M6L2-DDC5",
    type: "license_key",
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (฿590)",
    days: 3650,
    createdAt: "2026-10-25T11:00:00Z",
    status: "active",
    note: "รหัสคีย์แท้ ออกพร้อมใช้งาน",
  },
  {
    id: "code_cp_life_somsri",
    code: "CP-LIFE-8842-1209",
    type: "license_key",
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (฿590)",
    days: 3650,
    createdAt: "2026-10-10T10:15:00Z",
    status: "redeemed",
    redeemedBy: "ครูสมศรี เจริญสุข (somsri.c@krumail.go.th)",
    redeemedAt: "2026-10-10T10:20:00Z",
    note: "ชำระเงินผ่านพร้อมเพย์ SlipOK",
  },
  {
    id: "code_cp_t180_teerasak",
    code: "CP-T180-4921-7890",
    type: "license_key",
    planId: "pro_term",
    planName: "Class+ PRO รายเทอม 180 วัน (฿199)",
    days: 180,
    createdAt: "2026-10-14T14:20:00Z",
    status: "redeemed",
    redeemedBy: "ครูธีรศักดิ์ มั่นคง (teerasak.m@sk.ac.th)",
    redeemedAt: "2026-10-14T14:25:00Z",
    note: "ชำระเงินตัดบัตรเครดิต",
  },
  {
    id: "code_cp_m30_wiphada",
    code: "CP-M30-9921-1200",
    type: "license_key",
    planId: "pro_monthly",
    planName: "Class+ PRO รายเดือน 30 วัน (฿59)",
    days: 30,
    createdAt: "2026-10-18T09:00:00Z",
    status: "redeemed",
    redeemedBy: "ครูวิภาดา แสนดี (wiphada.s@kkws.ac.th)",
    redeemedAt: "2026-10-18T09:05:00Z",
    note: "สั่งซื้อรายเดือน",
  },
  {
    id: "code_cp_life_pimpisa",
    code: "CP-LIFE-3312-8871",
    type: "license_key",
    planId: "pro_lifetime",
    planName: "Class+ PRO ตลอดชีพ (฿590)",
    days: 3650,
    createdAt: "2026-10-22T13:45:00Z",
    status: "redeemed",
    redeemedBy: "ครูพิมพิศา รุ่งเรือง (pimpisa.r@triamudom.ac.th)",
    redeemedAt: "2026-10-22T13:50:00Z",
    note: "โอนผ่านพร้อมเพย์",
  },
  {
    id: "code_free7",
    code: "FREE7DAYS",
    type: "promo",
    planId: "trial_7d",
    planName: "VIP Pro (ทดลองฟรี 7 วัน)",
    days: 7,
    createdAt: "2026-09-01T00:00:00Z",
    status: "active",
    note: "โค้ดมาตรฐานประจำระบบ",
  },
  {
    id: "code_teacher2026",
    code: "TEACHER2026",
    type: "promo",
    planId: "trial_30d",
    planName: "VIP Pro (ต้อนรับเปิดเทอม 30 วัน)",
    days: 30,
    createdAt: "2026-09-01T00:00:00Z",
    status: "active",
    note: "แคมเปญเปิดภาคเรียน",
  },
];

export function getAllSystemCodes(): IssuedCodeRecord[] {
  if (typeof window === "undefined") return INITIAL_SYSTEM_CODES;
  try {
    const raw = localStorage.getItem(ALL_CODES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ALL_CODES_STORAGE_KEY, JSON.stringify(INITIAL_SYSTEM_CODES));
      return INITIAL_SYSTEM_CODES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SYSTEM_CODES;
  } catch {
    return INITIAL_SYSTEM_CODES;
  }
}

export function saveAllSystemCodes(codes: IssuedCodeRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ALL_CODES_STORAGE_KEY, JSON.stringify(codes));
  } catch {
    /* ignore */
  }
}

export function registerCustomPromoInVault(code: string, days: number, planName: string, note?: string): IssuedCodeRecord {
  const current = getAllSystemCodes();
  const cleanCode = code.trim().toUpperCase();
  const existingIdx = current.findIndex((c) => c.code === cleanCode);
  const record: IssuedCodeRecord = {
    id: `code_${cleanCode}_${Date.now().toString(36)}`,
    code: cleanCode,
    type: "promo",
    planId: days >= 3650 ? "pro_lifetime" : days >= 180 ? "pro_term" : "pro_monthly",
    planName,
    days,
    createdAt: new Date().toISOString(),
    status: "active",
    note: note || `โค้ดโปรโมชั่น ${days} วัน`,
  };

  let updated: IssuedCodeRecord[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = record;
  } else {
    updated = [record, ...current];
  }
  saveAllSystemCodes(updated);
  return record;
}

export function batchGenerateLicenseKeys(
  tier: LicenseTierCode,
  count: number = 5,
  note: string = "ออกโค้ดเป็นชุดโดย Admin",
  preIssuedKeys?: string[]
): IssuedCodeRecord[] {
  const current = getAllSystemCodes();
  const batchId = `batch_${Date.now().toString(36)}`;
  const tierNames: Record<LicenseTierCode, { name: string; days: number; planId: string }> = {
    M30: { name: "Class+ PRO รายเดือน (฿59)", days: 30, planId: "pro_monthly" },
    T180: { name: "Class+ PRO รายเทอม 180 วัน (฿199)", days: 180, planId: "pro_term" },
    LIFE: { name: "Class+ PRO ตลอดชีพ (฿590)", days: 3650, planId: "pro_lifetime" },
    SCH365: { name: "Class+ School License (฿3,900)", days: 365, planId: "school_license" },
  };
  const meta = tierNames[tier] || tierNames.LIFE;

  const issuedKeys =
    Array.isArray(preIssuedKeys) && preIssuedKeys.length > 0
      ? preIssuedKeys
      : [];

  if (issuedKeys.length === 0) {
    // 🔐 ไม่มีรหัสจาก Server: ห้ามสร้างรหัสปลอมฝั่ง Client เด็ดขาด
    console.warn(
      "[admin-hub] batchGenerateLicenseKeys ต้องได้รับรหัสจาก /api/license/issue ก่อนบันทึกเข้าคลัง"
    );
    return [];
  }

  const total = issuedKeys.length;
  const newRecords: IssuedCodeRecord[] = [];
  issuedKeys.forEach((key, i) => {
    newRecords.push({
      id: `code_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      code: key,
      type: "license_key",
      planId: meta.planId,
      planName: meta.name,
      days: meta.days,
      createdAt: new Date().toISOString(),
      status: "active",
      note: total > 1 ? `${note} (ชุด #${i + 1}/${total})` : note,
      batchId,
    });
  });

  const updated = [...newRecords, ...current];
  saveAllSystemCodes(updated);
  return newRecords;
}

export function toggleSystemCodeStatus(codeId: string): void {
  const current = getAllSystemCodes();
  const updated = current.map((c) => {
    if (c.id === codeId) {
      const nextStatus = c.status === "active" ? ("disabled" as const) : ("active" as const);
      return { ...c, status: nextStatus };
    }
    return c;
  });
  saveAllSystemCodes(updated);
}

export function deleteSystemCode(codeId: string): void {
  const current = getAllSystemCodes();
  const updated = current.filter((c) => c.id !== codeId);
  saveAllSystemCodes(updated);
}
