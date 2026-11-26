// 📌 หน้าที่: สมการสร้างและตรวจสอบ License Key ของ Class+ (ทำงานเฉพาะฝั่ง Server เท่านั้น)
// 🛡️ ห้ามนำเข้าไฟล์นี้จาก Component ที่มี "use client" — จะทำให้ Build ล้มเหลวโดยเจตนา
//    (เนื่องจาก import "node:crypto" ไม่สามารถ Bundle ลง Browser ได้)
//    ฝั่ง Client ให้เรียกผ่าน API "/api/license/issue" หรือใช้ "@/lib/license-client" แทน

import { timingSafeEqual } from "node:crypto";
import {
  LICENSE_TIER_META,
  isLicenseTierCode,
  type LicensePlanId,
  type LicenseTierCode,
} from "@/lib/license-types";

/**
 * Secret ที่ใช้ผูก Checksum ของ License Key — ต้องตั้ง `CLASSPLUS_LICENSE_SECRET` ในระบบจริง
 * ไม่มีค่าสำรองใน production (โค้ดเปิดอ่านได้ ค่าสำรองจะทำให้ปลอมคีย์ได้) ; เครื่อง dev ใช้ค่าทดสอบ
 */
function signingSecret(): string | null {
  const secret = (process.env.CLASSPLUS_LICENSE_SECRET || "").trim();
  if (secret) return secret;
  return process.env.NODE_ENV === "production" ? null : "classplus-dev-only";
}

function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function computeKeySignature(secret: string, tier: LicenseTierCode, body: string): string {
  return crc16CcittFalse(`${secret}_${tier}_${body}`);
}

function signaturesMatch(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

const KEY_BODY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * สร้างรหัส License Key ของแท้พร้อม Checksum 4 หลักท้าย เช่น CP-LIFE-8F3A-D491
 */
export function generateClassPlusLicenseKey(tier: LicenseTierCode): string {
  let body = "";
  for (let i = 0; i < 4; i++) {
    body += KEY_BODY_ALPHABET.charAt(Math.floor(Math.random() * KEY_BODY_ALPHABET.length));
  }
  const secret = signingSecret();
  if (!secret) throw new Error("CLASSPLUS_LICENSE_SECRET is not set");
  const sig = computeKeySignature(secret, tier, body);
  return `CP-${tier}-${body}-${sig}`;
}

/**
 * สร้าง License Key หลายรหัสในครั้งเดียว (ใช้โดย API ออกคีย์แบบเป็นชุด)
 */
export function generateClassPlusLicenseKeys(tier: LicenseTierCode, count: number): string[] {
  const total = Math.max(1, Math.min(50, Math.floor(count) || 1));
  return Array.from({ length: total }, () => generateClassPlusLicenseKey(tier));
}

export interface VerifiedLicenseKey {
  valid: boolean;
  tier?: LicenseTierCode;
  days?: number;
  planId?: LicensePlanId;
  planName?: string;
}

/**
 * ตรวจสอบความถูกต้องของรหัส License Key ว่ามี Checksum ตรงตามอัลกอริทึมหรือไม่
 */
export function verifyClassPlusLicenseKey(rawKey: string): VerifiedLicenseKey {
  const clean = (rawKey || "").trim().toUpperCase();
  const parts = clean.split("-");
  if (parts.length !== 4 || parts[0] !== "CP") {
    return { valid: false };
  }
  const [, tierStr, body, sig] = parts;
  if (!isLicenseTierCode(tierStr)) {
    return { valid: false };
  }
  const tier = tierStr as LicenseTierCode;
  const secret = signingSecret();
  if (!secret || !signaturesMatch(sig, computeKeySignature(secret, tier, body))) {
    return { valid: false };
  }
  const meta = LICENSE_TIER_META[tier];
  return {
    valid: true,
    tier,
    days: meta.days,
    planId: meta.planId,
    planName: meta.planName,
  };
}
