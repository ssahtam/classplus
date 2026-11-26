"use client";

import React, { Suspense, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Printer,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Copy,
  Check,
  CreditCard,
  Crown,
} from "lucide-react";
import {
  savePaymentOrder,
  type PaymentOrderRecord,
  type LicenseTierCode,
} from "@/lib/promptpay-qr";
import {
  redeemPromoCode,
  setCustomSubscriptionDays,
  useSubscription,
} from "@/lib/subscription";
import { launchConfetti } from "@/lib/confetti";
import { sound } from "@/lib/sound";
import { DONATE_ENABLED, FREE_ACCESS, FREE_ACCESS_PLAN_NAME } from "@/lib/features";
import dynamic from "next/dynamic";
// โหลดหน้าต่าง QR (มีตัวเข้ารหัส QR) เมื่อกดเท่านั้น — ไม่ถ่วงการโหลดหน้า
const DonateModal = dynamic(() => import("@/components/payment/DonateModal").then((m) => m.DonateModal), { ssr: false });

/** ช่วงเปิดใช้ฟรี: หน้านี้ไม่ขายแพ็กเกจ — แจ้งว่าใช้ได้ทุกฟีเจอร์ + ปุ่มสนับสนุน (หน้ารับผล Stripe เดิมยังทำงาน) */
function FreeAccessNotice() {
  const [donateOpen, setDonateOpen] = useState(false);
  return (
    <div className="mx-auto max-w-2xl px-4 py-10" data-testid="features-free-notice">
      <div className="rounded-[20px] border border-[var(--wc-border)] bg-white p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--wc-success-soft)] px-3 py-1 text-xs font-semibold text-[var(--wc-success)]">
          <CheckCircle2 className="h-3.5 w-3.5" /> {FREE_ACCESS_PLAN_NAME}
        </span>
        <h1 className="mt-3 text-2xl font-bold text-[var(--wc-text-primary)]">บัญชีของคุณใช้ได้ทุกฟีเจอร์แล้ว</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--wc-text-secondary)]">
          ช่วงนี้ Class+ เปิดให้ครูที่สมัครบัญชีใช้ฟรีทั้งหมด ไม่ต้องซื้อแพ็กเกจหรือกรอกโค้ด
          ระบบเก็บสถิติการใช้งานแบบรวมเพื่อพัฒนาต่อ ไม่เปิดเผยข้อมูลนักเรียน
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--wc-primary-hover)]"
          >
            ไปที่หน้าวันนี้ <ArrowRight className="h-4 w-4" />
          </Link>
          {DONATE_ENABLED && (
            <button
              type="button"
              onClick={() => setDonateOpen(true)}
              className="inline-flex min-h-11 items-center rounded-xl border border-[var(--wc-border)] bg-white px-4 text-sm font-semibold text-[var(--wc-text-primary)] hover:bg-[var(--wc-paper-grain)]"
            >
              สนับสนุนด้วย QR พร้อมเพย์
            </button>
          )}
        </div>
      </div>
      {donateOpen && <DonateModal isOpen onClose={() => setDonateOpen(false)} />}
    </div>
  );
}

function StripeCheckoutCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const subscription = useSubscription();

  const sessionId = searchParams.get("stripe_session_id");
  const tierParam = (searchParams.get("tier") as LicenseTierCode) || "LIFE";
  const planParam = searchParams.get("plan") || "pro_lifetime";
  const canceled = searchParams.get("canceled");

  const [status, setStatus] = useState<"loading" | "success" | "canceled" | "error" | "catalog">(
    sessionId ? "loading" : canceled === "1" ? "canceled" : "catalog"
  );
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [verifiedOrder, setVerifiedOrder] = useState<PaymentOrderRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoNotice, setPromoNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkoutLoadingPlan, setCheckoutLoadingPlan] = useState<string | null>(null);
  const hasVerifiedRef = useRef(false);

  useEffect(() => {
    // If canceled
    if (canceled === "1") {
      setStatus("canceled");
      return;
    }

    // If no sessionId, display PRO Features & Upgrade Studio instead of redirecting away
    if (!sessionId) {
      setStatus("catalog");
      return;
    }

    // Prevent duplicate verification on React strict mode / remounts
    if (hasVerifiedRef.current) return;
    hasVerifiedRef.current = true;

    async function verifyStripeSession() {
      try {
        const res = await fetch("/api/payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_stripe_session",
            sessionId,
            tierCode: tierParam,
            planId: planParam,
          }),
        });

        const data = await res.json();

        if (data.ok && data.paid) {
          const planTitle =
            planParam === "pro_monthly"
              ? "Class+ PRO รายเดือน"
              : planParam === "pro_term"
              ? "Class+ PRO รายเทอม"
              : planParam === "school_license"
              ? "Class+ School License"
              : "Class+ PRO ตลอดชีพ (Lifetime)";

          const planDays =
            planParam === "pro_monthly"
              ? 30
              : planParam === "pro_term"
              ? 180
              : planParam === "school_license"
              ? 365
              : 3650;

          // 1. Redeem license key into client subscription storage
          const redeemRes = await redeemPromoCode(data.licenseKey);
          if (!redeemRes.success) {
            setCustomSubscriptionDays(planDays, planTitle);
          }
          subscription.refresh();

          // 2. Save verifiable payment order record for receipt generation
          const orderRecord: PaymentOrderRecord = {
            orderId: data.orderId || `CP-STR-${(sessionId || "").slice(-8).toUpperCase()}`,
            planId: planParam,
            planName: planTitle,
            amount: data.amount,
            customerName: "คุณครูผู้ใช้งาน Class+",
            paymentMethod: "stripe_checkout",
            createdAt: data.paidAt || new Date().toISOString(),
            licenseKey: data.licenseKey,
            status: "verified",
          };

          savePaymentOrder(orderRecord);
          setVerifiedOrder(orderRecord);
          setStatus("success");

          // 3. Play win sound & celebrate with confetti
          try {
            sound.playWin();
            launchConfetti();
          } catch {
            // Sound optional
          }
        } else {
          setStatus("error");
          setErrorMessage(
            data.message ||
              data.error ||
              "ไม่สามารถยืนยันการชำระเงินกับ Stripe ได้ หรือรายการยังไม่เสร็จสมบูรณ์"
          );
        }
      } catch (err: any) {
        setStatus("error");
        setErrorMessage(
          err?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง"
        );
      }
    }

    verifyStripeSession();
  }, [sessionId, canceled, tierParam, planParam, router, subscription]);

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    const res = await redeemPromoCode(promoInput.trim());
    setPromoNotice({ ok: res.success, text: res.message });
    if (res.success) {
      subscription.refresh();
      setPromoInput("");
      try {
        sound.playWin();
        launchConfetti();
      } catch {}
    }
  };

  const handleStartStripeCheckout = async (plan: {
    planId: string;
    tierCode: LicenseTierCode;
    planName: string;
    amount: number;
  }) => {
    try {
      setCheckoutLoadingPlan(plan.planId);
      const res = await fetch("/api/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_stripe_checkout",
          planId: plan.planId,
          tierCode: plan.tierCode,
          planName: plan.planName,
          amount: plan.amount,
          origin: typeof window !== "undefined" ? window.location.origin : "",
        }),
      });
      const data = await res.json();
      const checkoutUrl = data?.checkoutUrl || data?.url;
      if (data?.ok && checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      setPromoNotice({
        ok: false,
        text: data?.message || data?.error || "ไม่สามารถเชื่อมต่อหน้าชำระเงิน Stripe ได้",
      });
    } catch (err) {
      setPromoNotice({
        ok: false,
        text: err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสร้างรายการชำระเงิน",
      });
    } finally {
      setCheckoutLoadingPlan(null);
    }
  };

  const handlePrintReceipt = (order: PaymentOrderRecord) => {
    const win = window.open("", "_blank", "width=760,height=840");
    if (!win) return;
    const dateFormatted = new Date(order.createdAt).toLocaleString("th-TH", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>ใบเสร็จรับเงิน_${order.orderId}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Sarabun', sans-serif; padding: 40px; color: #0f172a; max-width: 680px; margin: 0 auto; background: #fff; }
    .box { border: 2px solid #0f172a; border-radius: 16px; padding: 32px; box-shadow: 4px 4px 0 #18181b; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 24px; }
    .brand { font-size: 26px; font-weight: 800; color: #0f172a; }
    .badge { background: #10b981; color: #fff; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: 700; display: inline-block; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 12px 8px; text-align: left; font-size: 14px; }
    th { background: #f8fafc; font-weight: 700; }
    .total { font-size: 20px; font-weight: 800; color: #059669; text-align: right; margin-top: 16px; }
    .key-box { background: #fffbeb; border: 1.5px dashed #f59e0b; padding: 12px 16px; border-radius: 10px; font-family: monospace; font-size: 15px; font-weight: 700; margin-top: 16px; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="header">
      <div>
        <div class="brand">Class+ EdTech Studio</div>
        <div style="font-size:13px;color:#475569;">ระบบบริหารจัดการชั้นเรียนและสตูดิโอใบงานมาตรฐาน</div>
        <div style="font-size:12px;color:#64748b;margin-top:4px;">ชำระผ่าน Stripe Thailand Secure Gateway</div>
      </div>
      <div style="text-align:right;">
        <span class="badge">ชำระเงินเรียบร้อย</span>
        <div style="font-size:12px;color:#64748b;margin-top:6px;">เลขที่: ${order.orderId}</div>
        <div style="font-size:12px;color:#64748b;">${dateFormatted}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>รายการแพ็กเกจ</th>
          <th style="text-align:center;">ระยะเวลา</th>
          <th style="text-align:right;">จำนวนเงิน (บาท)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${order.planName}</strong><br><span style="font-size:12px;color:#64748b;">สิทธิ์ใช้งานระบบระดับ VIP ครบทุกฟังก์ชัน</span></td>
          <td style="text-align:center;">${order.planId === "pro_lifetime" ? "ตลอดชีพ" : order.planId === "school_license" ? "365 วัน" : order.planId === "pro_term" ? "180 วัน" : "30 วัน"}</td>
          <td style="text-align:right;font-weight:700;">฿${order.amount.toLocaleString()}</td>
        </tr>
      </tbody>
    </table>
    <div class="total">ยอดชำระสุทธิ: ฿${order.amount.toLocaleString()} บาท</div>
    <div class="key-box">รหัสเปิดสิทธิ์ (License Key): ${order.licenseKey}</div>
    <div style="margin-top:32px;text-align:center;" class="no-print">
      <button onclick="window.print()" style="padding:10px 24px;background:#0f172a;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer;font-family:inherit;">พิมพ์ใบเสร็จรับเงิน / บันทึก PDF</button>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  };

  if (status === "catalog" && FREE_ACCESS) {
    return <FreeAccessNotice />;
  }

  if (status === "catalog") {
    const plans: Array<{
      planId: string;
      tierCode: LicenseTierCode;
      planName: string;
      price: number;
      period: string;
      badge?: string;
      desc: string;
      features: string[];
      highlighted?: boolean;
    }> = [
      {
        planId: "pro_monthly",
        tierCode: "M30",
        planName: "Class+ PRO รายเดือน",
        price: 59,
        period: "30 วัน",
        desc: "เหมาะสำหรับทดลองใช้งานเครื่องมือ AI และระบบจัดเอกสารครบชุด",
        features: [
          "สร้างแผนการสอน AI & บันทึกหลังสอน วPA ไม่จำกัด",
          "สร้างใบงาน AI พร้อมส่งลิงก์ให้นักเรียนทำออนไลน์",
          "ระบบใส่เลขหน้า Word (ก, ข, ค / 1, 2, 3) อัตโนมัติ",
          "ส่งออกรายงาน ปพ.5 และวิเคราะห์เครื่องมือวิจัยครบ 5 โมดูล",
        ],
      },
      {
        planId: "pro_term",
        tierCode: "T180",
        planName: "Class+ PRO รายภาคเรียน",
        price: 199,
        period: "180 วัน (1 เทอม)",
        badge: "คุ้มค่าสำหรับครูประจำชั้น",
        desc: "ครอบคลุมตลอดทั้งภาคเรียน พร้อมระบบห้องเรียนและตรวจข้อสอบ OMR",
        features: [
          "ครบทุกฟีเจอร์ในแพ็กเกจ PRO รายเดือน",
          "สแกนตรวจกระดาษคำตอบ AI OMR และวิเคราะห์ข้อสอบ (p, r, KR-20)",
          "พอร์ทัลนักเรียนเช็คชื่อ ส่งการบ้าน และใบลาออนไลน์ข้ามอุปกรณ์",
          "เปิดห้องเกม Kahoot / ชักเย่อ / แข่งรถสายฟ้า ไม่จำกัดรอบ",
        ],
      },
      {
        planId: "pro_lifetime",
        tierCode: "LIFE",
        planName: "Class+ PRO ตลอดชีพ (Lifetime)",
        price: 590,
        period: "ตลอดชีพ (ไม่ต้องต่ออายุ)",
        badge: "ยอดนิยมอันดับ 1",
        highlighted: true,
        desc: "ชำระครั้งเดียวจบ ปลดล็อกทุกเครื่องมือช่วยสอนระดับโปรและอัปเดตใหม่ฟรีตลอดชีพ",
        features: [
          "ปลดล็อกครบทุกเครื่องมือและระบบ AI ทั้งแพลตฟอร์ม 100%",
          "ออกใบเสร็จรับเงินอิเล็กทรอนิกส์พร้อมรหัส License Key ถาวร",
          "รองรับการชำระผ่าน PromptPay QR, บัตรเครดิต/เดบิต และ TrueMoney",
          "อัปเดตเครื่องมือวิจัยและเอกสารราชการใหม่ฟรีตลอดอายุการใช้งาน",
        ],
      },
    ];

    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 py-8 px-4 sm:px-6 lg:px-8 font-sans">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Header */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>Class+ PRO Studio & Features</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                เครื่องมือช่วยสอนระดับโปร & แพ็กเกจสมาชิก
              </h1>
              <p className="text-sm text-slate-600 max-w-2xl">
                ยกระดับงานเอกสารวิชาการ วPA ปพ.5 งานวิจัยในชั้นเรียน และเกมห้องเรียนโต้ตอบสดให้เสร็จไวในคลิกเดียว
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 min-w-[240px] space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">สถานะบัญชีปัจจุบันของคุณครู</div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    subscription.isVip
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-amber-100 text-amber-800 border border-amber-300"
                  }`}
                >
                  {subscription.isVip ? "PRO Member" : "Free Starter"}
                </span>
                <span className="text-xs font-bold text-slate-700 tabular-nums">
                  {subscription.planName}
                </span>
              </div>
              {subscription.daysRemaining > 0 && (
                <div className="text-xs text-slate-500 tabular-nums">
                  คงเหลือ {subscription.daysRemaining.toLocaleString()} วัน
                </div>
              )}
            </div>
          </div>

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.planId}
                className={`rounded-2xl bg-white p-6 flex flex-col justify-between transition-all ${
                  plan.highlighted
                    ? "border-2 border-indigo-600 shadow-md ring-4 ring-indigo-500/10"
                    : "border border-slate-200/80 shadow-xs"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{plan.planName}</h2>
                    {plan.badge && (
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{plan.desc}</p>
                  <div className="pt-2 border-t border-slate-100 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                      ฿{plan.price}
                    </span>
                    <span className="text-xs font-medium text-slate-500">/ {plan.period}</span>
                  </div>
                  <ul className="space-y-2.5 pt-2 text-xs text-slate-700">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={checkoutLoadingPlan === plan.planId}
                    onClick={() =>
                      handleStartStripeCheckout({
                        planId: plan.planId,
                        tierCode: plan.tierCode,
                        planName: plan.planName,
                        amount: plan.price,
                      })
                    }
                    className={`w-full py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      plan.highlighted
                        ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    } disabled:opacity-50`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {checkoutLoadingPlan === plan.planId
                        ? "กำลังเชื่อมต่อ Stripe Checkout..."
                        : `อัปเกรดเป็น ${plan.planName} (฿${plan.price})`}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* License Key / Promo Code Box & Quick Links */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>กรอกรหัสคูปอง หรือ License Key</span>
                </h3>
                <p className="text-xs text-slate-500">
                  หากคุณครูมีรหัสเปิดสิทธิ์จากใบเสร็จ (`CP-LIFE-...`) หรือรหัสทดลองใช้งาน สามารถกรอกเพื่อเปิดสิทธิ์ได้ทันที
                </p>
              </div>
              <form onSubmit={handleRedeemCode} className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="เช่น CP-LIFE-XXXX-XXXX"
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-mono font-bold uppercase text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  เปิดใช้งานสิทธิ์
                </button>
              </form>
              {promoNotice && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    promoNotice.ok
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {promoNotice.text}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">เข้าใช้งานคลังเครื่องมือช่วยสอนทั้งหมด</h3>
                <p className="text-xs text-slate-500">
                  รวมเครื่องมือวิเคราะห์เครื่องมือวิจัย, ใส่เลขหน้า Word, วิเคราะห์ข้อสอบ, แผนการสอน AI และเกมห้องเรียน
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href="/dashboard/tools"
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <span>เปิดคลังเครื่องมือครู (Tools Hub)</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <span>กลับหน้าแดชบอร์ดหลัก</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/50 via-slate-50 to-white flex flex-col items-center justify-center p-4 font-thai text-slate-800">
      <div className="max-w-md w-full bg-white rounded-3xl border-2 border-slate-900 p-6 sm:p-8 shadow-[8px_8px_0px_#0f172a] space-y-6">
        {/* Loading State */}
        {status === "loading" && (
          <div className="text-center py-8 space-y-4">
            <div className="w-14 h-14 border-4 border-slate-900 border-t-amber-400 rounded-full animate-spin mx-auto" />
            <div className="space-y-1">
              <h2 className="text-xl font-black text-slate-900">กำลังตรวจสอบการชำระเงิน...</h2>
              <p className="text-xs text-slate-500">
                ระบบกำลังตรวจสอบข้อมูลรายการกับ Stripe Thailand และเปิดสิทธิ์ PRO ให้อัตโนมัติ
              </p>
            </div>
          </div>
        )}

        {/* Success State */}
        {status === "success" && verifiedOrder && (
          <div className="space-y-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 border-2 border-emerald-500 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-1.5">
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-black border border-emerald-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> ชำระเงินสำเร็จ 100%
              </span>
              <h2 className="text-2xl font-black text-slate-900">
                ยินดีต้อนรับสู่ Class+ PRO!
              </h2>
              <p className="text-xs text-slate-600">
                เปิดสิทธิ์ใช้งานระบบบริหารจัดการชั้นเรียนและเครื่องมือการสอนให้คุณครูเรียบร้อยแล้ว
              </p>
            </div>

            {/* Receipt Summary Card */}
            <div className="p-4 rounded-2xl border-2 border-slate-200 bg-slate-50 text-left space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-500 pb-2 border-b border-slate-200">
                <span>เลขที่รายการ</span>
                <span className="font-mono font-bold text-slate-800">{verifiedOrder.orderId}</span>
              </div>
              <div className="flex justify-between items-center text-slate-500">
                <span>แพ็กเกจ</span>
                <span className="font-bold text-slate-900 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-amber-500" /> {verifiedOrder.planName}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-500">
                <span>ยอดชำระสุทธิ</span>
                <span className="font-black text-emerald-600 text-sm">฿{verifiedOrder.amount.toLocaleString()} บาท</span>
              </div>
              <div className="flex justify-between items-center text-slate-500 pt-1">
                <span>ช่องทาง</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-indigo-500" /> บัตรเครดิต/เดบิต (Stripe)
                </span>
              </div>

              {/* License Key Display */}
              <div className="mt-3 pt-3 border-t border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-slate-500">รหัสสิทธิ์ของคุณ (License Key):</span>
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-300 p-2 rounded-xl">
                  <span className="font-mono font-bold text-slate-800 text-xs truncate flex-1">
                    {verifiedOrder.licenseKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyKey(verifiedOrder.licenseKey)}
                    className="p-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-slate-700 transition-colors"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2">
              <Link
                href="/dashboard/tools"
                className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all"
              >
                เข้าใช้งานเครื่องมือการสอนทันที <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => handlePrintReceipt(verifiedOrder)}
                className="w-full py-3 px-4 rounded-xl border-2 border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Printer className="w-4 h-4 text-slate-500" /> พิมพ์ใบเสร็จรับเงินอิเล็กทรอนิกส์
              </button>
            </div>
          </div>
        )}

        {/* Canceled State */}
        {status === "canceled" && (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 border-2 border-amber-400 flex items-center justify-center mx-auto">
              <RotateCcw className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-black text-slate-900">ยกเลิกรายการชำระเงิน</h2>
              <p className="text-xs text-slate-500">
                คุณครูได้ยกเลิกรายการชำระเงินที่หน้า Stripe เรียบร้อยแล้ว ยอดเงินยังไม่ถูกตัด
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/dashboard/tools"
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all"
              >
                กลับสู่หน้าเครื่องมือการสอน
              </Link>
            </div>
          </div>
        )}

        {/* Error State */}
        {status === "error" && (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 border-2 border-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-black text-slate-900">ไม่สามารถยืนยันรายการได้</h2>
              <p className="text-xs text-rose-600 font-medium">
                {errorMessage}
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <Link
                href="/dashboard/tools"
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all"
              >
                กลับสู่หน้าหลัก
              </Link>
            </div>
          </div>
        )}

        {/* Footer Guarantee */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] font-bold text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>ความปลอดภัยระดับ 256-bit SSL · Stripe Thailand Verified</span>
        </div>
      </div>
    </div>
  );
}

export default function FeaturePremiumPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFDF5] flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="w-12 h-12 border-4 border-[#18181B] border-t-amber-400 rounded-full animate-spin mb-4" />
          <p className="font-black text-[#18181B] text-lg">
            กำลังโหลดข้อมูลระบบชำระเงิน...
          </p>
        </div>
      }
    >
      <StripeCheckoutCallbackContent />
    </Suspense>
  );
}
