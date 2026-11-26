// 📌 หน้าที่: ระบบสร้าง QR Code มาตรฐานสากล EMVCo (Thai QR Payment / PromptPay)
// พร้อมตัวเข้ารหัส QR Matrix (SVG แท้ ไม่พึ่งพา API ภายนอก) และค่าคงที่แพ็กเกจ License Key
// ⚠️ ไฟล์นี้ถูกนำเข้าโดย Client Component — ห้ามใส่ Secret หรือสมการ Checksum ใด ๆ ที่นี่

import QRCode from "qrcode";

export interface MerchantPromptPayConfig {
  promptPayId: string; // เบอร์มือถือ 10 หลัก หรือ เลขบัตรประชาชน/นิติบุคคล 13 หลัก
  accountName: string; // ชื่อบัญชีรับเงิน
  bankName: string; // ชื่อธนาคารหรือพร้อมเพย์
  lineOfficialId: string; // LINE ติดต่อแอดมิน
  customQrImageUrl?: string; // รูปภาพ QR Code ธนาคารจริงที่คุณครูบันทึกจากแอปธนาคาร
  displayMode?: "dynamic_qr" | "custom_image" | "both"; // รูปแบบการแสดงผล QR
  // ⚠️ Stripe Secret Key / SlipOK API Key ต้องตั้งค่าที่ Environment Variable ฝั่ง Server เท่านั้น
  //    ห้ามเพิ่มฟิลด์ความลับลงใน config ที่บันทึกใน localStorage
  stripePublishableKey?: string; // Stripe Publishable Key (pk_live_... / pk_test_...) — เปิดเผยได้
  stripePaymentLinks?: {
    pro_monthly?: string;
    pro_term?: string;
    pro_lifetime?: string;
    school_license?: string;
  };
  securityMode?: "strict_slip_and_gateway" | "manual_admin_only"; // โหมดความปลอดภัย
}

export interface PaymentOrderRecord {
  orderId: string;
  planId: string;
  planName: string;
  amount: number;
  customerName: string;
  paymentMethod?: "promptpay_qr" | "credit_card" | "stripe_checkout";
  slipDataUrl?: string;
  slipTransRef?: string;
  createdAt: string;
  licenseKey: string;
  status: "verified" | "pending" | "rejected";
}

const MERCHANT_CONFIG_KEY = "classplus_merchant_promptpay_v1";
const ORDERS_STORAGE_KEY = "classplus_payment_orders_v1";
const ADMIN_PIN_STORAGE_KEY = "classplus_admin_secret_pin_v1";
const USED_SLIPS_STORAGE_KEY = "classplus_used_slip_refs_v1";

export const DEFAULT_ADMIN_PIN = "";

export const DEFAULT_MERCHANT_CONFIG: MerchantPromptPayConfig = {
  promptPayId: "0960658431",
  accountName: "นาย สหัสวรรษ สาธรรม",
  bankName: "พร้อมเพย์ (PromptPay ทุกธนาคาร - กสิกรไทย)",
  lineOfficialId: "@classplus",
  customQrImageUrl: "/images/kbank-promptpay-qr.jpg",
  displayMode: "dynamic_qr",
  stripePublishableKey:
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
  securityMode: "strict_slip_and_gateway",
  stripePaymentLinks: {},
};

export function verifyAdminPassword(input: string): boolean {
  const clean = (input || "").trim();
  if (!clean) return false;
  if (typeof window === "undefined") {
    const serverSecret = process.env.CLASSPLUS_ADMIN_PASSWORD || "";
    return Boolean(serverSecret && clean === serverSecret);
  }
  try {
    const saved = localStorage.getItem(ADMIN_PIN_STORAGE_KEY);
    if (!saved || !saved.trim()) return false;
    return clean === saved.trim();
  } catch {
    return false;
  }
}

