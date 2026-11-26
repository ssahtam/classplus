"use client";

import { useState, useEffect, useCallback } from "react";
import {
  SubscriptionPlanId,
  SubscriptionStatus,
  PromoCodeDef,
  STORAGE_SUBSCRIPTION_KEY,
  STORAGE_VIP_UNLOCK_KEY,
  STORAGE_CUSTOM_PROMOS_KEY,
  STORAGE_MASTER_ADMIN_KEY,
  SUBSCRIPTION_EVENT_NAME,
  VALID_PROMO_CODES,
} from "./subscription-types";
import { FREE_ACCESS, FREE_ACCESS_PLAN_NAME } from "./features";

export * from "./subscription-types";

// 📌 หน้าที่: จัดการระบบโค้ดสิทธิ์ใช้งานฟรี (Redeem Promo Codes) และระบบแพ็กเกจสมาชิกครู (Teacher Subscription & VIP Status)
// รองรับโค้ดทดลองใช้ฟรี 7 วัน, 15 วัน (ครึ่งเดือน), 30 วัน และแพ็กเกจสมาชิกรายเดือน/รายปี

export function getCustomPromoCodes(): Record<string, PromoCodeDef> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_PROMOS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCustomPromoCode(def: PromoCodeDef): void {
  if (typeof window === "undefined" || !def?.code) return;
  try {
    const current = getCustomPromoCodes();
    current[def.code.toUpperCase()] = {
      ...def,
      code: def.code.toUpperCase(),
    };
    localStorage.setItem(STORAGE_CUSTOM_PROMOS_KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
}

export function deleteCustomPromoCode(code: string): void {
  if (typeof window === "undefined" || !code) return;
  try {
    const current = getCustomPromoCodes();
    delete current[code.toUpperCase()];
    localStorage.setItem(STORAGE_CUSTOM_PROMOS_KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
}

export function isMasterAdminActive(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(STORAGE_MASTER_ADMIN_KEY) === "true";
}

export function grantMasterAdminSuperUnlock(): void {
  if (typeof window === "undefined") return;
  const expiry = new Date(Date.now() + 36500 * 24 * 60 * 60 * 1000).toISOString();
  const data = {
    planId: "school_license" as SubscriptionPlanId,
    planName: "Class+ MASTER ADMIN (สิทธิ์เจ้าของระบบสูงสุด ตลอดชีพ)",
    activatedAt: new Date().toISOString(),
    expiresAt: expiry,
    redeemedCode: "MASTER_ADMIN",
    redeemedHistory: ["MASTER_ADMIN"],
  };
  localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(data));
  localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");
  localStorage.setItem(STORAGE_MASTER_ADMIN_KEY, "true");

  // Unlock all installed features
  const allFeatureIds = [
    "qr-attendance-pro",
    "auto-record",
    "weekly-schedule",
    "line-notify-attendance",
    "student-card-pro",
    "ai-lesson-plan-10p",
    "pp5-full-5sheets",
    "school-letter-head",
    "parent-contact-sheet",
    "word-excel-export",
    "classroom-mascots",
    "gamified-wheel",
    "time-bomb-challenge",
    "gift-card-rewards",
    "group-maker-smart",
    "noise-meter-sound",
    "exam-grading-scanner",
    "item-analysis-kr20",
    "ioc-calculator",
    "bmi-calculator-thai",
    "theme-thai-classroom",
    "theme-space-academy",
    "theme-cyberpunk-lab",
    "worksheet-studio-a4",
    "worksheet-coloring-book",
    "worksheet-vector-pack",
    "worksheet-school-crest",
    "musical-chairs-3d",
    "lab-timer-3d",
    "classroom-team-arena",
  ];
  localStorage.setItem("teacher_hub_installed_features_v1", JSON.stringify(allFeatureIds));

  if (typeof document !== "undefined") {
    document.cookie = `vip_active=true; path=/; max-age=315360000; SameSite=Lax`;
    document.cookie = `master_admin=true; path=/; max-age=315360000; SameSite=Lax`;
  }
  window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: data }));
}

/** อ่านสถานะการสมัครสมาชิกและอายุการใช้งานปัจจุบัน */
export function getSubscriptionStatus(): SubscriptionStatus {
  // ช่วงเปิดใช้ฟรี: ทุกบัญชีที่เข้ามาถึงหน้าในระบบได้ (ล็อกอินแล้ว) ใช้ได้ทุกฟีเจอร์
  if (FREE_ACCESS) {
    return {
      isActive: true,
      isVip: true,
      planId: "pro_annual",
      planName: FREE_ACCESS_PLAN_NAME,
      daysRemaining: 999,
      redeemedHistory: [],
    };
  }
  return readStoredSubscriptionStatus();
}

