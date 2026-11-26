// 📌 หน้าที่: ตัวช่วยฝั่ง Client สำหรับขอ License Key จาก Server (ไม่เก็บ Secret ใด ๆ ใน Browser)
import type { LicenseTierCode, LicenseTierMeta } from "@/lib/license-types";

export interface IssueLicenseKeyResult {
  ok: boolean;
  keys: string[];
  licenseKey?: string;
  tier?: LicenseTierCode;
  meta?: LicenseTierMeta;
  error?: string;
}

interface IssueLicenseKeyOptions {
  tier: LicenseTierCode;
  count?: number;
}

/**
 * ขอ License Key ใหม่จาก API ฝั่ง Server
 * - ผู้ดูแลระบบ (ADMIN_EMAILS) ขอได้ทุก Tier
 * - ครู/สถานศึกษาที่เข้าสู่ระบบแล้ว ขอได้เฉพาะ Tier โรงเรียน (SCH365)
 */
export async function requestLicenseKeys({
  tier,
  count = 1,
}: IssueLicenseKeyOptions): Promise<IssueLicenseKeyResult> {
  try {
    const res = await fetch("/api/license/issue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, count }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        keys: [],
        error: data?.error || "ไม่สามารถออก License Key ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      };
    }

    const keys: string[] = Array.isArray(data.keys)
      ? data.keys.filter((k: unknown): k is string => typeof k === "string" && k.length > 0)
      : [];

    if (keys.length === 0) {
      return {
        ok: false,
        keys: [],
        error: "เซิร์ฟเวอร์ไม่ได้ส่งรหัส License Key กลับมา กรุณาลองใหม่อีกครั้ง",
      };
    }

    return {
      ok: true,
      keys,
      licenseKey: keys[0],
      tier: data.tier as LicenseTierCode | undefined,
      meta: data.meta as LicenseTierMeta | undefined,
    };
  } catch {
    return {
      ok: false,
      keys: [],
      error: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง",
    };
  }
}

/** ขอ License Key เพียงหนึ่งรหัส (คืนค่าเป็น string หรือ null เมื่อไม่สำเร็จ) */
export async function requestLicenseKey(
  tier: LicenseTierCode
): Promise<{ key: string | null; error?: string }> {
  const result = await requestLicenseKeys({ tier, count: 1 });
  if (!result.ok || !result.licenseKey) {
    return { key: null, error: result.error };
  }
  return { key: result.licenseKey };
}
