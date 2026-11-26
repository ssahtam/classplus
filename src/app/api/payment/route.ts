import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/omegaSecurity";
import {
  generatePromptPayPayload,
  inspectThaiBankSlipQrPayload,
  computeSlipFingerprint,
} from "@/lib/promptpay-qr";
import { generateClassPlusLicenseKey } from "@/lib/license-server";
import type { LicenseTierCode } from "@/lib/license-types";
import { isPaidAmountEnough, resolvePaymentPrice } from "@/lib/payment-pricing";
import { forbiddenResponse, getServerUser, isAdminUser, unauthorizedResponse } from "@/lib/server-auth";
import {
  MISSING,
  getSlipOrder,
  insertSlipOrder,
  listSlipOrders,
  markSlipRefsUsed,
  reviewSlipOrder,
  type SlipOrderRow,
} from "@/lib/server-store";

function fromRow(r: SlipOrderRow) {
  return {
    orderId: r.order_id,
    userEmail: r.user_email,
    customerName: r.customer_name,
    tier: r.tier,
    amount: r.amount,
    planName: r.plan_name,
    transRef: r.trans_ref,
    status: r.status,
    licenseKey: r.license_key ?? undefined,
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at ?? undefined,
    slipDataUrl: r.slip_data_url,
  };
}

// 📌 หน้าที่: API ระบบชำระเงินปลอดภัย (Stripe Thailand Checkout [QR + บัตรเครดิต] & ระบบตรวจสอบสลิปธนาคารจริง)
// ป้องกันการกดปุ่มปลดล็อกฟรีโดยไม่โอนเงิน และรองรับการเชื่อมต่อ Stripe Thailand / SlipOK API

declare global {
  // eslint-disable-next-line no-var
  var __usedSlipRefsServer_v1: Set<string> | undefined;
}

/** สลิปที่ตรวจยอดอัตโนมัติไม่ได้ (ไม่มี SlipOK) → รอแอดมินอนุมัติก่อนออก License */
interface PendingSlipOrder {
  orderId: string;
  userId: string;
  userEmail: string | null;
  customerName: string;
  tier: LicenseTierCode;
  amount: number;
  planName: string;
  transRef: string;
  slipDataUrl: string;
  status: "pending" | "approved" | "rejected";
  licenseKey?: string;
  createdAt: string;
  reviewedAt?: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __pendingSlipOrders_v1: Map<string, PendingSlipOrder> | undefined;
}

function getPendingSlipOrders(): Map<string, PendingSlipOrder> {
  if (!globalThis.__pendingSlipOrders_v1) globalThis.__pendingSlipOrders_v1 = new Map();
  return globalThis.__pendingSlipOrders_v1;
}

function publicPendingOrder(o: PendingSlipOrder) {
  return {
    orderId: o.orderId,
    userEmail: o.userEmail,
    customerName: o.customerName,
    tier: o.tier,
    amount: o.amount,
    planName: o.planName,
    transRef: o.transRef,
    status: o.status,
    licenseKey: o.licenseKey,
    createdAt: o.createdAt,
    reviewedAt: o.reviewedAt,
  };
}

function getServerUsedSlipSet(): Set<string> {
  if (!globalThis.__usedSlipRefsServer_v1) {
    globalThis.__usedSlipRefsServer_v1 = new Set<string>();
  }
  return globalThis.__usedSlipRefsServer_v1;
}