/** สถานะที่ server render เห็น (ไม่มี localStorage) — ใช้เป็นค่าแรกของ useSubscription ให้ HTML ตรงกัน */
function serverSubscriptionStatus(): SubscriptionStatus {
  if (FREE_ACCESS) return getSubscriptionStatus();
  return {
    isActive: false,
    isVip: false,
    planId: "free",
    planName: "แพ็กเกจเริ่มต้น (Free Starter)",
    daysRemaining: 0,
    redeemedHistory: [],
  };
}

function readStoredSubscriptionStatus(): SubscriptionStatus {
  if (typeof window === "undefined") {
    return {
      isActive: false,
      isVip: false,
      planId: "free",
      planName: "แพ็กเกจเริ่มต้น (Free Starter)",
      daysRemaining: 0,
      redeemedHistory: [],
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_SUBSCRIPTION_KEY);
    if (!raw) {
      // ตรวจสอบ fallback โหมด VIP เดิม
      const legacyVip = localStorage.getItem(STORAGE_VIP_UNLOCK_KEY);
      const isLegacyVip = legacyVip === "true";

      if (typeof document !== "undefined") {
        if (isLegacyVip) {
          document.cookie = `vip_active=true; path=/; max-age=31536000; SameSite=Lax`;
        } else {
          document.cookie = "vip_active=; path=/; max-age=0; SameSite=Lax";
        }
      }

      return {
        isActive: isLegacyVip,
        isVip: isLegacyVip,
        planId: isLegacyVip ? "pro_annual" : "free",
        planName: isLegacyVip
          ? "VIP All-Access Pass (ตลอดชีพ)"
          : "แพ็กเกจเริ่มต้น (Free Starter)",
        daysRemaining: isLegacyVip ? 999 : 0,
        redeemedHistory: [],
      };
    }

    const parsed = JSON.parse(raw);
    const now = Date.now();
    const expiresAtMs = parsed.expiresAt ? new Date(parsed.expiresAt).getTime() : 0;
    const isStillValid = expiresAtMs > now;

    if (!isStillValid && parsed.planId !== "free") {
      // หมดอายุแล้ว
      if (typeof document !== "undefined") {
        document.cookie = "vip_active=; path=/; max-age=0; SameSite=Lax";
      }
      return {
        isActive: false,
        isVip: false,
        planId: "free",
        planName: `หมดอายุการใช้งาน (${parsed.planName})`,
        activatedAt: parsed.activatedAt,
        expiresAt: parsed.expiresAt,
        daysRemaining: 0,
        redeemedCode: parsed.redeemedCode,
        redeemedHistory: parsed.redeemedHistory || [],
      };
    }

    const daysRemaining = Math.max(
      1,
      Math.ceil((expiresAtMs - now) / (1000 * 60 * 60 * 24))
    );

    if (typeof document !== "undefined") {
      const maxAge = Math.max(3600, daysRemaining * 86400);
      document.cookie = `vip_active=true; path=/; max-age=${maxAge}; SameSite=Lax`;
    }

    return {
      isActive: true,
      isVip: true,
      planId: parsed.planId || "trial_7d",
      planName: parsed.planName || "VIP Pro (ทดลองฟรี)",
      activatedAt: parsed.activatedAt,
      expiresAt: parsed.expiresAt,
      daysRemaining,
      redeemedCode: parsed.redeemedCode,
      redeemedHistory: parsed.redeemedHistory || [],
    };
  } catch {
    return {
      isActive: false,
      isVip: false,
      planId: "free",
      planName: "แพ็กเกจเริ่มต้น (Free Starter)",
      daysRemaining: 0,
      redeemedHistory: [],
    };
  }
}

/** ตรวจสอบว่าบัญชีปัจจุบันมีสิทธิ์ VIP (ใช้งานฟีเจอร์พรีเมียมได้) หรือไม่ */
export function isVipSubscriptionActive(): boolean {
  if (typeof window === "undefined") return false;
  const status = getSubscriptionStatus();
  return status.isVip;
}

/**
 * แลกรหัส License Key กับ Server (ตรวจ Checksum และการใช้งานซ้ำฝั่ง Server เท่านั้น)
 */
