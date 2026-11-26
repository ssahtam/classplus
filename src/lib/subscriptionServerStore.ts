import { SubscriptionPlanId } from "@/lib/subscription-types";
import { type LicenseTierCode, LICENSE_TIER_META } from "@/lib/license-types";

export interface ServerSubscriptionRecord {
  userKey: string;
  planId: SubscriptionPlanId;
  planName: string;
  activatedAt: string;
  expiresAt: string;
  redeemedCode?: string;
  redeemedHistory: string[];
  updatedAt: string;
}

export interface WebhookPaymentRecord {
  sessionId: string;
  orderId: string;
  customerEmail?: string;
  customerName?: string;
  planId: SubscriptionPlanId;
  tierCode: LicenseTierCode;
  licenseKey: string;
  amount: number;
  paidAt: string;
  claimedBy?: string;
}

interface SubscriptionStoreState {
  subscriptionsByUser: Map<string, ServerSubscriptionRecord>;
  usedLicenseKeys: Map<string, { redeemedBy: string; redeemedAt: string; planId: SubscriptionPlanId }>;
  webhookPaymentsBySession: Map<string, WebhookPaymentRecord>;
}

const globalForSubStore = globalThis as unknown as {
  __subscriptionServerStore_v1?: SubscriptionStoreState;
};

function getStore(): SubscriptionStoreState {
  if (!globalForSubStore.__subscriptionServerStore_v1) {
    globalForSubStore.__subscriptionServerStore_v1 = {
      subscriptionsByUser: new Map(),
      usedLicenseKeys: new Map(),
      webhookPaymentsBySession: new Map(),
    };
  }
  return globalForSubStore.__subscriptionServerStore_v1;
}

export function getServerSubscriptionForUser(userKey: string): ServerSubscriptionRecord | null {
  if (!userKey) return null;
  const cleanKey = userKey.trim().toLowerCase();
  const store = getStore();
  return store.subscriptionsByUser.get(cleanKey) || null;
}

export function upsertServerSubscriptionForUser(record: ServerSubscriptionRecord): ServerSubscriptionRecord {
  const cleanKey = record.userKey.trim().toLowerCase();
  const store = getStore();
  const saved: ServerSubscriptionRecord = {
    ...record,
    userKey: cleanKey,
    updatedAt: new Date().toISOString(),
  };
  store.subscriptionsByUser.set(cleanKey, saved);
  return saved;
}

export function checkAndClaimLicenseKeyOnServer(
  code: string,
  userKey: string,
  planId: SubscriptionPlanId
): { ok: boolean; error?: string } {
  const cleanCode = code.trim().toUpperCase();
  const cleanUser = (userKey || "anonymous").trim().toLowerCase();
  const store = getStore();

  // Enforce single-use across accounts for generated CP-* license keys
  if (cleanCode.startsWith("CP-")) {
    const existing = store.usedLicenseKeys.get(cleanCode);
    if (existing && existing.redeemedBy !== cleanUser) {
      return {
        ok: false,
        error: `รหัส License Key "${cleanCode}" ถูกเปิดใช้งานโดยบัญชีอื่นไปแล้ว ไม่สามารถใช้ซ้ำได้`,
      };
    }
    store.usedLicenseKeys.set(cleanCode, {
      redeemedBy: cleanUser,
      redeemedAt: new Date().toISOString(),
      planId,
    });
  }

  return { ok: true };
}

export function recordStripeWebhookPayment(payment: WebhookPaymentRecord): WebhookPaymentRecord {
  const store = getStore();
  store.webhookPaymentsBySession.set(payment.sessionId, payment);

  // Auto-activate subscription if customerEmail is available
  if (payment.customerEmail) {
    const tierMeta = LICENSE_TIER_META[payment.tierCode] || LICENSE_TIER_META.M30;
    const days = tierMeta.days;
    const userKey = payment.customerEmail.trim().toLowerCase();
    const existing = store.subscriptionsByUser.get(userKey);
    let baseTime = Date.now();
    if (existing?.expiresAt) {
      const existingExpiry = new Date(existing.expiresAt).getTime();
      if (existingExpiry > baseTime) baseTime = existingExpiry;
    }
    const expiresAt = new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();
    const history = Array.from(new Set([...(existing?.redeemedHistory || []), payment.licenseKey]));

    upsertServerSubscriptionForUser({
      userKey,
      planId: payment.planId,
      planName: tierMeta.planName || "Class+ PRO",
      activatedAt: payment.paidAt,
      expiresAt,
      redeemedCode: payment.licenseKey,
      redeemedHistory: history,
      updatedAt: new Date().toISOString(),
    });
  }

  return payment;
}

export function getWebhookPaymentBySessionId(sessionId: string): WebhookPaymentRecord | null {
  if (!sessionId) return null;
  return getStore().webhookPaymentsBySession.get(sessionId) || null;
}
