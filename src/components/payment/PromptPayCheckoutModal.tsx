"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  X,
  QrCode,
  Upload,
  CheckCircle2,
  ShieldCheck,
  Copy,
  KeyRound,
  Check,
  Printer,
  AlertCircle,
  CreditCard,
  Lock,
  Zap,
  RefreshCw,
  ExternalLink,
  FileCheck2,
  Sparkles,
  BadgeCheck,
  ChevronRight,
  Trash2,
  ImageIcon,
} from "lucide-react";
import {
  getMerchantConfig,
  generatePromptPayPayload,
  generateQrMatrix,
  savePaymentOrder,
  computeSlipFingerprint,
  getUsedSlipRefs,
  markSlipRefUsed,
  formatPromptPayDisplay,
  type MerchantPromptPayConfig,
  type LicenseTierCode,
  type PaymentOrderRecord,
} from "@/lib/promptpay-qr";
import {
  useSubscription,
  redeemPromoCode,
  setCustomSubscriptionDays,
} from "@/lib/subscription";
import { ClassPlusLogoMark } from "@/components/brand/ClassPlusLogo";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import QRCode from "qrcode";

export interface CheckoutPlanOption {
  id: "pro_monthly" | "pro_term" | "pro_lifetime" | "school_license";
  tierCode: LicenseTierCode;
  name: string;
  badge: string;
  price: number;
  originalPrice: number;
  days: number;
  periodLabel: string;
  features: string[];
  popular?: boolean;
}

export const CLASS_PLUS_PRICING_PLANS: CheckoutPlanOption[] = [
  {
    id: "pro_monthly",
    tierCode: "M30",
    name: "Class+ PRO รายเดือน",
    badge: "เริ่มต้นคุ้มค่า",
    price: 59,
    originalPrice: 199,
    days: 30,
    periodLabel: "30 วัน",
    features: [
      "ปลดล็อกครบทั้ง 30 ฟีเจอร์พรีเมียมทันที",
      "สตูดิโอใบงาน A4 + รายชื่อทั้งห้องไม่จำกัด",
      "ระบบสร้างแผนการสอน AI & ส่งออก Word",
      "ระบบตัดเกรด & ส่งออก ปพ.5 ครบชุด",
    ],
  },
  {
    id: "pro_term",
    tierCode: "T180",
    name: "Class+ PRO รายเทอม",
    badge: "ยอดนิยม • เฉลี่ยวันละ 1 บ.",
    price: 199,
    originalPrice: 490,
    days: 180,
    periodLabel: "1 ภาคเรียน (180 วัน)",
    features: [
      "ครบทุกสิทธิ์ PRO ตลอด 1 ภาคเรียน",
      "คลังใบงานเวกเตอร์ + โหมดระบายสีไม่จำกัด",
      "ธีมห้องเรียน 3D & อารีน่าตอบคำถามครบทุกแบบ",
      "สำรองข้อมูลและซิงก์รายชื่อนักเรียนไม่จำกัด",
    ],
  },
  {
    id: "pro_lifetime",
    tierCode: "LIFE",
    name: "Class+ PRO ตลอดชีพ (Lifetime)",
    badge: "★ คุ้มที่สุด • จ่ายครั้งเดียวจบ",
    price: 590,
    originalPrice: 1990,
    days: 3650,
    periodLabel: "ตลอดชีพ ไม่มีรายเดือน",
    popular: true,
    features: [
      "จ่ายครั้งเดียวจบ ใช้ได้ตลอดชีพ ไม่ต้องต่ออายุ",
      "ปลดล็อกครบ 30 ฟีเจอร์ + อัปเดตฟีเจอร์ใหม่ฟรีตลอดชีพ",
      "ใส่ตราสัญลักษณ์และชื่อครูบนหัวใบงาน A4 ได้อิสระ",
      "ออกใบเสร็จรับเงินอิเล็กทรอนิกส์เบิกงบได้ทันที",
    ],
  },
  {
    id: "school_license",
    tierCode: "SCH365",
    name: "Class+ School License",
    badge: "สำหรับโรงเรียน / สถาบัน",
    price: 3900,
    originalPrice: 9900,
    days: 365,
    periodLabel: "ทั้งโรงเรียน (365 วัน)",
    features: [
      "รองรับคุณครูทั้งโรงเรียนไม่จำกัดจำนวนท่าน",
      "ตราประจำสถานศึกษาและฟอร์มวิชาการกลาง",
      "ใบเสนอราคาและใบเสร็จทางการสำหรับเบิกงบ",
      "ทีมงานซัพพอร์ตและให้คำปรึกษาระดับ VIP",
    ],
  },
];

interface PromptPayCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFeature?: {
    id: string;
    title: string;
    price: number;
    codeTitle?: string;
  } | null;
  onPurchaseSuccess?: (msg: string, unlockedFeatureId?: string) => void;
}

