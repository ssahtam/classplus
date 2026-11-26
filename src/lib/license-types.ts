// 📌 หน้าที่: ค่าคงที่และชนิดข้อมูลของ License Key ที่ปลอดภัยต่อการนำเข้าได้ทั้งฝั่ง Client และ Server
// ⚠️ ห้ามใส่ Secret / สมการ Checksum ในไฟล์นี้ — สมการสร้าง/ตรวจสอบอยู่ที่ "@/lib/license-server" เท่านั้น

export type LicenseTierCode = "M30" | "T180" | "LIFE" | "SCH365";

export type LicensePlanId =
  | "pro_monthly"
  | "pro_term"
  | "pro_annual"
  | "school_license";

export interface LicenseTierMeta {
  days: number;
  planId: LicensePlanId;
  planName: string;
  price: number;
}

export const LICENSE_TIER_META: Record<LicenseTierCode, LicenseTierMeta> = {
  M30: {
    days: 30,
    planId: "pro_monthly",
    planName: "Class+ PRO รายเดือน (30 วัน)",
    price: 59,
  },
  T180: {
    days: 180,
    planId: "pro_term",
    planName: "Class+ PRO รายเทอม (180 วัน)",
    price: 199,
  },
  LIFE: {
    days: 3650,
    planId: "pro_annual",
    planName: "Class+ PRO ตลอดชีพ (Lifetime VIP)",
    price: 590,
  },
  SCH365: {
    days: 365,
    planId: "school_license",
    planName: "Class+ School License (สิทธิ์ระดับโรงเรียน 1 ปี)",
    price: 3900,
  },
};

export const LICENSE_TIER_CODES = Object.keys(LICENSE_TIER_META) as LicenseTierCode[];

export function isLicenseTierCode(value: unknown): value is LicenseTierCode {
  return typeof value === "string" && value in LICENSE_TIER_META;
}