async function redeemLicenseKeyOnServer(cleanCode: string): Promise<{
  success: boolean;
  message: string;
  planName?: string;
  expiresAt?: string;
  daysAdded?: number;
  totalDaysRemaining?: number;
}> {
  try {
    const res = await fetch("/api/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "redeem", code: cleanCode }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data?.ok || !data?.subscription?.expiresAt) {
      return {
        success: false,
        message:
          data?.error ||
          `ไม่พบโค้ดหรือรหัส License Key "${cleanCode}" กรุณาตรวจสอบความถูกต้อง`,
      };
    }

    const serverSub = data.subscription;
    const expiresAt = String(serverSub.expiresAt);
    const expiresMs = new Date(expiresAt).getTime();
    const daysRemaining = Math.max(
      1,
      Math.ceil((expiresMs - Date.now()) / (1000 * 60 * 60 * 24))
    );

    const subscriptionData = {
      planId: serverSub.planId,
      planName: serverSub.planName || "Class+ PRO",
      activatedAt: serverSub.activatedAt || new Date().toISOString(),
      expiresAt,
      redeemedCode: serverSub.redeemedCode || cleanCode,
      redeemedHistory: Array.isArray(serverSub.redeemedHistory)
        ? serverSub.redeemedHistory
        : [cleanCode],
    };

    localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(subscriptionData));
    localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");

    if (typeof document !== "undefined") {
      const maxAge = Math.max(3600, daysRemaining * 86400);
      document.cookie = `vip_active=true; path=/; max-age=${maxAge}; SameSite=Lax`;
    }

    window.dispatchEvent(
      new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: subscriptionData })
    );

    return {
      success: true,
      message: `🎉 สำเร็จ! ปลดล็อก ${subscriptionData.planName} เพิ่ม ${
        data.daysAdded ?? daysRemaining
      } วันเรียบร้อยแล้ว`,
      planName: subscriptionData.planName,
      expiresAt,
      daysAdded: data.daysAdded,
      totalDaysRemaining: daysRemaining,
    };
  } catch {
    return {
      success: false,
      message:
        "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ จึงยังไม่สามารถตรวจสอบรหัส License Key ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
    };
  }
}

/**
 * กรอกโค้ดเพื่อรับสิทธิ์ใช้งานฟรี (Redeem Code)
 * รองรับการทบวันหากมีวันใช้งานเดิมเหลืออยู่
 */
export async function redeemPromoCode(inputCode: string): Promise<{
  success: boolean;
  message: string;
  planName?: string;
  expiresAt?: string;
  daysAdded?: number;
  totalDaysRemaining?: number;
}> {
  if (typeof window === "undefined") {
    return { success: false, message: "เบราว์เซอร์ไม่รองรับการทำงานนี้" };
  }

  const cleanCode = inputCode.trim().toUpperCase();
  if (!cleanCode) {
    return { success: false, message: "กรุณาระบุโค้ดที่ต้องการใช้งาน" };
  }

  const promo = VALID_PROMO_CODES[cleanCode] || getCustomPromoCodes()[cleanCode];

  // 🔑 รหัส License Key (CP-XXXX-XXXX-XXXX) ต้องตรวจสอบ Checksum กับ Server เท่านั้น
  //    เพื่อไม่ให้ Secret สำหรับสร้าง/ตรวจรหัสหลุดไปอยู่ใน Browser
  if (!promo) {
    return redeemLicenseKeyOnServer(cleanCode);
  }

  try {
    const currentStatus = getSubscriptionStatus();
    const history = new Set(currentStatus.redeemedHistory || []);

    // ตรวจสอบว่าเคยใช้โค้ดนี้ไปแล้วหรือไม่
    if (history.has(cleanCode)) {
      return {
        success: false,
        message: `คุณครูเคยใช้โค้ด "${cleanCode}" ไปแล้ว สามารถใช้โค้ดอื่น หรือติดต่อต่ออายุแพ็กเกจได้ครับ`,
      };
    }

    history.add(cleanCode);

    // คำนวณวันหมดอายุใหม่ (ถ้ามีวันเหลืออยู่ ให้ทบเพิ่มต่อจากวันหมดอายุเดิม)
    let baseTime = Date.now();
    if (currentStatus.isActive && currentStatus.expiresAt) {
      const currentExpiryMs = new Date(currentStatus.expiresAt).getTime();
      if (currentExpiryMs > baseTime) {
        baseTime = currentExpiryMs;
      }
    }

    const newExpiryDate = new Date(baseTime + promo.days * 24 * 60 * 60 * 1000);
    const newExpiryIso = newExpiryDate.toISOString();
    const daysRemaining = Math.max(
      1,
      Math.ceil((newExpiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    );

    const subscriptionData = {
      planId: promo.planId,
      planName: promo.planName,
      activatedAt: new Date().toISOString(),
      expiresAt: newExpiryIso,
      redeemedCode: cleanCode,
      redeemedHistory: Array.from(history),
    };

    localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(subscriptionData));
    localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");

    if (typeof document !== "undefined") {
      const maxAge = Math.max(3600, daysRemaining * 86400);
      document.cookie = `vip_active=true; path=/; max-age=${maxAge}; SameSite=Lax`;
    }

    // แจ้งเตือนทุกแท็บ / ทุก Component
    window.dispatchEvent(
      new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: subscriptionData })
    );

    // Sync redeemed subscription to server / Supabase
    void fetch("/api/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "sync",
        subscription: subscriptionData,
      }),
    }).catch(() => {});

    return {
      success: true,
      message: `🎉 สำเร็จ! ปลดล็อก ${promo.planName} เพิ่ม ${promo.days} วันเรียบร้อยแล้ว`,
      planName: promo.planName,
      expiresAt: newExpiryIso,
      daysAdded: promo.days,
      totalDaysRemaining: daysRemaining,
    };
  } catch (err) {
    return {
      success: false,
      message: "เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง",
    };
  }
}