export function setAdminPassword(newPassword: string): void {
  if (typeof window === "undefined") return;
  const clean = newPassword.trim();
  if (clean.length < 4) return;
  try {
    localStorage.setItem(ADMIN_PIN_STORAGE_KEY, clean);
  } catch {
    /* ignore */
  }
}

export function getUsedSlipRefs(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(USED_SLIPS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function markSlipRefUsed(ref: string): void {
  if (typeof window === "undefined" || !ref) return;
  try {
    const current = getUsedSlipRefs();
    if (!current.includes(ref)) {
      localStorage.setItem(
        USED_SLIPS_STORAGE_KEY,
        JSON.stringify([ref, ...current].slice(0, 500))
      );
    }
  } catch {
    /* ignore */
  }
}

export function computeSlipFingerprint(dataUrl: string): string {
  const sample =
    dataUrl.slice(0, 120) +
    "_" +
    dataUrl.length +
    "_" +
    dataUrl.slice(Math.floor(dataUrl.length / 2), Math.floor(dataUrl.length / 2) + 160) +
    "_" +
    dataUrl.slice(-160);
  return `SLIP-${crc16CcittFalse(sample)}-${dataUrl.length.toString(36).toUpperCase()}`;
}

/**
 * ตรวจสอบโครงสร้าง Mini-QR บนสลิปธนาคารไทย (BOT EMVCo Slip Verify Format: 00...5102TH...)
 */
export function inspectThaiBankSlipQrPayload(rawQrText: string): {
  isValidBankSlip: boolean;
  transRef?: string;
} {
  const clean = (rawQrText || "").trim();
  if (clean.length < 24) return { isValidBankSlip: false };
  // สลิปธนาคารไทยทุกธนาคารขึ้นต้นด้วย 00 และมีรหัสประเทศ 5102TH หรือ 5802TH พร้อม CRC 9104 / 6304
  const hasThaiTag =
    clean.startsWith("00") &&
    (clean.includes("5102TH") ||
      clean.includes("A000000677010112") ||
      clean.includes("0000010103"));
  if (!hasThaiTag) {
    return { isValidBankSlip: false };
  }
  return {
    isValidBankSlip: true,
    transRef: `THQR-${crc16CcittFalse(clean)}-${clean.slice(-12)}`,
  };
}

export function formatPromptPayDisplay(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 13) {
    return `${digits.slice(0, 1)}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits.slice(12)}`;
  }
  return raw;
}

export function getMerchantConfig(): MerchantPromptPayConfig {
  if (typeof window === "undefined") return DEFAULT_MERCHANT_CONFIG;
  try {
    const raw = localStorage.getItem(MERCHANT_CONFIG_KEY);
    if (!raw) return DEFAULT_MERCHANT_CONFIG;
    const parsed = JSON.parse(raw);
    // Automatic migration if still holding the old dummy placeholder
    if (parsed.promptPayId === "0812345678" || !parsed.promptPayId) {
      parsed.promptPayId = DEFAULT_MERCHANT_CONFIG.promptPayId;
      parsed.accountName = DEFAULT_MERCHANT_CONFIG.accountName;
      parsed.bankName = DEFAULT_MERCHANT_CONFIG.bankName;
      if (!parsed.customQrImageUrl) {
        parsed.customQrImageUrl = DEFAULT_MERCHANT_CONFIG.customQrImageUrl;
      }
      saveMerchantConfig(parsed);
    }
    return { ...DEFAULT_MERCHANT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_MERCHANT_CONFIG;
  }
}

export function saveMerchantConfig(config: MerchantPromptPayConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MERCHANT_CONFIG_KEY, JSON.stringify(config));
  } catch {
    /* ignore */
  }
}

