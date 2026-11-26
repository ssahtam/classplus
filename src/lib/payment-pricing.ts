// 📌 หน้าที่: ราคาฝั่ง server (แหล่งเดียว) — ห้ามเชื่อ amount / tierCode / planName ที่ client ส่งมา
// - แพ็กเกจ: LICENSE_TIER_META (59 / 199 / 590 / 3900 บาท)
// - ซื้อฟีเจอร์เดี่ยว: ราคาใน PREMIUM_FEATURES, ได้สิทธิ์ M30 (พฤติกรรมเดิมของ PromptPayCheckoutModal)
import { LICENSE_TIER_META, isLicenseTierCode, type LicenseTierCode } from "@/lib/license-types";
import { PREMIUM_FEATURES } from "@/lib/premium-features";

export interface ServerPrice {
  tier: LicenseTierCode;
  amount: number; // บาท
  planId: string;
  planName: string;
  featureId?: string;
}

export function resolvePaymentPrice(input: { tierCode?: unknown; featureId?: unknown }): ServerPrice {
  const featureId = typeof input.featureId === "string" ? input.featureId.trim() : "";
  if (featureId) {
    const feature = PREMIUM_FEATURES.find((f) => f.id === featureId);
    if (feature && Number.isFinite(feature.price) && feature.price > 0) {
      return { tier: "M30", amount: feature.price, planId: `feature:${feature.id}`, planName: `ฟีเจอร์: ${feature.title}`, featureId: feature.id };
    }
  }
  const tier: LicenseTierCode = isLicenseTierCode(input.tierCode) ? input.tierCode : "LIFE";
  const meta = LICENSE_TIER_META[tier];
  return { tier, amount: meta.price, planId: meta.planId, planName: meta.planName };
}

/** ยอดที่จ่ายจริง (หน่วยสตางค์) ต้องไม่น้อยกว่าราคาฝั่ง server */
export function isPaidAmountEnough(paidSatang: unknown, price: ServerPrice): boolean {
  return typeof paidSatang === "number" && Number.isFinite(paidSatang) && paidSatang >= Math.round(price.amount * 100);
}