interface PaymentRequestBody {
  action:
    | "create_intent"
    | "create_stripe_checkout"
    | "verify_stripe_session"
    | "verify_bank_slip"
    | "confirm_card"
    | "check_pending_slip"
    | "list_pending_slips"
    | "review_pending_slip";
  planId?: string;
  planName?: string;
  tierCode?: LicenseTierCode;
  amount?: number;
  paymentMethod?: "promptpay_qr" | "credit_card";
  customerName?: string;
  promptPayId?: string;
  intentId?: string;
  sessionId?: string;
  originUrl?: string;
  // ข้อมูลสลิปธนาคารสำหรับตรวจสอบ
  slipDataUrl?: string;
  slipQrPayload?: string;
  /** ซื้อฟีเจอร์เดี่ยว: ราคามาจาก PREMIUM_FEATURES ฝั่ง server */
  featureId?: string;
  orderId?: string;
  decision?: "approve" | "reject";
  // 🔐 ไม่รับ Secret Key จาก Client อีกต่อไป (Stripe / SlipOK อ่านจาก Environment Variable เท่านั้น)
}

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown-payment-client";

    // Omega Invariant #3 & #17: Rate-limit payment operations (max 5 requests per 3 seconds per IP)
    const rateCheck = checkRateLimit(`payment:${clientIp}`, 5, 3000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { ok: false, error: "กรุณารอสักครู่ อย่าทำรายการถี่เกินไป" },
        { status: 429 }
      );
    }

    const body = (await req.json()) as PaymentRequestBody;
    const {
      action,
      paymentMethod = "promptpay_qr",
      customerName = "คุณครูผู้ใช้งาน Class+",
      promptPayId = "0960658431",
    } = body;
    // 🛡️ ราคา/แพ็กเกจกำหนดโดย server เท่านั้น — ไม่ใช้ amount / planName ที่ client ส่งมา
    const price = resolvePaymentPrice({ tierCode: body.tierCode, featureId: body.featureId });
    const { amount, planId, planName } = price;

    const activeStripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    const activeSlipOkBranch = (process.env.SLIPOK_BRANCH_ID || "").trim();
    const activeSlipOkKey = (process.env.SLIPOK_API_KEY || "").trim();

    const isStripeKeyValid = (k: string) => {
      const trimmed = (k || "").trim();
      return trimmed.startsWith("sk_") || trimmed.startsWith("rk_");
    };

    const validTier: LicenseTierCode = price.tier;

    // ─── 1. สร้างรายการเริ่มต้น (Create Payment Intent / QR Payload) ───
    if (action === "create_intent") {
      const intentId = `pi_cp_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const qrPayload = generatePromptPayPayload(promptPayId, amount);

      return NextResponse.json({
        ok: true,
        gateway: isStripeKeyValid(activeStripeKey) ? "stripe_ready" : "promptpay_slip_verified",
        hasStripeGateway: isStripeKeyValid(activeStripeKey),
        hasSlipOkGateway: Boolean(activeSlipOkBranch && activeSlipOkKey),
        intentId,
        amount,
        currency: "THB",
        paymentMethod,
        qrPayload,
        createdAt: new Date().toISOString(),
      });
    }

    // ─── 2. สร้างหน้าชำระเงิน Stripe Thailand Checkout ของจริง (รองรับทั้ง PromptPay QR อัตโนมัติ + ตัดบัตรเครดิต/เดบิต) ───
    if (action === "create_stripe_checkout") {
      if (!isStripeKeyValid(activeStripeKey)) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "ยังไม่ได้ตั้งค่า Stripe API Key (sk_live_... / sk_test_... หรือ rk_live_... / rk_test_...) ในระบบ หรือกรุณาเลือกชำระผ่านสแกน QR พร้อมเพย์แล้วแนบสลิปโอนเงิน",
          },
          { status: 400 }
        );
      }

      const origin =
        body.originUrl ||
        req.headers.get("origin") ||
        "http://localhost:3000";

      const buildParams = (includeLegacyPaymentMethods: boolean) => {
        const p = new URLSearchParams();
        p.append("mode", "payment");
        // Modern Stripe API: Dynamic Payment Methods is enabled by default via Stripe Dashboard settings
        // Do not pass payment_method_types unless connecting to legacy Stripe accounts
        if (includeLegacyPaymentMethods) {
          p.append("payment_method_types[0]", "card");
          p.append("payment_method_types[1]", "promptpay");
        }
        p.append("line_items[0][price_data][currency]", "thb");
        p.append(
          "line_items[0][price_data][unit_amount]",
          String(Math.round(amount * 100))
        );
        p.append(
          "line_items[0][price_data][product_data][name]",
          `Class+ PRO: ${planName}`
        );
        p.append(
          "line_items[0][price_data][product_data][description]",
          "เปิดสิทธิ์ใช้งานระบบบริหารจัดการชั้นเรียนและสตูดิโอใบงาน Class+ PRO อัตโนมัติทันที"
        );
        p.append("line_items[0][quantity]", "1");
        p.append("metadata[planId]", planId);
        p.append("metadata[tierCode]", validTier);
        if (price.featureId) p.append("metadata[featureId]", price.featureId);
        p.append("metadata[customerName]", customerName);
        p.append(
          "success_url",
          `${origin}/dashboard/features?stripe_session_id={CHECKOUT_SESSION_ID}&tier=${validTier}&plan=${encodeURIComponent(
            planId
          )}`
        );
        p.append("cancel_url", `${origin}/dashboard/features?canceled=1`);
        return p;
      };

      let stripeRes = await fetch(
        "https://api.stripe.com/v1/checkout/sessions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${activeStripeKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: buildParams(false).toString(),
        }
      );

      let stripeData = await stripeRes.json();

      // Graceful fallback: If an older legacy Stripe account explicitly requires payment_method_types
      if (
        !stripeRes.ok &&
        stripeData?.error?.message?.toLowerCase().includes("payment_method_types") &&
        stripeData?.error?.message?.toLowerCase().includes("required")
      ) {
        stripeRes = await fetch(
          "https://api.stripe.com/v1/checkout/sessions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${activeStripeKey}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: buildParams(true).toString(),
          }
        );
        stripeData = await stripeRes.json();
      }
      if (!stripeRes.ok || !stripeData.url) {
        return NextResponse.json(
          {
            ok: false,
            error:
              stripeData?.error?.message ||
              "ไม่สามารถสร้างลิงก์ชำระเงิน Stripe ได้ กรุณาตรวจสอบ Stripe Secret Key",
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        sessionId: stripeData.id,
        checkoutUrl: stripeData.url,
      });
    }

    // ─── 3. ตรวจสอบผลการชำระเงินจาก Stripe Session จริง (ปลอดภัย 100% แก้ไขไม่ได้) ───
    if (action === "verify_stripe_session") {
      if (!isStripeKeyValid(activeStripeKey) || !body.sessionId) {
        return NextResponse.json(
          { ok: false, paid: false, error: "ไม่พบข้อมูลรายการ Stripe Session" },
          { status: 400 }
        );
      }

      const verifyRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(
          body.sessionId
        )}`,
        {
          headers: {
            Authorization: `Bearer ${activeStripeKey}`,
          },
        }
      );

      if (!verifyRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            paid: false,
            error: "ไม่สามารถตรวจสอบสถานะกับ Stripe ได้",
          },
          { status: 400 }
        );
      }

      const sessionData = await verifyRes.json();
      if (sessionData.payment_status !== "paid") {
        return NextResponse.json({
          ok: true,
          paid: false,
          status: sessionData.payment_status,
          message: "รายการชำระเงินยังไม่ได้รับการยืนยันยอดจากธนาคาร",
        });
      }

      // 🛡️ ราคาคิดจาก metadata ของ session (server เป็นผู้ตั้ง) แล้วตรวจยอดที่ Stripe เก็บจริง
      const sessionPrice = resolvePaymentPrice({
        tierCode: sessionData.metadata?.tierCode,
        featureId: sessionData.metadata?.featureId,
      });
      if (
        String(sessionData.currency || "").toLowerCase() !== "thb" ||
        !isPaidAmountEnough(sessionData.amount_total, sessionPrice)
      ) {
        return NextResponse.json(
          { ok: false, paid: false, error: "ยอดชำระไม่ตรงกับราคาแพ็กเกจ กรุณาติดต่อผู้ดูแลระบบ" },
          { status: 400 }
        );
      }
      const verifiedTier = sessionPrice.tier;
      const licenseKey = generateClassPlusLicenseKey(verifiedTier);

      return NextResponse.json({
        ok: true,
        paid: true,
        paymentMethod: "stripe_checkout",
        orderId: `CP-STR-${sessionData.id.slice(-8).toUpperCase()}`,
        amount: Math.round(sessionData.amount_total / 100),
        licenseKey,
        paidAt: new Date().toISOString(),
        message: "ตรวจสอบการชำระเงินผ่าน Stripe Thailand สำเร็จ! เปิดใช้งาน Class+ PRO ทันที",
      });
    }

    // ─── 4. ตรวจสอบสลิปโอนเงินธนาคารจริง (Bank Slip Verification - ป้องกันคนกดมั่วโดยไม่โอน) ───
    if (action === "verify_bank_slip") {
      const slipUser = await getServerUser(req);
      if (!slipUser) return unauthorizedResponse("กรุณาเข้าสู่ระบบก่อนแนบสลิปโอนเงิน");
      if (!body.slipDataUrl || !body.slipDataUrl.startsWith("data:image/")) {
        return NextResponse.json(
          {
            ok: false,
            paid: false,
            error:
              "กรุณาอัปโหลดรูปสลิปโอนเงินจากแอปธนาคารก่อนกดยืนยัน (ระบบไม่อนุญาตให้กดยืนยันโดยไม่มีสลิป)",
          },
          { status: 400 }
        );
      }

      // 4.1 หากตั้งค่า SlipOK API ไว้ ให้ยิงเช็คกับระบบธนาคารจริง (เช็คยอดเงิน + กันสลิปปลอม + กันสลิปซ้ำ 100%)
      if (activeSlipOkBranch && activeSlipOkKey) {
        try {
          let slipOkRes: Response;
          if (body.slipQrPayload) {
            slipOkRes = await fetch(
              `https://api.slipok.com/api/line/apikey/${activeSlipOkBranch}`,
              {
                method: "POST",
                headers: {
                  "x-authorization": activeSlipOkKey,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  data: body.slipQrPayload,
                  amount,
                  log: true,
                }),
              }
            );
          } else {
            // ส่งไฟล์รูปภาพสลิปแบบ multipart/form-data ให้ SlipOK ถอดรหัส QR บนเซิร์ฟเวอร์
            const base64Parts = body.slipDataUrl.split(",");
            const mimeMatch = body.slipDataUrl.match(/data:(.*?);base64/);
            const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
            const base64Data = base64Parts[1] || base64Parts[0];
            const buffer = Buffer.from(base64Data, "base64");
            const blob = new Blob([buffer], { type: mimeType });

            const fd = new FormData();
            fd.append("files", blob, "slip.png");
            fd.append("log", "true");
            if (amount) {
              fd.append("amount", String(amount));
            }

            slipOkRes = await fetch(
              `https://api.slipok.com/api/line/apikey/${activeSlipOkBranch}`,
              {
                method: "POST",
                headers: {
                  "x-authorization": activeSlipOkKey,
                },
                body: fd,
              }
            );
          }

          const slipOkData = await slipOkRes.json();
          // 🛡️ ยอดในสลิปต้องไม่น้อยกว่าราคาแพ็กเกจฝั่ง server (ถ้า SlipOK ส่งยอดกลับมา)
          const slipAmount = Number(slipOkData?.data?.amount);
          const amountTooLow = Number.isFinite(slipAmount) && slipAmount < amount;
          if (!slipOkRes.ok || !slipOkData?.success || amountTooLow) {
            return NextResponse.json(
              {
                ok: false,
                paid: false,
                error:
                  slipOkData?.message ||
                  slipOkData?.data?.message ||
                  "สลิปโอนเงินไม่ถูกต้อง หรือยอดเงินไม่ตรงกับแพ็กเกจ กรุณาตรวจสอบสลิปอีกครั้ง",
              },
              { status: 400 }
            );
          }
        } catch {
          return NextResponse.json(
            {
              ok: false,
              paid: false,
              error: "ไม่สามารถเชื่อมต่อระบบตรวจสลิปธนาคารได้ในขณะนี้",
            },
            { status: 500 }
          );
        }
      }

      // 4.2 ตรวจสอบโครงสร้าง QR บนสลิปธนาคารไทย และป้องกันการใช้สลิปซ้ำบนเซิร์ฟเวอร์ (Replay Protection)
      const slipFingerprint = computeSlipFingerprint(body.slipDataUrl);
      let transRef = slipFingerprint;
      const hasSlipOkVerified = Boolean(activeSlipOkBranch && activeSlipOkKey);

      if (body.slipQrPayload) {
        const qrInspection = inspectThaiBankSlipQrPayload(body.slipQrPayload);
        if (!qrInspection.isValidBankSlip) {
          return NextResponse.json(
            {
              ok: false,
              paid: false,
              error:
                "QR Code บนรูปภาพไม่ใช่สลิปโอนเงินของธนาคารไทย กรุณาใช้รูปสลิปโอนเงินจริงจากแอปธนาคาร",
            },
            { status: 400 }
          );
        }
        if (qrInspection.transRef) {
          transRef = qrInspection.transRef;
        }
      } else if (!hasSlipOkVerified) {
        return NextResponse.json(
          {
            ok: false,
            paid: false,
            error:
              "ไม่พบข้อมูล QR Code ของสลิปธนาคารไทยบนรูปภาพ กรุณาอัปโหลดรูปสลิปโอนเงินจริงที่มี QR Code ชัดเจน",
          },
          { status: 400 }
        );
      }

      // กันสลิปซ้ำ: ฐานข้อมูล (ทุกเครื่อง/ทุก instance) → ถ้ายังไม่ apply migration ใช้ memory
      const dbRefs = await markSlipRefsUsed([transRef, slipFingerprint]);
      const usedSlips = getServerUsedSlipSet();
      if (dbRefs === "used" || (dbRefs === MISSING && (usedSlips.has(transRef) || usedSlips.has(slipFingerprint)))) {
        return NextResponse.json(
          {
            ok: false,
            paid: false,
            error: "สลิปโอนเงินนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้",
          },
          { status: 400 }
        );
      }
      usedSlips.add(transRef);
      usedSlips.add(slipFingerprint);

      // 🛡️ ไม่มี SlipOK = ตรวจยอดเงิน/บัญชีผู้รับไม่ได้ → บันทึกรอแอดมินอนุมัติ ไม่ออก License อัตโนมัติ
      if (!hasSlipOkVerified) {
        const pendingId = `CP-PEND-${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
        const saved = await insertSlipOrder({
          order_id: pendingId,
          user_email: slipUser.email ?? null,
          customer_name: String(customerName).slice(0, 200),
          tier: validTier,
          amount,
          plan_name: planName,
          trans_ref: transRef.slice(0, 300),
          slip_data_url: body.slipDataUrl,
        });
        if (saved === MISSING) getPendingSlipOrders().set(pendingId, {
          orderId: pendingId,
          userId: slipUser.id,
          userEmail: slipUser.email ?? null,
          customerName,
          tier: validTier,
          amount,
          planName,
          transRef,
          slipDataUrl: body.slipDataUrl,
          status: "pending",
          createdAt: new Date().toISOString(),
        });
        return NextResponse.json({
          ok: true,
          paid: false,
          pendingReview: true,
          orderId: pendingId,
          amount,
          planName,
          message: `ได้รับสลิปแล้ว (เลขที่ ${pendingId}) รอผู้ดูแลระบบตรวจยอดโอน แล้วกด "ตรวจสอบสถานะ" เพื่อรับ License Key`,
        });
      }

      const licenseKey = generateClassPlusLicenseKey(validTier);
      const orderId = `CP-SLIP-${Date.now().toString().slice(-6)}`;

      return NextResponse.json({
        ok: true,
        paid: true,
        paymentMethod: "promptpay_qr",
        orderId,
        transRef,
        planId,
        planName,
        amount,
        licenseKey,
        paidAt: new Date().toISOString(),
        message: `ตรวจสอบหลักฐานการโอนเงินสำเร็จ! เปิดใช้งาน ${planName} ให้ทันที`,
      });
    }

    // ─── 4.5 สถานะคำสั่งซื้อที่รอแอดมิน (เจ้าของคำสั่งซื้อเท่านั้น) ───
    if (action === "check_pending_slip") {
      const user = await getServerUser(req);
      if (!user) return unauthorizedResponse();
      const orderId = String(body.orderId || "");
      const row = orderId ? await getSlipOrder(orderId) : null;
      if (row !== MISSING) {
        // RLS: เห็นได้เฉพาะของตัวเอง (หรือแอดมิน) — เช็คเจ้าของซ้ำอีกชั้น
        if (!row || row.user_id !== user.id) {
          return NextResponse.json({ ok: false, paid: false, error: "ไม่พบคำสั่งซื้อนี้" }, { status: 404 });
        }
        return NextResponse.json({
          ok: true,
          paid: row.status === "approved",
          status: row.status,
          orderId: row.order_id,
          transRef: row.trans_ref,
          planName: row.plan_name,
          amount: row.amount,
          licenseKey: row.status === "approved" ? row.license_key : undefined,
        });
      }
      const order = orderId ? getPendingSlipOrders().get(orderId) : undefined;
      if (!order || order.userId !== user.id) {
        return NextResponse.json({ ok: false, paid: false, error: "ไม่พบคำสั่งซื้อนี้" }, { status: 404 });
      }
      return NextResponse.json({
        ok: true,
        paid: order.status === "approved",
        status: order.status,
        orderId: order.orderId,
        transRef: order.transRef,
        planName: order.planName,
        amount: order.amount,
        licenseKey: order.status === "approved" ? order.licenseKey : undefined,
      });
    }

    // ─── 4.6 แอดมินดู/อนุมัติสลิปที่รอตรวจ ───
    if (action === "list_pending_slips" || action === "review_pending_slip") {
      const user = await getServerUser(req);
      if (!user) return unauthorizedResponse();
      if (!isAdminUser(user)) return forbiddenResponse("เฉพาะผู้ดูแลระบบเท่านั้น");
      if (action === "list_pending_slips") {
        const rows = await listSlipOrders();
        if (rows !== MISSING) return NextResponse.json({ ok: true, orders: rows.map(fromRow) });
      } else if (body.decision === "approve" || body.decision === "reject") {
        const reviewId = String(body.orderId || "");
        const current = await getSlipOrder(reviewId);
        if (current !== MISSING) {
          if (!current) return NextResponse.json({ ok: false, error: "ไม่พบคำสั่งซื้อนี้ (หรือบัญชีนี้ยังไม่อยู่ในตาราง app_admins)" }, { status: 404 });
          if (current.status !== "pending") return NextResponse.json({ ok: true, order: fromRow(current) });
          const key = body.decision === "approve" ? generateClassPlusLicenseKey(current.tier as LicenseTierCode) : null;
          const row = await reviewSlipOrder(reviewId, body.decision === "approve" ? "approved" : "rejected", key);
          if (row === MISSING || !row) return NextResponse.json({ ok: false, error: "บันทึกผลไม่สำเร็จ (ตรวจสิทธิ์ app_admins)" }, { status: 409 });
          return NextResponse.json({ ok: true, order: fromRow(row) });
        }
      }
      const orders = getPendingSlipOrders();
      if (action === "list_pending_slips") {
        return NextResponse.json({
          ok: true,
          orders: [...orders.values()]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((o) => ({ ...publicPendingOrder(o), slipDataUrl: o.slipDataUrl })),
        });
      }
      const order = body.orderId ? orders.get(String(body.orderId)) : undefined;
      if (!order) return NextResponse.json({ ok: false, error: "ไม่พบคำสั่งซื้อนี้" }, { status: 404 });
      if (order.status !== "pending") return NextResponse.json({ ok: true, order: publicPendingOrder(order) });
      if (body.decision === "approve") {
        order.status = "approved";
        order.licenseKey = generateClassPlusLicenseKey(order.tier);
      } else if (body.decision === "reject") {
        order.status = "rejected";
      } else {
        return NextResponse.json({ ok: false, error: "INVALID_DECISION" }, { status: 400 });
      }
      order.reviewedAt = new Date().toISOString();
      return NextResponse.json({ ok: true, order: publicPendingOrder(order) });
    }

    // ─── 5. กรณีลูกค้ากดตัดบัตรโดยตรงในหน้าเว็บแต่ยังไม่ได้เชื่อม Stripe Key ───
    if (action === "confirm_card") {
      if (!isStripeKeyValid(activeStripeKey)) {
        return NextResponse.json(
          {
            ok: false,
            paid: false,
            error:
              "ระบบตัดบัตรเครดิตต้องเชื่อมต่อ Stripe Thailand Gateway ในหน้าตั้งค่าแอดมินก่อนเปิดรับบัตรจริง (ในระหว่างนี้คุณครูสามารถเลือก 'สแกน QR พร้อมเพย์ + แนบสลิป' เพื่อเปิดใช้งานทันทีได้เลยครับ)",
          },
          { status: 400 }
        );
      }

      // หากมี Stripe Secret Key ให้ส่งต่อไปสร้างหน้า Stripe Checkout ที่ปลอดภัยระดับธนาคาร
      return NextResponse.json({
        ok: false,
        requireStripeRedirect: true,
        message: "กำลังเชื่อมต่อหน้าตัดบัตรปลอดภัยของ Stripe Thailand...",
      });
    }

    return NextResponse.json(
      { ok: false, error: "Invalid payment action" },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Payment processing error",
      },
      { status: 500 }
    );
  }
}
