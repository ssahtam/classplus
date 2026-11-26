"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Crown,
  X,
  CheckCircle2,
  Building2,
  CreditCard,
  QrCode,
  Copy,
  Check,
  Printer,
  Sparkles,
  ArrowRight,
  Upload,
  ShieldCheck,
  FileText,
  UserCheck,
  Phone,
  Mail,
  Award,
  ChevronRight,
  MapPin,
  Clock,
} from "lucide-react";
import QRCode from "qrcode";
import {
  type SchoolAdminProfile,
  getStoredSchoolAdminProfile,
  saveStoredSchoolAdminProfile,
  DEFAULT_SCHOOL_ADMIN_PROFILE,
} from "@/lib/school-admin-data";
import {
  generatePromptPayPayload,
  getMerchantConfig,
  savePaymentOrder,
} from "@/lib/promptpay-qr";
import { requestLicenseKey } from "@/lib/license-client";
import {
  STORAGE_SUBSCRIPTION_KEY,
  STORAGE_VIP_UNLOCK_KEY,
  SUBSCRIPTION_EVENT_NAME,
  type SubscriptionPlanId,
} from "@/lib/subscription";
import { getStoredTeacherProfile } from "@/lib/teacher-profile";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { useRouter } from "next/navigation";

interface SchoolAdminRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SchoolAdminRegistrationModal: React.FC<SchoolAdminRegistrationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form Fields
  const [schoolName, setSchoolName] = useState("");
  const [affiliation, setAffiliation] = useState("โรงเรียนประถมศึกษา");
  const [educationalServiceArea, setEducationalServiceArea] = useState("");
  const [province, setProvince] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPosition, setAdminPosition] = useState("ผู้อำนวยการสถานศึกษา");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [approxTeachers, setApproxTeachers] = useState(18);

  // Payment state
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedLicense, setCopiedLicense] = useState(false);
  const [slipPreview, setSlipPreview] = useState<string | null>(null);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [generatedLicenseKey, setGeneratedLicenseKey] = useState("SCH-2026-9901-8842");
  const [activePaymentSubTab, setActivePaymentSubTab] = useState<"qr" | "quotation">("qr");

  const merchantConfig = getMerchantConfig();
  const promptPayNumber = merchantConfig.promptPayId || "0960658431";
  const promptPayName = merchantConfig.accountName || "นาย สหัสวรรษ สาธรรม";

  // Pre-fill from existing teacher profile or stored school admin profile
  useEffect(() => {
    if (isOpen) {
      const storedAdmin = getStoredSchoolAdminProfile();
      const teacherProfile = getStoredTeacherProfile();

      if (storedAdmin?.isRegistered) {
        setSchoolName(storedAdmin.schoolName);
        setAffiliation(storedAdmin.affiliation);
        setEducationalServiceArea(storedAdmin.educationalServiceArea);
        setProvince(storedAdmin.province);
        setAdminName(storedAdmin.adminName);
        setAdminPosition(storedAdmin.adminPosition);
        setPhoneNumber(storedAdmin.phoneNumber);
        setEmail(storedAdmin.email);
        setApproxTeachers(storedAdmin.approxTeachers || 18);
        setGeneratedLicenseKey(storedAdmin.licenseKey || "SCH-2026-9901-8842");
        setStep(3); // Already registered -> show status & button to console
      } else {
        setSchoolName(teacherProfile.schoolName || "โรงเรียนอนุบาลวัดสระแก้ว");
        setAffiliation(teacherProfile.affiliation || "โรงเรียนประถมศึกษา");
        setEducationalServiceArea(
          teacherProfile.educationalServiceArea || "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาสระแก้ว เขต ๑"
        );
        setProvince(teacherProfile.province || "สระแก้ว");
        setAdminName(
          teacherProfile.directorName || teacherProfile.fullName || "ดร. สมเกียรติ ยิ่งยืน"
        );
        setAdminPosition("ผู้อำนวยการสถานศึกษา");
        setPhoneNumber(teacherProfile.phoneNumber || "081-234-5678");
        setEmail(teacherProfile.email || "school-admin@teacherhub.in.th");
        setApproxTeachers(18);
        setStep(1);
      }
    }
  }, [isOpen]);

  // Generate real PromptPay QR for 99.00 THB
  useEffect(() => {
    if (step === 2) {
      try {
        const payload = generatePromptPayPayload(promptPayNumber, 99.0);
        QRCode.toDataURL(payload, {
          width: 300,
          margin: 1.5,
          color: {
            dark: "#0f172a",
            light: "#ffffff",
          },
        }).then((url) => setQrDataUrl(url));
      } catch (err) {
        console.error("Failed to generate QR:", err);
      }
    }
  }, [step, promptPayNumber]);

  if (!isOpen) return null;

  const handleCopyPhone = () => {
    navigator.clipboard.writeText(promptPayNumber);
    setCopiedPhone(true);
    sound?.playTick?.();
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleCopyLicense = () => {
    navigator.clipboard.writeText(generatedLicenseKey);
    setCopiedLicense(true);
    sound?.playTick?.();
    setTimeout(() => setCopiedLicense(false), 2000);
  };

  const handleSlipUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setSlipPreview(reader.result as string);
        sound?.playPop?.();
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConfirmAndActivate = async () => {
    setIsVerifyingPayment(true);
    setPaymentError(null);
    sound?.playPop?.();

    // 🔐 ขอรหัส License Key จาก Server (Checksum Secret อยู่ฝั่ง Server เท่านั้น)
    const issued = await requestLicenseKey("SCH365");
    if (!issued.key) {
      setPaymentError(
        issued.error ||
          "ไม่สามารถออก License Key สำหรับบัญชีสถานศึกษาได้ กรุณาลองใหม่อีกครั้ง"
      );
      setIsVerifyingPayment(false);
      sound?.playPop?.();
      return;
    }

    const licenseKey = issued.key;
    setGeneratedLicenseKey(licenseKey);

    const expiryDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Save School Admin Profile
    const adminData: SchoolAdminProfile = {
      isRegistered: true,
      schoolName: schoolName.trim(),
      affiliation,
      educationalServiceArea: educationalServiceArea.trim(),
      province: province.trim(),
      adminName: adminName.trim(),
      adminPosition,
      phoneNumber: phoneNumber.trim(),
      email: email.trim(),
      approxTeachers,
      licenseKey,
      registeredAt: new Date().toISOString(),
      expiresAt: expiryDate,
      planName: "Class+ School Admin (99 บ./ปี)",
      amountPaid: 99,
      paymentMethod: "promptpay_qr",
      slipImage: slipPreview || undefined,
    };
    saveStoredSchoolAdminProfile(adminData);

    // 2. Activate Subscription
    const subData = {
      planId: "school_license" as SubscriptionPlanId,
      planName: `Class+ School Admin — ${schoolName} (สิทธิ์แอดมินสถานศึกษา)`,
      activatedAt: new Date().toISOString(),
      expiresAt: expiryDate,
      redeemedCode: licenseKey,
      redeemedHistory: [licenseKey],
    };
    localStorage.setItem(STORAGE_SUBSCRIPTION_KEY, JSON.stringify(subData));
    localStorage.setItem(STORAGE_VIP_UNLOCK_KEY, "true");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EVENT_NAME, { detail: subData }));
    }

    // 3. Record order
    savePaymentOrder({
      orderId: `SCH-${Date.now()}`,
      planId: "school_license",
      planName: `Class+ School Admin — ${schoolName}`,
      amount: 99,
      customerName: `${adminName} (${schoolName})`,
      paymentMethod: "promptpay_qr",
      slipDataUrl: slipPreview || undefined,
      createdAt: new Date().toISOString(),
      licenseKey,
      status: "verified",
    });

    setIsVerifyingPayment(false);
    setStep(3);
    sound?.playWin?.();
    launchConfetti();
    onSuccess?.();
  };

  const handleGoToConsole = () => {
    onClose();
    router.push("/dashboard/school-admin");
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-md animate-fade-in select-none">
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 15 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl border-2 border-amber-300 flex flex-col max-h-[92vh] overflow-hidden"
      >
        {/* ═══════════════════════════════════════════════════
            TOP HEADER
            ═══════════════════════════════════════════════════ */}
        <div className="flex items-center justify-between border-b border-amber-100 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-4 sm:px-6 text-white shadow-xs">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 backdrop-blur-sm text-2xl shadow-xs">
              👑
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  สมัครบัญชีแอดมินโรงเรียน (99 บ./ปี)
                </h2>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-100">
                  School Admin
                </span>
              </div>
              <p className="text-xs font-semibold text-amber-100/90">
                ยกระดับสถานศึกษาด้วยระบบรวม ปพ.5 จัดการสิทธิ์ครู และแดชบอร์ดบริหารครบวงจร
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ═══════════════════════════════════════════════════
            STEP BREADCRUMBS
            ═══════════════════════════════════════════════════ */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-2.5 text-xs font-bold">
          <div
            className={`flex items-center gap-2 ${
              step === 1 ? "text-amber-800 font-black" : "text-slate-400"
            }`}
          >
            <span
              className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                step === 1 ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-600"
              }`}
            >
              1
            </span>
            <span>ข้อมูลสถานศึกษา</span>
          </div>

          <div className="h-0.5 w-8 bg-slate-200" />

          <div
            className={`flex items-center gap-2 ${
              step === 2 ? "text-amber-800 font-black" : "text-slate-400"
            }`}
          >
            <span
              className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                step === 2 ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-600"
              }`}
            >
              2
            </span>
            <span>ชำระ 99 บ. (พร้อมเพย์/ใบเสร็จ)</span>
          </div>

          <div className="h-0.5 w-8 bg-slate-200" />

          <div
            className={`flex items-center gap-2 ${
              step === 3 ? "text-emerald-700 font-black" : "text-slate-400"
            }`}
          >
            <span
              className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                step === 3 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"
              }`}
            >
              3
            </span>
            <span>เปิดใช้งาน & คอนโซล</span>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════
            BODY STEPS
            ═══════════════════════════════════════════════════ */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 text-xs">
          {/* ─────────────────────────────────────────────────
              STEP 1: SCHOOL & ADMIN INFO
              ───────────────────────────────────────────────── */}
          {step === 1 && (
            <motion.form
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                setStep(2);
                sound?.playPop?.();
              }}
              className="space-y-4"
            >
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1">
                <h4 className="font-black text-amber-950 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-amber-600" />
                  <span>โปรดกรอกข้อมูลสถานศึกษาและผู้ดูแลระบบกลาง</span>
                </h4>
                <p className="text-slate-600 font-medium">
                  ข้อมูลนี้จะใช้สำหรับออกใบเสร็จรับเงินทางราชการ และสร้างลิงก์เชิญครูในโรงเรียน
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* School Name */}
                <div className="sm:col-span-2">
                  <label className="block font-black text-slate-800 mb-1">
                    ชื่อโรงเรียน / สถานศึกษา <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="เช่น โรงเรียนอนุบาลวัดสระแก้ว"
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Affiliation */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">สังกัดสถานศึกษา</label>
                  <select
                    value={affiliation}
                    onChange={(e) => setAffiliation(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  >
                    <option value="โรงเรียนประถมศึกษา">โรงเรียนประถมศึกษา</option>
                    <option value="โรงเรียนมัธยมศึกษา">โรงเรียนมัธยมศึกษา</option>
                    <option value="สช. (โรงเรียนเอกชน)">สช. (โรงเรียนเอกชน)</option>
                    <option value="อปท. (เทศบาล / อบจ.)">อปท. (เทศบาล / อบจ.)</option>
                    <option value="กทม. / พัทยา">กทม. / เมืองพัทยา</option>
                    <option value="สถาบันกวดวิชา / นานาชาติ">สถาบันกวดวิชา / นานาชาติ</option>
                  </select>
                </div>

                {/* Province & Area */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">
                    เขตพื้นที่การศึกษา / จังหวัด <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={educationalServiceArea}
                    onChange={(e) => setEducationalServiceArea(e.target.value)}
                    placeholder="เช่น สพป. สระแก้ว เขต ๑"
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Admin Full Name */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">
                    ชื่อ-นามสกุล ผู้ดูแลระบบ / ผอ. <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="เช่น ดร. สมเกียรติ ยิ่งยืน"
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Position */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">ตำแหน่งในสถานศึกษา</label>
                  <select
                    value={adminPosition}
                    onChange={(e) => setAdminPosition(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  >
                    <option value="ผู้อำนวยการสถานศึกษา">ผู้อำนวยการสถานศึกษา</option>
                    <option value="รองผู้อำนวยการฝ่ายวิชาการ">รองผู้อำนวยการฝ่ายวิชาการ</option>
                    <option value="หัวหน้าฝ่ายวิชาการ">หัวหน้าฝ่ายวิชาการ</option>
                    <option value="ครูผู้ดูแลระบบสารสนเทศ (ICT)">ครูผู้ดูแลระบบสารสนเทศ (ICT)</option>
                    <option value="เจ้าหน้าที่ธุรการสถานศึกษา">เจ้าหน้าที่ธุรการสถานศึกษา</option>
                  </select>
                </div>

                {/* Phone */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">
                    เบอร์โทรศัพท์สำหรับติดต่อ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="เช่น 081-234-5678"
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block font-black text-slate-800 mb-1">
                    อีเมลสำหรับรับสิทธิ์และใบเสร็จ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="เช่น school-admin@wat-sakaeo.ac.th"
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-bold text-slate-900 shadow-2xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Approx Teachers */}
                <div className="sm:col-span-2">
                  <label className="block font-black text-slate-800 mb-1">
                    จำนวนครูและบุคลากรในโรงเรียน (โดยประมาณ)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: "1 - 10 คน", val: 10 },
                      { label: "11 - 25 คน", val: 18 },
                      { label: "26 - 50 คน", val: 35 },
                      { label: "50+ คนขึ้นไป", val: 65 },
                    ].map((item) => (
                      <button
                        key={item.val}
                        type="button"
                        onClick={() => setApproxTeachers(item.val)}
                        className={`rounded-xl py-2 px-1 text-center font-black transition cursor-pointer border ${
                          approxTeachers === item.val
                            ? "bg-amber-400 border-amber-500 text-amber-950 shadow-xs"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Next Button */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-2.5 text-xs font-black text-white shadow-soft shadow-amber-500/25 transition hover:brightness-105 active:scale-95 cursor-pointer"
                >
                  <span>ขั้นตอนถัดไป: ชำระ 99 บ.</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.form>
          )}

          {/* ─────────────────────────────────────────────────
              STEP 2: PAYMENT & QUOTATION (REAL PROMPTPAY 99.-)
              ───────────────────────────────────────────────── */}
          {step === 2 && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              {/* Summary Banner */}
              <div className="flex flex-wrap items-center justify-between rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-4 text-white shadow-soft">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-200">
                    แพ็กเกจประจำสถานศึกษา
                  </span>
                  <h3 className="text-base font-black text-white">
                    Class+ School Admin License (1 ปีเต็ม)
                  </h3>
                  <p className="text-xs text-amber-100 mt-0.5">
                    สำหรับ: {schoolName} ({affiliation})
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-amber-200 line-through">ปกติ 1,990 บาท</div>
                  <div className="text-2xl font-black text-white">฿99.00</div>
                  <div className="text-[10px] font-bold text-amber-100">เฉลี่ยวันละ 27 สตางค์</div>
                </div>
              </div>

              {/* Subtabs: PromptPay QR vs Quotation */}
              <div className="flex items-center rounded-2xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setActivePaymentSubTab("qr")}
                  className={`flex-1 py-1.5 rounded-xl font-black text-xs transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    activePaymentSubTab === "qr"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5 text-amber-600" />
                  <span>สแกนจ่ายพร้อมเพย์ QR Code (99 บ.)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePaymentSubTab("quotation")}
                  className={`flex-1 py-1.5 rounded-xl font-black text-xs transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    activePaymentSubTab === "quotation"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5 text-blue-600" />
                  <span>ใบเสนอราคา / ใบเสร็จเบิกงบราชการ</span>
                </button>
              </div>

              {activePaymentSubTab === "qr" ? (
                /* QR Code Tab */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  {/* Left: QR Card */}
                  <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-slate-200 bg-white p-4 text-center shadow-xs">
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="font-black text-xs text-slate-800">
                        Thai QR Payment / PromptPay
                      </span>
                    </div>

                    {qrDataUrl ? (
                      <div className="relative rounded-2xl border border-slate-200 p-2 bg-white shadow-2xs">
                        <img
                          src={qrDataUrl}
                          alt="PromptPay QR Code 99 THB"
                          className="h-44 w-44 object-contain rounded-xl"
                        />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="h-8 w-8 rounded-full bg-amber-400 text-amber-950 font-black text-xs flex items-center justify-center shadow-xs">
                            👑
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="h-44 w-44 bg-slate-100 animate-pulse rounded-2xl flex items-center justify-center text-slate-400">
                        กำลังสร้าง QR...
                      </div>
                    )}

                    <div className="mt-2 text-center">
                      <p className="font-black text-sm text-slate-900">ยอดชำระ: 99.00 บาท</p>
                      <p className="text-[11px] font-semibold text-slate-500">{promptPayName}</p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                    >
                      {copiedPhone ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>คัดลอกเบอร์พร้อมเพย์แล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>คัดลอกเบอร์: {promptPayNumber}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Right: Slip Attachment & Guarantee */}
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                      <label className="block font-black text-slate-800">
                        แนบหลักฐานสลิปโอนเงิน (ไม่บังคับ):
                      </label>
                      <div className="relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-3 hover:border-amber-400 transition cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSlipUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        {slipPreview ? (
                          <div className="flex items-center gap-2 text-emerald-700 font-bold">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>แนบสลิปเรียบร้อยแล้ว</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-500">
                            <Upload className="h-4 w-4 text-slate-400" />
                            <span className="font-bold text-[11px]">คลิกเพื่อแนบสลิปธนาคาร</span>
                            <span className="text-[9px] text-slate-400">
                              (หรือกดยืนยันเพื่อเปิดใช้งานทันที)
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 font-black text-emerald-900">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        <span>การรับประกันและการสนับสนุน</span>
                      </div>
                      <p className="text-[11px] text-emerald-800 leading-relaxed font-semibold">
                        • ใช้งานได้ทันทีหลังกดยืนยันชำระเงิน
                        <br />
                        • ออกใบเสร็จรับเงินทางราชการส่งตรงถึงอีเมลสถานศึกษา
                        <br />• ปลดล็อกครบทุกฟังก์ชันแอดมิน 365 วันเต็ม
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* Quotation & Receipt Preview Tab */
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-slate-800">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <h4 className="font-black text-sm">ใบเสนอราคา / ประมาณการค่าใช้จ่าย</h4>
                      <p className="text-[10px] text-slate-500">
                        เลขที่เอกสาร: QT-2026-9901 · สำหรับเสนอผู้อำนวยการอนุมัติเบิกงบ
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold hover:bg-slate-100"
                    >
                      <Printer className="h-3 w-3" />
                      <span>พิมพ์ใบเสนอราคา</span>
                    </button>
                  </div>

                  <div className="space-y-1.5 text-[11px] font-semibold text-slate-600">
                    <p>
                      <strong>เรียน:</strong> ผู้อำนวยการ{schoolName}
                    </p>
                    <p>
                      <strong>รายการ:</strong> ค่าสิทธิ์การใช้งานระบบสารสนเทศบริหารสถานศึกษาและรวม
                      ปพ.5 (Class+ School Admin License) 1 ปีการศึกษา
                    </p>
                    <p>
                      <strong>จำนวนเงินทั้งสิ้น:</strong> ๙๙.๐๐ บาท (เก้าสิบเก้าบาทถ้วน)
                    </p>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              {paymentError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
                  {paymentError}
                </p>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  ← ย้อนกลับ
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAndActivate}
                  disabled={isVerifyingPayment}
                  className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-7 py-3 text-xs font-black text-white shadow-soft shadow-emerald-500/25 transition hover:brightness-105 active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {isVerifyingPayment ? (
                    <span>กำลังเปิดใช้งานสิทธิ์แอดมิน...</span>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>ยืนยันการชำระเงิน & เปิดสิทธิ์แอดมินทันที</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* ─────────────────────────────────────────────────
              STEP 3: ACTIVATION SUCCESS & VIP PASS
              ───────────────────────────────────────────────── */}
          {step === 3 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-5 text-center py-2"
            >
              {/* VIP Golden Card */}
              <div className="relative mx-auto w-full max-w-md rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 via-orange-400 to-amber-500 p-6 text-slate-950 shadow-xl overflow-hidden">
                <div className="absolute top-0 right-0 -mr-6 -mt-6 h-28 w-28 rounded-full bg-white/20 blur-xl pointer-events-none" />

                <div className="flex items-center justify-between border-b border-amber-500/30 pb-3">
                  <div className="flex items-center gap-2 text-left">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-base shadow-xs">
                      👑
                    </span>
                    <div>
                      <h4 className="font-black text-sm text-slate-900 leading-tight">
                        Class+ School License
                      </h4>
                      <p className="text-[10px] font-bold text-amber-950/80">
                        สิทธิ์แอดมินสถานศึกษา (เปิดใช้งานแล้ว)
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[10px] font-black shadow-2xs">
                    ACTIVE 365 DAYS
                  </span>
                </div>

                <div className="my-4 text-left space-y-1">
                  <p className="text-[11px] font-bold text-amber-950/70">สถานศึกษา:</p>
                  <p className="text-base font-black text-slate-900">{schoolName}</p>
                  <p className="text-xs font-bold text-amber-950/90">
                    {affiliation} · {educationalServiceArea}
                  </p>
                  <p className="text-xs font-semibold text-slate-800 pt-1">
                    ผู้ดูแลระบบ: <strong>{adminName}</strong> ({adminPosition})
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-white/90 p-2.5 border border-amber-200">
                  <div className="text-left">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase">
                      School License Key
                    </span>
                    <span className="font-mono font-black text-xs text-slate-900">
                      {generatedLicenseKey}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyLicense}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[10px] font-bold transition hover:bg-slate-800"
                  >
                    {copiedLicense ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>คัดลอก</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Congratulation note */}
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900">
                  ยินดีด้วยครับ! บัญชีแอดมินโรงเรียนของคุณพร้อมใช้งานแล้ว
                </h3>
                <p className="text-xs font-semibold text-slate-500 max-w-md mx-auto">
                  คุณครูสามารถเข้าสู่แดชบอร์ดบริหารสถานศึกษาเพื่อรวบรวมเอกสาร ปพ.5
                  จัดการรายชื่อครูในโรงเรียน และสำรองข้อมูลบนคลาวด์ได้ทันที
                </p>
              </div>

              {/* Launch Console Button */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 px-5 py-2.5 text-xs font-black text-slate-700 transition cursor-pointer"
                >
                  ปิดหน้าต่างนี้
                </button>
                <button
                  type="button"
                  onClick={handleGoToConsole}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-7 py-3 text-sm font-black text-white shadow-soft shadow-amber-500/30 transition hover:brightness-105 active:scale-95 cursor-pointer"
                >
                  <span>🚀 เข้าสู่แดชบอร์ดบริหารสถานศึกษา (School Admin Console)</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