export function PromptPayCheckoutModal({
  isOpen,
  onClose,
  initialFeature = null,
  onPurchaseSuccess,
}: PromptPayCheckoutModalProps) {
  const subscription = useSubscription();

  // Navigation tab: checkout vs redeem
  const [activeTab, setActiveTab] = useState<"checkout" | "redeem">("checkout");

  // Payment method: promptpay_qr vs credit_card
  const [paymentMethod, setPaymentMethod] = useState<"promptpay_qr" | "credit_card">("promptpay_qr");

  // Purchase mode
  const [purchaseMode, setPurchaseMode] = useState<"plan" | "single">(
    initialFeature ? "single" : "plan"
  );
  const [selectedPlanId, setSelectedPlanId] =
    useState<CheckoutPlanOption["id"]>("pro_lifetime");

  const [merchant, setMerchant] = useState<MerchantPromptPayConfig>(getMerchantConfig);

  // Customer info & Slip states
  const [customerName, setCustomerName] = useState("");
  const [slipDataUrl, setSlipDataUrl] = useState<string | null>(null);
  const [slipFileName, setSlipFileName] = useState<string>("");
  const [slipFileSize, setSlipFileSize] = useState<string>("");
  const [detectedSlipQr, setDetectedSlipQr] = useState<string>("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [verifiedOrder, setVerifiedOrder] = useState<PaymentOrderRecord | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pendingSlip, setPendingSlip] = useState<{ orderId: string; message: string } | null>(null);
  const [isCheckingPending, setIsCheckingPending] = useState(false);

  // QR sub-view: dynamic with exact amount vs custom bank image
  const [qrDisplayMode, setQrDisplayMode] = useState<"dynamic" | "custom">("dynamic");
  const [copiedPromptPay, setCopiedPromptPay] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  // License Key redeem states
  const [redeemInput, setRedeemInput] = useState("");
  const [redeemFeedback, setRedeemFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePlan = useMemo(
    () =>
      CLASS_PLUS_PRICING_PLANS.find((p) => p.id === selectedPlanId) ||
      CLASS_PLUS_PRICING_PLANS[2],
    [selectedPlanId]
  );

  const checkoutAmount =
    purchaseMode === "single" && initialFeature
      ? initialFeature.price
      : activePlan.price;

  const checkoutTitle =
    purchaseMode === "single" && initialFeature
      ? `ฟีเจอร์: ${initialFeature.title}`
      : activePlan.name;

  // Initialize on modal open
  useEffect(() => {
    if (isOpen) {
      const m = getMerchantConfig();
      setMerchant(m);
      setPurchaseMode(initialFeature ? "single" : "plan");
      setVerifiedOrder(null);
      setSlipDataUrl(null);
      setSlipFileName("");
      setSlipFileSize("");
      setDetectedSlipQr("");
      setPaymentError(null);
      setQrDisplayMode("dynamic");
    }
  }, [isOpen, initialFeature, selectedPlanId]);

  // Generate EMVCo standard PromptPay payload with exact amount
  const qrPayload = useMemo(
    () => generatePromptPayPayload(merchant.promptPayId, checkoutAmount),
    [merchant.promptPayId, checkoutAmount]
  );

  const qrMatrix = useMemo(() => generateQrMatrix(qrPayload), [qrPayload]);

  // High-res QR Data URL via qrcode library
  const [qrImageUrl, setQrImageUrl] = useState<string>("");
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 360,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrImageUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrImageUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const orderRef = useMemo(
    () => `CP-${Date.now().toString().slice(-6)}`,
    [selectedPlanId, purchaseMode, isOpen]
  );

  if (!isOpen) return null;

  // Format file size
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  };

  // Upload slip & scan Mini-QR with BarcodeDetector
  const handleSlipUpload = (file?: File | null) => {
    if (!file) return;
    setPaymentError(null);
    setDetectedSlipQr("");

    if (!file.type.startsWith("image/")) {
      setPaymentError("กรุณาอัปโหลดไฟล์รูปภาพสลิปโอนเงิน (.JPG หรือ .PNG) เท่านั้น");
      return;
    }

    if (file.size < 4000) {
      setPaymentError("ไฟล์รูปภาพมีขนาดเล็กผิดปกติ กรุณาใช้รูปสลิปโอนเงินจริงจากแอปธนาคาร");
      return;
    }

    setSlipFileName(file.name);
    setSlipFileSize(formatBytes(file.size));

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        const dataUrl = reader.result;
        setSlipDataUrl(dataUrl);

        try {
          if (typeof window !== "undefined" && "BarcodeDetector" in window) {
            const img = new Image();
            img.src = dataUrl;
            await new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            });
            // @ts-expect-error BarcodeDetector in modern Chromium
            const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
            const barcodes = await detector.detect(img);
            if (barcodes && barcodes.length > 0 && barcodes[0]?.rawValue) {
              setDetectedSlipQr(String(barcodes[0].rawValue));
            }
          }
        } catch {
          // Ignore if unsupported
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearSlip = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSlipDataUrl(null);
    setSlipFileName("");
    setSlipFileSize("");
    setDetectedSlipQr("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Finalize order & unlock features
  const finalizeUnlock = async (
    issuedKey: string,
    customOrderId?: string,
    transRef?: string
  ) => {
    const newOrder: PaymentOrderRecord = {
      orderId: customOrderId || orderRef,
      planId:
        purchaseMode === "single" && initialFeature
          ? initialFeature.id
          : activePlan.id,
      planName: checkoutTitle,
      amount: checkoutAmount,
      customerName: customerName.trim() || "คุณครูผู้ใช้งาน Class+",
      paymentMethod,
      slipDataUrl: slipDataUrl || undefined,
      slipTransRef: transRef,
      createdAt: new Date().toISOString(),
      licenseKey: issuedKey,
      status: "verified",
    };

    savePaymentOrder(newOrder);

    if (purchaseMode === "single" && initialFeature) {
      await redeemPromoCode(issuedKey);
      subscription.refresh();
      onPurchaseSuccess?.(
        `ชำระเงินและปลดล็อก "${initialFeature.title}" สำเร็จ! เข้าใช้งานได้ทันที`,
        initialFeature.id
      );
    } else {
      const res = await redeemPromoCode(issuedKey);
      if (!res.success) {
        setCustomSubscriptionDays(activePlan.days, activePlan.name);
      }
      subscription.refresh();
      onPurchaseSuccess?.(
        `ชำระเงินสำเร็จ! เปิดใช้งาน ${activePlan.name} ให้คุณครูเรียบร้อยแล้ว`
      );
    }

    setIsProcessingPayment(false);
    setVerifiedOrder(newOrder);
    sound.playWin();
    launchConfetti();
  };

  // Verify PromptPay bank slip
  const handleVerifySlipPayment = async () => {
    setPaymentError(null);

    if (!slipDataUrl) {
      setPaymentError(
        "กรุณาแนบรูปสลิปโอนเงินจากแอปธนาคารก่อนกดยืนยัน (ระบบจะสแกนตรวจสอบยอดและเปิดสิทธิ์ให้อัตโนมัติ)"
      );
      sound.playPop();
      return;
    }

    const slipFp = detectedSlipQr
      ? `QR-${detectedSlipQr.slice(-20)}`
      : computeSlipFingerprint(slipDataUrl);
    const usedRefs = getUsedSlipRefs();
    if (usedRefs.includes(slipFp)) {
      setPaymentError(
        "สลิปโอนเงินนี้เคยถูกใช้เปิดสิทธิ์ไปแล้ว กรุณาใช้สลิปการโอนเงินรายการใหม่"
      );
      sound.playPop();
      return;
    }

    setIsProcessingPayment(true);

    try {
      const res = await fetch("/api/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_bank_slip",
          planId: activePlan.id,
          planName: checkoutTitle,
          tierCode: purchaseMode === "single" ? "M30" : activePlan.tierCode,
          featureId: purchaseMode === "single" && initialFeature ? initialFeature.id : undefined,
          amount: checkoutAmount,
          customerName: customerName.trim() || "คุณครูผู้ใช้งาน Class+",
          slipDataUrl,
          slipQrPayload: detectedSlipQr || undefined,
          // 🔐 SlipOK credentials อยู่ที่ Environment Variable ฝั่ง Server เท่านั้น
        }),
      });
      const data = await res.json();

      if (data.ok && data.paid && data.licenseKey) {
        markSlipRefUsed(slipFp);
        if (data.transRef) markSlipRefUsed(data.transRef);
        await finalizeUnlock(data.licenseKey, data.orderId, data.transRef || slipFp);
      } else if (data.ok && data.pendingReview && data.orderId) {
        // ไม่มีระบบตรวจยอดอัตโนมัติ → รอแอดมินอนุมัติ ไม่ปลดล็อกทันที
        markSlipRefUsed(slipFp);
        setIsProcessingPayment(false);
        setPendingSlip({ orderId: data.orderId, message: data.message || "ได้รับสลิปแล้ว รอผู้ดูแลระบบตรวจสอบ" });
      } else {
        setIsProcessingPayment(false);
        setPaymentError(
          data.error ||
            "ไม่สามารถยืนยันสลิปโอนเงินได้ กรุณาตรวจสอบรูปสลิปและยอดโอนอีกครั้ง"
        );
        sound.playPop();
      }
    } catch {
      setIsProcessingPayment(false);
      setPaymentError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบตรวจสอบสลิป กรุณาลองใหม่อีกครั้ง");
    }
  };

  // ตรวจสถานะสลิปที่รอแอดมินอนุมัติ → ได้ License Key เมื่ออนุมัติแล้ว
  const handleCheckPendingSlip = async () => {
    if (!pendingSlip) return;
    setIsCheckingPending(true);
    setPaymentError(null);
    try {
      const res = await fetch("/api/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check_pending_slip", orderId: pendingSlip.orderId }),
      });
      const data = await res.json();
      if (data.ok && data.paid && data.licenseKey) {
        if (data.transRef) markSlipRefUsed(data.transRef);
        setPendingSlip(null);
        await finalizeUnlock(data.licenseKey, data.orderId, data.transRef || data.orderId);
      } else if (data.ok && data.status === "rejected") {
        setPendingSlip(null);
        setPaymentError("ผู้ดูแลระบบไม่อนุมัติสลิปนี้ กรุณาติดต่อผ่าน LINE @classplus");
      } else if (data.ok) {
        setPendingSlip({ ...pendingSlip, message: `ยังรอผู้ดูแลระบบตรวจสอบ (เลขที่ ${pendingSlip.orderId}) ลองกดตรวจสอบอีกครั้งภายหลัง` });
      } else {
        setPaymentError(data.error || "ตรวจสอบสถานะไม่สำเร็จ");
      }
    } catch {
      setPaymentError("เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsCheckingPending(false);
    }
  };

  // Stripe Checkout redirect
  const handleStripeCheckoutRedirect = async () => {
    setPaymentError(null);

    const directLink =
      purchaseMode === "plan"
        ? merchant.stripePaymentLinks?.[activePlan.id]
        : undefined;
    if (directLink && directLink.startsWith("https://")) {
      window.location.href = directLink;
      return;
    }

    setIsProcessingPayment(true);
    try {
      const res = await fetch("/api/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_stripe_checkout",
          planId: activePlan.id,
          planName: checkoutTitle,
          tierCode: purchaseMode === "single" ? "M30" : activePlan.tierCode,
          featureId: purchaseMode === "single" && initialFeature ? initialFeature.id : undefined,
          amount: checkoutAmount,
          customerName: customerName.trim() || "คุณครูผู้ใช้งาน Class+",
          originUrl:
            typeof window !== "undefined" ? window.location.origin : undefined,
        }),
      });
      const data = await res.json();
      if (data.ok && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setIsProcessingPayment(false);
        setPaymentError(
          data.error ||
            "ขณะนี้ระบบตัดบัตรเครดิตกำลังรอเชื่อมต่อ Stripe Gateway คุณครูสามารถเลือกแท็บ 'สแกน QR พร้อมเพย์' เพื่อเปิดใช้งานได้ทันทีครับ"
        );
      }
    } catch {
      setIsProcessingPayment(false);
      setPaymentError("ไม่สามารถเชื่อมต่อระบบ Stripe Gateway ได้ในขณะนี้");
    }
  };

  // Print receipt function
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
        <div style="font-size:12px;color:#64748b;margin-top:4px;">ผู้รับชำระ: ${merchant.accountName}</div>
      </div>
      <div style="text-align:right;">
        <span class="badge">ชำระเงินเรียบร้อยแล้ว (PAID)</span>
        <div style="font-size:18px;font-weight:800;margin-top:8px;">ใบเสร็จรับเงิน / Receipt</div>
        <div style="font-size:12px;color:#64748b;">เลขที่อ้างอิง: ${order.orderId}</div>
        <div style="font-size:12px;color:#64748b;">วันที่: ${dateFormatted}</div>
      </div>
    </div>
    <div style="font-size:14px;margin-bottom:12px;">
      <strong>ผู้ชำระเงิน / ลูกค้า:</strong> ${order.customerName}
    </div>
    <table>
      <thead>
        <tr>
          <th>รายการ (Description)</th>
          <th style="text-align:right;">จำนวนเงิน (THB)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${order.planName}</strong><br/>
            <span style="font-size:12px;color:#64748b;">สิทธิ์การใช้งานระบบ Class+ PRO สำหรับการสอน</span>
          </td>
          <td style="text-align:right;font-weight:700;">฿${order.amount.toLocaleString()}</td>
        </tr>
      </tbody>
    </table>
    <div class="total">ยอดชำระสุทธิ: ฿${order.amount.toLocaleString()}.00 บาท</div>
    <div class="key-box">
      รหัส License Key ประจำคำสั่งซื้อ: ${order.licenseKey}
    </div>
    <div style="margin-top:28px;font-size:12px;color:#64748b;text-align:center;">
      ขอบคุณที่ไว้วางใจใช้งาน Class+ • เอกสารฉบับนี้ออกโดยระบบอิเล็กทรอนิกส์อัตโนมัติ
    </div>
  </div>
  <div class="no-print" style="text-align:center;margin-top:20px;">
    <button onclick="window.print()" style="background:#0f172a;color:#fff;border:none;padding:10px 24px;border-radius:10px;font-weight:700;cursor:pointer;">พิมพ์ใบเสร็จรับเงิน / บันทึกเป็น PDF</button>
  </div>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 md:p-6 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-2 border-slate-900 bg-[#FFFDF9] shadow-[8px_8px_0_#18181b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ─── Premium Header ─── */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 bg-gradient-to-r from-amber-100/90 via-amber-50 to-emerald-50/90 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0">
              <ClassPlusLogoMark size={42} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-base sm:text-xl font-black text-slate-900 truncate">
                  อัปเกรดเป็น Class+ PRO
                </h2>
                <span className="hidden xs:inline-flex items-center gap-1 rounded-full border border-slate-900 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-xs">
                  <Sparkles className="h-2.5 w-2.5 text-amber-950" />
                  VIP ACCESS
                </span>
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold text-white">
                  เปิดสิทธิ์ทันที 24 ชม.
                </span>
              </div>
              <p className="text-[11px] sm:text-xs font-bold text-slate-600 truncate mt-0.5">
                สแกน QR พร้อมเพย์ทุกธนาคาร หรือตัดบัตรเครดิต-เดบิตผ่าน Stripe Thailand
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-2xl border-2 border-slate-900 bg-white text-slate-700 hover:bg-rose-100 hover:text-slate-950 transition cursor-pointer shadow-xs active:translate-y-0.5"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* ─── Top Tabs Switcher (Clean, Modern Pill Bar) ─── */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("checkout")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs font-black transition cursor-pointer ${
                activeTab === "checkout"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>ชำระเงินเปิดสิทธิ์ (QR / บัตร)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("redeem")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs font-black transition cursor-pointer ${
                activeTab === "redeem"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
              <span>มีรหัส Key แล้ว (กรอกโค้ด)</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-3">
            <div className="text-xs font-bold text-slate-500">
              สถานะปัจจุบัน:{" "}
              <span className="font-black text-emerald-700">
                {subscription.isVip
                  ? `${subscription.planName} (คงเหลือ ${subscription.daysRemaining} วัน)`
                  : "Free Plan"}
              </span>
            </div>
          </div>
        </div>

        {/* ─── Body Content ─── */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 lg:p-7">
          {/* ══════════════════════════════════════════════════════════════════
              TAB 1: CHECKOUT (PLAN SELECTION + INSTANT PROMPTPAY / STRIPE)
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "checkout" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* LEFT COLUMN (7 COLS): PLAN CHOOSER & VALUE PROPOSITION */}
              <div className="lg:col-span-7 space-y-4">
                {/* Specific feature banner if redirected from locked tool */}
                {initialFeature && (
                  <div className="rounded-2xl border-2 border-slate-900 bg-amber-50 p-4 shadow-[2px_2px_0_#18181b]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-black uppercase text-amber-800 tracking-wide">
                          ฟีเจอร์ที่คุณเลือก
                        </span>
                        <p className="text-sm font-black text-slate-900">
                          {initialFeature.title} (ราคาปลดล็อกเดี่ยว ฿{initialFeature.price})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPurchaseMode("single")}
                          className={`rounded-xl px-3 py-1.5 text-xs font-black border transition cursor-pointer ${
                            purchaseMode === "single"
                              ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          ซื้อเฉพาะฟีเจอร์นี้
                        </button>
                        <button
                          type="button"
                          onClick={() => setPurchaseMode("plan")}
                          className={`rounded-xl px-3 py-1.5 text-xs font-black border transition cursor-pointer ${
                            purchaseMode === "plan"
                              ? "border-slate-900 bg-emerald-500 text-white shadow-xs"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          เหมาทั้งระบบคุ้มกว่า ★
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Plan Selection Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      เลือกแพ็กเกจสมาชิก Class+ PRO
                    </h3>
                    <p className="text-xs font-medium text-slate-500">
                      ปลดล็อกทุกความสามารถเพื่อการสอนคุณภาพสูง
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-300">
                    ครบ 30 ฟีเจอร์ทันที
                  </span>
                </div>

                {/* 4 Plan Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {CLASS_PLUS_PRICING_PLANS.map((plan) => {
                    const isSelected =
                      purchaseMode === "plan" && selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          setPurchaseMode("plan");
                          setSelectedPlanId(plan.id);
                          setVerifiedOrder(null);
                        }}
                        className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                          isSelected
                            ? plan.popular
                              ? "border-slate-900 bg-gradient-to-br from-amber-50 to-amber-100/60 shadow-[4px_4px_0_#18181b] ring-2 ring-amber-400"
                              : "border-slate-900 bg-amber-50/60 shadow-[4px_4px_0_#18181b]"
                            : "border-slate-200 bg-white hover:border-slate-400 hover:shadow-xs"
                        }`}
                      >
                        <div>
                          {/* Badge & Radio */}
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-lg px-2.5 py-0.5 text-[10px] font-black ${
                                plan.popular
                                  ? "bg-amber-400 text-slate-950 border border-slate-900 shadow-xs"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {plan.badge}
                            </span>
                            <span
                              className={`grid h-5 w-5 place-items-center rounded-full border transition ${
                                isSelected
                                  ? "border-slate-900 bg-emerald-500 text-white"
                                  : "border-slate-300 bg-white text-transparent"
                              }`}
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          </div>

                          {/* Plan Name */}
                          <h4 className="mt-2.5 text-sm font-black text-slate-900">
                            {plan.name}
                          </h4>

                          {/* Price */}
                          <div className="mt-1 flex items-baseline gap-2">
                            <span className="text-2xl font-black text-slate-900">
                              ฿{plan.price.toLocaleString()}
                            </span>
                            <span className="text-xs font-bold text-slate-400 line-through">
                              ฿{plan.originalPrice.toLocaleString()}
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700">
                              / {plan.periodLabel}
                            </span>
                          </div>

                          {/* Features list */}
                          <ul className="mt-3 space-y-1.5 border-t border-slate-200/60 pt-2.5">
                            {plan.features.map((f, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-1.5 text-[11px] font-semibold text-slate-700 leading-snug"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Trust Guarantees Bar */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="flex flex-col items-center">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 mb-0.5" />
                      <span className="text-[11px] font-black text-slate-800">
                        ปลอดภัย 256-Bit SSL
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        เข้ารหัสมาตรฐานสากล
                      </span>
                    </div>
                    <div className="flex flex-col items-center border-x border-slate-200">
                      <Zap className="h-4 w-4 text-amber-500 mb-0.5" />
                      <span className="text-[11px] font-black text-slate-800">
                        เปิดสิทธิ์อัตโนมัติ
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        ใช้งานได้ทันทีหลังชำระ
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <Printer className="h-4 w-4 text-indigo-600 mb-0.5" />
                      <span className="text-[11px] font-black text-slate-800">
                        มีใบเสร็จรับเงิน
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        พิมพ์หรือบันทึก PDF เบิกได้
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN (5 COLS): FOCUSED PAYMENT / STRIPE / SLIP PANEL */}
              <div className="lg:col-span-5">
                {verifiedOrder ? (
                  /* ─── SUCCESS & OFFICIAL DIGITAL RECEIPT VIEW ─── */
                  <div className="rounded-3xl border-2 border-slate-900 bg-emerald-50/95 p-6 shadow-[4px_4px_0_#18181b] space-y-4 animate-in zoom-in-95 duration-200">
                    <div className="flex items-center gap-3">
                      <div className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-slate-900 bg-emerald-400 text-slate-950 shadow-xs">
                        <CheckCircle2 className="h-7 w-7" />
                      </div>
                      <div>
                        <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-black text-white">
                          VERIFIED • ชำระเงินสำเร็จ
                        </span>
                        <h3 className="text-lg font-black text-slate-900 mt-0.5">
                          เปิดสิทธิ์ Class+ PRO เรียบร้อย!
                        </h3>
                      </div>
                    </div>

                    <div className="rounded-2xl border-2 border-emerald-300 bg-white p-4 space-y-2.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-bold">เลขที่คำสั่งซื้อ:</span>
                        <span className="font-mono font-black text-slate-900">
                          {verifiedOrder.orderId}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-bold">แพ็กเกจที่เปิดใช้:</span>
                        <span className="font-black text-slate-900">
                          {verifiedOrder.planName}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-bold">ยอดชำระสุทธิ:</span>
                        <span className="font-black text-emerald-700 text-sm">
                          ฿{verifiedOrder.amount.toLocaleString()}.00 บาท
                        </span>
                      </div>
                      <div className="pt-2.5 border-t border-slate-100 space-y-1">
                        <span className="block text-[11px] font-bold text-slate-600">
                          รหัส License Key ประจำตัวคุณครู (บันทึกเก็บไว้ได้):
                        </span>
                        <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 font-mono text-xs font-black text-slate-900">
                          <span>{verifiedOrder.licenseKey}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(verifiedOrder.licenseKey);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-sans font-bold text-amber-800 hover:text-slate-950 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" /> คัดลอก
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handlePrintReceipt(verifiedOrder)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-white py-3 text-xs font-black text-slate-900 shadow-[2px_2px_0_#18181b] hover:bg-amber-50 transition cursor-pointer"
                      >
                        <Printer className="h-4 w-4" />
                        <span>พิมพ์ใบเสร็จรับเงิน / บันทึก PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full rounded-2xl border-2 border-slate-900 bg-slate-900 py-3.5 text-xs font-black text-white hover:bg-slate-800 transition cursor-pointer shadow-xs active:translate-y-0.5"
                      >
                        เริ่มใช้งาน Class+ PRO ทันที ➔
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ─── ACTIVE PAYMENT PANEL ─── */
                  <div className="rounded-3xl border-2 border-slate-900 bg-white p-5 shadow-[4px_4px_0_#18181b] space-y-4">
                    {/* Payment Method Switcher */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod("promptpay_qr");
                          setPaymentError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                          paymentMethod === "promptpay_qr"
                            ? "bg-white text-slate-900 shadow-xs border border-slate-300"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <QrCode className="h-4 w-4 text-emerald-600" />
                        <span>สแกน QR พร้อมเพย์</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod("credit_card");
                          setPaymentError(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                          paymentMethod === "credit_card"
                            ? "bg-white text-slate-900 shadow-xs border border-slate-300"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <CreditCard className="h-4 w-4 text-indigo-600" />
                        <span>บัตรเครดิต / Stripe</span>
                      </button>
                    </div>

                    {/* ──── METHOD 1: PROMPTPAY QR + BANK SLIP VERIFICATION ──── */}
                    {paymentMethod === "promptpay_qr" && (
                      <div className="space-y-4">
                        {/* Thai QR Frame Card */}
                        <div className="overflow-hidden rounded-2xl border-2 border-slate-900 bg-[#FFFDF9] shadow-xs">
                          {/* Official Thai QR Navy Header */}
                          <div className="bg-[#0B2545] px-3.5 py-2 text-white flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-sans font-black tracking-wider text-[11px] sm:text-xs truncate">
                                THAI QR PAYMENT
                              </span>
                              <span className="rounded bg-emerald-400 text-slate-950 text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 shrink-0">
                                PROMPTPAY
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-slate-200 shrink-0">
                              ทุกธนาคาร
                            </span>
                          </div>

                          {/* QR Sub-switcher (only if custom merchant QR image is provided) */}
                          {merchant.customQrImageUrl && (
                            <div className="flex border-b border-slate-200 bg-slate-50 p-1 text-xs font-bold">
                              <button
                                type="button"
                                onClick={() => setQrDisplayMode("dynamic")}
                                className={`flex-1 py-1 text-center rounded-lg transition cursor-pointer ${
                                  qrDisplayMode === "dynamic"
                                    ? "bg-white text-slate-900 font-black shadow-xs"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                ⚡ QR ระบุยอด (฿{checkoutAmount.toLocaleString()})
                              </button>
                              <button
                                type="button"
                                onClick={() => setQrDisplayMode("custom")}
                                className={`flex-1 py-1 text-center rounded-lg transition cursor-pointer ${
                                  qrDisplayMode === "custom"
                                    ? "bg-white text-slate-900 font-black shadow-xs"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                📱 QR บัญชีธนาคาร
                              </button>
                            </div>
                          )}

                          {/* QR Code Presentation */}
                          <div className="p-3.5 flex flex-col items-center bg-white">
                            <div className="p-1.5 rounded-xl border-2 border-slate-900 bg-white shadow-xs">
                              {qrDisplayMode === "custom" && merchant.customQrImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={merchant.customQrImageUrl}
                                  alt="QR บัญชีธนาคาร"
                                  className="h-32 w-32 object-contain"
                                />
                              ) : qrImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={qrImageUrl}
                                  alt="Thai QR PromptPay"
                                  className="h-32 w-32"
                                  style={{ imageRendering: "pixelated" }}
                                />
                              ) : (
                                <svg
                                  viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                                  className="h-32 w-32"
                                  shapeRendering="crispEdges"
                                >
                                  <rect
                                    width={qrMatrix.length + 4}
                                    height={qrMatrix.length + 4}
                                    fill="#FFFFFF"
                                  />
                                  {qrMatrix.map((row, rIdx) =>
                                    row.map((cell, cIdx) =>
                                      cell ? (
                                        <rect
                                          key={`${rIdx}-${cIdx}`}
                                          x={cIdx + 2}
                                          y={rIdx + 2}
                                          width={1}
                                          height={1}
                                          fill="#0F172A"
                                        />
                                      ) : null
                                    )
                                  )}
                                </svg>
                              )}
                            </div>

                            {/* Amount & 1-Click Copy */}
                            <div className="mt-2 text-center space-y-0.5 w-full">
                              <div className="flex items-center justify-center gap-2">
                                <span className="text-xl font-black text-emerald-700">
                                  ฿{checkoutAmount.toLocaleString()}.00 บาท
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(checkoutAmount.toFixed(2));
                                    setCopiedAmount(true);
                                    setTimeout(() => setCopiedAmount(false), 2000);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[10px] font-black text-emerald-800 border border-emerald-300 transition cursor-pointer active:scale-95"
                                  title="คัดลอกยอดเงิน"
                                >
                                  {copiedAmount ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>คัดลอกแล้ว</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3 text-emerald-600" />
                                      <span>คัดลอกยอด</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Account Details inline */}
                              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] text-slate-700 pt-0.5">
                                <span className="font-extrabold text-slate-900 flex items-center gap-1">
                                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{merchant.accountName}</span>
                                </span>
                                <span className="text-slate-300">•</span>
                                <div className="flex items-center gap-1 font-mono font-bold text-slate-600">
                                  <span>{formatPromptPayDisplay(merchant.promptPayId)}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(
                                        merchant.promptPayId.replace(/\D/g, "")
                                      );
                                      setCopiedPromptPay(true);
                                      setTimeout(() => setCopiedPromptPay(false), 2000);
                                    }}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[9px] font-bold text-slate-700 transition cursor-pointer"
                                  >
                                    {copiedPromptPay ? (
                                      <span className="text-emerald-700 font-sans">คัดลอกแล้ว</span>
                                    ) : (
                                      <>
                                        <Copy className="w-2.5 h-2.5 text-slate-500" />
                                        <span className="font-sans">คัดลอก</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Customer Name Input */}
                        <div>
                          <label className="block text-[11px] font-black text-slate-700 mb-1">
                            ชื่อคุณครู / สถานศึกษา (สำหรับระบุในใบเสร็จรับเงิน)
                          </label>
                          <input
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="เช่น ครูสมชาย ใจดี โรงเรียน..."
                            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white transition"
                          />
                        </div>

                        {/* Modern Slip Upload Dropzone */}
                        <div>
                          <label className="block text-[11px] font-black text-slate-700 mb-1">
                            แนบสลิปโอนเงิน (ระบบตรวจสลิปอัตโนมัติ) *
                          </label>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleSlipUpload(e.target.files?.[0])}
                          />

                          {slipDataUrl ? (
                            /* Slip Attached Preview Card */
                            <div className="flex items-center justify-between rounded-2xl border-2 border-emerald-500 bg-emerald-50/80 p-2.5 shadow-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={slipDataUrl}
                                  alt="พรีวิวสลิป"
                                  className="h-10 w-10 rounded-lg object-cover border border-emerald-400 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <FileCheck2 className="h-4 w-4 text-emerald-700 shrink-0" />
                                    <span className="text-xs font-black text-slate-900 truncate">
                                      {slipFileName || "สลิปโอนเงิน.jpg"}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 mt-0.5">
                                    <span>{slipFileSize}</span>
                                    <span>•</span>
                                    <span className="text-emerald-700">
                                      {detectedSlipQr
                                        ? "ตรวจพบ Mini-QR ธนาคาร ✓"
                                        : "พร้อมตรวจสอบสลิป"}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => fileInputRef.current?.click()}
                                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                                >
                                  เปลี่ยนรูป
                                </button>
                                <button
                                  type="button"
                                  onClick={handleClearSlip}
                                  className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-700 transition cursor-pointer"
                                  title="ลบสลิป"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* Empty Upload Dropzone */
                            <div
                              onClick={() => fileInputRef.current?.click()}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleSlipUpload(e.dataTransfer.files?.[0]);
                              }}
                              className="group flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-2.5 text-center hover:border-slate-900 hover:bg-amber-50/50 transition cursor-pointer"
                            >
                              <div className="grid h-8 w-8 place-items-center rounded-xl bg-white border border-slate-200 group-hover:scale-105 transition shadow-xs shrink-0">
                                <Upload className="h-4 w-4 text-slate-700" />
                              </div>
                              <div className="text-left">
                                <p className="text-xs font-black text-slate-800">
                                  คลิกแนบรูปสลิป หรือลากไฟล์มาวางที่นี่
                                </p>
                                <p className="text-[10px] font-semibold text-slate-500">
                                  รองรับรูปสลิปจากทุกแอปธนาคาร (.JPG, .PNG)
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Error Message */}
                        {paymentError && (
                          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800 animate-in fade-in duration-150">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                            <span>{paymentError}</span>
                          </div>
                        )}

                        {/* สลิปรอแอดมินตรวจ (ระบบไม่ได้ตั้งค่า SlipOK) */}
                        {pendingSlip && (
                          <div className="space-y-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900" role="status">
                            <p>{pendingSlip.message}</p>
                            <button
                              type="button"
                              onClick={() => void handleCheckPendingSlip()}
                              disabled={isCheckingPending}
                              className="w-full min-h-[44px] rounded-lg bg-white border border-amber-300 px-3 py-2 font-black text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                            >
                              {isCheckingPending ? "กำลังตรวจสอบ..." : `ตรวจสอบสถานะคำสั่งซื้อ ${pendingSlip.orderId}`}
                            </button>
                          </div>
                        )}

                        {/* Submit Button */}
                        <button
                          type="button"
                          onClick={handleVerifySlipPayment}
                          disabled={isProcessingPayment}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-emerald-400 py-3.5 text-sm font-black text-slate-950 shadow-[3px_3px_0_#18181b] hover:bg-emerald-300 transition active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isProcessingPayment ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              <span>กำลังตรวจสอบสลิปและเปิดสิทธิ์ PRO...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="h-4 w-4" />
                              <span>
                                ยืนยันสลิป & เปิดใช้งานทันที (฿
                                {checkoutAmount.toLocaleString()})
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* ──── METHOD 2: STRIPE THAILAND GATEWAY (CARD / AUTOMATED) ──── */}
                    {paymentMethod === "credit_card" && (
                      <div className="space-y-4">
                        {/* Stripe Brand Card */}
                        <div className="rounded-2xl border-2 border-slate-900 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-4 text-white shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300">
                              STRIPE THAILAND SECURE GATEWAY
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-black">
                                VISA
                              </span>
                              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-black">
                                MASTERCARD
                              </span>
                              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-black">
                                JCB
                              </span>
                            </div>
                          </div>

                          <div className="flex items-baseline justify-between pt-1">
                            <div>
                              <p className="text-xs font-bold text-slate-300">
                                {checkoutTitle}
                              </p>
                              <p className="text-[11px] text-indigo-200 mt-0.5">
                                ตัดบัตรเครดิต/เดบิต ปลอดภัยมาตรฐานสากล
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] text-slate-400">ยอดชำระสุทธิ</p>
                              <p className="text-2xl font-black text-emerald-400">
                                ฿{checkoutAmount.toLocaleString()}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Security notice */}
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs text-slate-600">
                          <div className="flex items-start gap-2">
                            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>ความปลอดภัยสูงสุด (PCI-DSS & 3D Secure):</strong>{" "}
                              ระบบจะนำท่านไปยังหน้าชำระเงินที่ปลอดภัยของ Stripe Thailand เมื่อตัดบัตรสำเร็จ สิทธิ์ Class+ PRO จะถูกเปิดให้อัตโนมัติทันที
                            </span>
                          </div>
                        </div>

                        {/* Customer Name */}
                        <div>
                          <label className="block text-[11px] font-black text-slate-700 mb-1">
                            ชื่อคุณครู / สถานศึกษา (สำหรับระบุในใบเสร็จรับเงิน)
                          </label>
                          <input
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="เช่น ครูสมศรี โรงเรียน..."
                            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                          />
                        </div>

                        {paymentError && (
                          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                            <span>{paymentError}</span>
                          </div>
                        )}

                        {/* Stripe Action Button */}
                        <button
                          type="button"
                          onClick={handleStripeCheckoutRedirect}
                          disabled={isProcessingPayment}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-indigo-600 py-3.5 text-sm font-black text-white shadow-[3px_3px_0_#18181b] hover:bg-indigo-500 transition active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isProcessingPayment ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              <span>กำลังเปิดหน้าชำระเงิน Stripe Thailand...</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-4 w-4" />
                              <span>
                                ดำเนินการชำระเงินผ่าน Stripe (฿
                                {checkoutAmount.toLocaleString()})
                              </span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB 2: REDEEM LICENSE KEY
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "redeem" && (
            <div className="mx-auto max-w-xl space-y-5 py-4">
              <div className="rounded-3xl border-2 border-slate-900 bg-white p-6 shadow-[4px_4px_0_#18181b] space-y-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-slate-900 bg-amber-400 text-slate-950 shadow-xs">
                    <KeyRound className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      กรอกรหัส License Key เพื่อเปิดสิทธิ์
                    </h3>
                    <p className="text-xs font-medium text-slate-500">
                      นำรหัส (`CP-LIFE-XXXX-XXXX`) ที่ได้รับจากใบเสร็จรับเงินมากรอกเพื่อเปิดใช้งาน
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={redeemInput}
                    onChange={(e) => {
                      setRedeemInput(e.target.value.toUpperCase());
                      setRedeemFeedback(null);
                    }}
                    placeholder="เช่น CP-LIFE-XXXX-XXXX"
                    className="flex-1 rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-3 font-mono text-sm font-black uppercase text-slate-900 outline-none focus:border-slate-900 focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await redeemPromoCode(redeemInput);
                      if (res.success) {
                        sound.playWin();
                        launchConfetti();
                        subscription.refresh();
                        setRedeemFeedback({ type: "success", text: res.message });
                        setRedeemInput("");
                        onPurchaseSuccess?.(res.message);
                      } else {
                        sound.playPop();
                        setRedeemFeedback({ type: "error", text: res.message });
                      }
                    }}
                    className="rounded-2xl border-2 border-slate-900 bg-emerald-400 px-6 py-3 text-xs font-black text-slate-950 shadow-[2px_2px_0_#18181b] hover:bg-emerald-300 transition cursor-pointer active:translate-y-0.5"
                  >
                    ปลดล็อกสิทธิ์ทันที
                  </button>
                </div>

                {redeemFeedback && (
                  <div
                    className={`rounded-2xl border p-3.5 text-xs font-bold flex items-center gap-2 ${
                      redeemFeedback.type === "success"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-rose-300 bg-rose-50 text-rose-800"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{redeemFeedback.text}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ─── Modal Footer (Discreet Admin Link + Security Info) ─── */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-6 py-2.5 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Class+ EdTech Platform • ระบบชำระเงินปลอดภัยและคุ้มครองข้อมูลคุณครู</span>
          </div>

          <Link
            href="/dashboard/admin/payments"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-slate-800 transition"
            title="สำหรับผู้ดูแลระบบ (ต้องใช้รหัสผ่าน)"
          >
            <Lock className="h-3 w-3" />
            <span>จัดการระบบรับเงิน</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