/** รีเซ็ตสถานะการสมัครสมาชิก (สำหรับทดสอบ) */
export function resetSubscription(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_SUBSCRIPTION_KEY);
    localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "false");
    if (typeof document !== "undefined") {
      document.cookie = `vip_active=; path=/; max-age=0; SameSite=Lax`;
    }
    window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: null }));
  } catch {
    /* ignore */
  }
}

/** กำหนดวันหมดอายุแบบกำหนดเอง (สำหรับแอดมินหรือทดสอบ) */
export function setCustomSubscriptionDays(days: number, planName = "VIP Pro"): void {
  if (typeof window === "undefined") return;
  const expiry = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const data = {
    planId: "pro_monthly" as SubscriptionPlanId,
    planName,
    activatedAt: new Date().toISOString(),
    expiresAt: expiry,
    redeemedCode: "CUSTOM_ADMIN",
    redeemedHistory: ["CUSTOM_ADMIN"],
  };
  localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(data));
  localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");
  if (typeof document !== "undefined") {
    const maxAge = Math.max(3600, days * 86400);
    document.cookie = `vip_active=true; path=/; max-age=${maxAge}; SameSite=Lax`;
  }
  window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: data }));
}

/**
 * Custom React Hook สำหรับติดตามสถานะสิทธิ์ VIP / Subscription แบบ Realtime
 */
export function useSubscription() {
  // เริ่มจากค่าที่ server คำนวณได้ (ไม่มี localStorage) แล้วอ่านของจริงหลัง mount ใน effect ด้านล่าง
  // เดิมอ่าน localStorage ตั้งแต่ render แรก → server = ล็อก / client = ปลดล็อก → hydration mismatch (audit O2)
  const [status, setStatus] = useState<SubscriptionStatus>(serverSubscriptionStatus);

  const refresh = useCallback(() => {
    setStatus(getSubscriptionStatus());
  }, []);

  useEffect(() => {
    refresh();

    // Sync subscription from server (supports cross-device login & Stripe Webhook auto-activation)
    let cancelled = false;
    fetch("/api/subscription", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !data?.subscription) return;
        const srv = data.subscription;
        if (!srv.expiresAt) return;
        const srvExpiryMs = new Date(srv.expiresAt).getTime();
        const current = getSubscriptionStatus();
        const currentExpiryMs = current.expiresAt ? new Date(current.expiresAt).getTime() : 0;
        if (srvExpiryMs > Date.now() && srvExpiryMs > currentExpiryMs) {
          localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(srv));
          localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");
          refresh();
        }
      })
      .catch(() => {});

    const handleUpdate = () => {
      refresh();
    };

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_SUBSCRIPTION_KEY ||
        e.key === STORAGE_VIP_UNLOCK_KEY
      ) {
        refresh();
      }
    };

    window.addEventListener(SUBSCRIPTION_EVENT_NAME, handleUpdate);
    window.addEventListener("storage", handleStorage);

    return () => {
      cancelled = true;
      window.removeEventListener(SUBSCRIPTION_EVENT_NAME, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  return {
    ...status,
    refresh,
    redeem: redeemPromoCode,
    reset: resetSubscription,
  };
}