export function getSavedPaymentOrders(): PaymentOrderRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePaymentOrder(order: PaymentOrderRecord): void {
  if (typeof window === "undefined") return;
  try {
    const current = getSavedPaymentOrders();
    const updated = [order, ...current].slice(0, 50);
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    /* ignore */
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. มาตรฐาน EMVCo PromptPay Payload + CRC-16/CCITT-FALSE
// ═══════════════════════════════════════════════════════════════════════════

function formatTlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${id}${len}${value}`;
}

export function crc16CcittFalse(payload: string): string {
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

/**
 * สร้างสตริง EMVCo PromptPay QR มาตรฐานธนาคารแห่งประเทศไทย
 */
export function generatePromptPayPayload(rawId: string, amount?: number): string {
  const digits = (rawId || "").replace(/\D/g, "");
  const target = digits.length >= 10 ? digits : "0812345678";

  let formattedTarget = "";
  let subTag = "01"; // 01 = เบอร์มือถือ, 02 = เลขประจำตัวประชาชน/นิติบุคคล

  if (target.length >= 13) {
    subTag = "02";
    formattedTarget = target.slice(0, 13);
  } else {
    subTag = "01";
    const localPhone = target.startsWith("0") ? target.slice(1) : target;
    formattedTarget = `0066${localPhone}`;
  }

  const merchantInfoValue = [
    formatTlv("00", "A000000677010111"),
    formatTlv(subTag, formattedTarget),
  ].join("");

  const fields: string[] = [
    formatTlv("00", "01"), // Payload Format Indicator
    formatTlv("01", amount && amount > 0 ? "12" : "11"), // 12 = Dynamic QR (มีจำนวนเงิน), 11 = Static QR
    formatTlv("29", merchantInfoValue), // Merchant Account Information (PromptPay)
    formatTlv("58", "TH"), // Country Code
    formatTlv("53", "764"), // Currency (764 = THB)
  ];

  if (amount && amount > 0) {
    fields.push(formatTlv("54", amount.toFixed(2)));
  }

  const dataToCrc = `${fields.join("")}6304`;
  const checksum = crc16CcittFalse(dataToCrc);
  return `${dataToCrc}${checksum}`;
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. ระบบสร้างและตรวจสอบรหัส License Key อัตโนมัติ (Checksum-Verified Keys)
// ใช้ส่งให้คุณครูที่โอนเงินผ่านแชท LINE / Facebook สามารถนำมากรอกปลดล็อกข้ามเครื่องได้ทันที
// ═══════════════════════════════════════════════════════════════════════════

// 🔐 ชนิดข้อมูลและชื่อแพ็กเกจของ License Key (ไม่มีความลับ)
//    สมการสร้าง/ตรวจสอบ Checksum ถูกย้ายไปที่ "@/lib/license-server" ซึ่งเป็น Server-only module แล้ว
export {
  LICENSE_TIER_META,
  LICENSE_TIER_CODES,
  isLicenseTierCode,
} from "@/lib/license-types";
export type { LicenseTierCode, LicensePlanId, LicenseTierMeta } from "@/lib/license-types";

// ═══════════════════════════════════════════════════════════════════════════
// 3. QR Matrix (ISO/IEC 18004) สำหรับวาด SVG เองบนเบราว์เซอร์ (ไม่เรียกเว็บภายนอก)
// 2026-11-22: เดิมเขียนตัวเข้ารหัสเอง (format bits ตายตัว ไม่ทำ mask) → แอปธนาคารสแกนไม่ได้ทุกยอด
//   ตอนนี้ใช้ไลบรารี qrcode (มีอยู่แล้วใน dependencies) · ตรวจด้วย jsQR ใน src/lib/promptpay-qr.test.ts
// ═══════════════════════════════════════════════════════════════════════════

/** เมทริกซ์ QR (true = จุดดำ) ไม่รวมขอบว่าง — ผู้วาดต้องเว้นขอบขาวรอบ ๆ เอง (แนะนำ 4 ช่อง) */
export function generateQrMatrix(text: string): boolean[][] {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => Boolean(qr.modules.get(r, c))));
}
