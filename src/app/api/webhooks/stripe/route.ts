import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { generateClassPlusLicenseKey } from "@/lib/license-server";
import { type LicenseTierCode } from "@/lib/license-types";
import { SubscriptionPlanId } from "@/lib/subscription-types";
import {
  recordStripeWebhookPayment,
  getWebhookPaymentBySessionId,
} from "@/lib/subscriptionServerStore";

function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  try {
    const parts = signatureHeader.split(",").reduce<Record<string, string[]>>((acc, item) => {
      const [k, v] = item.trim().split("=");
      if (k && v) {
        acc[k] = acc[k] || [];
        acc[k].push(v);
      }
      return acc;
    }, {});

    const timestamp = parts["t"]?.[0];
    const signatures = parts["v1"] || [];
    if (!timestamp || signatures.length === 0) return false;

    // Reject timestamps older than 5 minutes to prevent replay attacks
    const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (Number.isNaN(ageSeconds) || ageSeconds > 300) return false;

    const signedPayload = `${timestamp}.${rawBody}`;
    const expectedSig = crypto
      .createHmac("sha256", webhookSecret)
      .update(signedPayload, "utf8")
      .digest("hex");

    return signatures.some((sig) => {
      try {
        return crypto.timingSafeEqual(
          Buffer.from(sig, "hex"),
          Buffer.from(expectedSig, "hex")
        );
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("stripe-signature");
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";

    if (webhookSecret) {
      const isValid = verifyStripeWebhookSignature(rawBody, signature, webhookSecret);
      if (!isValid) {
        return NextResponse.json(
          { ok: false, error: "Invalid Stripe webhook signature" },
          { status: 400 }
        );
      }
    }

    const event = JSON.parse(rawBody);
    const eventType = String(event?.type || "");

    if (
      eventType === "checkout.session.completed" ||
      eventType === "checkout.session.async_payment_succeeded"
    ) {
      const session = event?.data?.object;
      if (!session?.id) {
        return NextResponse.json(
          { ok: false, error: "Missing checkout session object" },
          { status: 400 }
        );
      }

      // Only fulfill paid sessions
      if (
        eventType === "checkout.session.completed" &&
        session.payment_status &&
        session.payment_status !== "paid"
      ) {
        return NextResponse.json({
          ok: true,
          status: "awaiting_async_payment",
          sessionId: session.id,
        });
      }

      const existing = getWebhookPaymentBySessionId(session.id);
      if (existing) {
        return NextResponse.json({
          ok: true,
          alreadyProcessed: true,
          payment: existing,
        });
      }

      const rawTier = String(session.metadata?.tierCode || "M30");
      const tierCode: LicenseTierCode = ["M30", "T180", "LIFE", "SCH365"].includes(rawTier)
        ? (rawTier as LicenseTierCode)
        : "M30";

      const rawPlanId = String(session.metadata?.planId || "pro_monthly");
      const planId: SubscriptionPlanId = [
        "pro_monthly",
        "pro_term",
        "pro_annual",
        "school_license",
      ].includes(rawPlanId)
        ? (rawPlanId as SubscriptionPlanId)
        : "pro_monthly";

      const customerEmail =
        session.customer_details?.email ||
        session.customer_email ||
        session.metadata?.customerEmail ||
        undefined;
      const customerName =
        session.customer_details?.name ||
        session.metadata?.customerName ||
        "คุณครูผู้ใช้งาน";

      const licenseKey = generateClassPlusLicenseKey(tierCode);
      const amount = Math.round((Number(session.amount_total) || 12900) / 100);

      const recorded = recordStripeWebhookPayment({
        sessionId: session.id,
        orderId: `CP-STR-${String(session.id).slice(-8).toUpperCase()}`,
        customerEmail,
        customerName,
        planId,
        tierCode,
        licenseKey,
        amount,
        paidAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        fulfilled: true,
        payment: recorded,
      });
    }

    return NextResponse.json({ ok: true, received: true, type: eventType });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Webhook handler error" },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get("sessionId") || "";
  if (!sessionId) {
    return NextResponse.json({ ok: true, endpoint: "stripe-webhook-ready" });
  }
  const payment = getWebhookPaymentBySessionId(sessionId);
  return NextResponse.json({ ok: true, payment });
}
