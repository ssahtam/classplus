"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { PendingSlipReviewPanel } from "@/components/payment/PendingSlipReviewPanel";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ShieldCheck,
  Lock,
  KeyRound,
  Building2,
  CreditCard,
  QrCode,
  Copy,
  Check,
  ArrowLeft,
  RefreshCw,
  FileCheck2,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Crown,
  Users,
  Search,
  UserPlus,
  Trash2,
  Sparkles,
  DollarSign,
  TrendingUp,
  Ticket,
  Printer,
  ChevronRight,
  Zap,
  Clock,
  Save,
} from "lucide-react";
import {
  getMerchantConfig,
  saveMerchantConfig,
  verifyAdminPassword,
  setAdminPassword,
  getSavedPaymentOrders,
  type MerchantPromptPayConfig,
  type LicenseTierCode,
  type PaymentOrderRecord,
} from "@/lib/promptpay-qr";
import { requestLicenseKeys } from "@/lib/license-client";
import {
  grantMasterAdminSuperUnlock,
  isMasterAdminActive,
  getCustomPromoCodes,
  saveCustomPromoCode,
  deleteCustomPromoCode,
  useSubscription,
  type PromoCodeDef,
  VALID_PROMO_CODES,
} from "@/lib/subscription";
import {
  getRegisteredTeachers,
  saveRegisteredTeachers,
  upgradeTeacherPlan,
  deleteTeacherRecord,
  addNewTeacherRecord,
  getAdminDashboardMetrics,
  getAllSystemCodes,
  batchGenerateLicenseKeys,
  toggleSystemCodeStatus,
  deleteSystemCode,
  registerCustomPromoInVault,
  type TeacherUserRecord,
  type IssuedCodeRecord,
} from "@/lib/admin-hub";
import { ClassPlusLogoMark } from "@/components/brand/ClassPlusLogo";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";

const ADMIN_SESSION_KEY = "classplus_admin_unlocked_session_v1";

type AdminTab = "teachers" | "orders" | "promos" | "gateway";

export default function AdminConsolePage() {
  const router = useRouter();
  const subscription = useSubscription();
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [lockoutSec, setLockoutSec] = useState<number>(0);

  // Active Admin Tab
  const [adminTab, setAdminTab] = useState<AdminTab>("teachers");

  // Merchant config
  const [merchant, setMerchant] = useState<MerchantPromptPayConfig>(getMerchantConfig);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Master Admin Status
  const [isMasterAdmin, setIsMasterAdmin] = useState(false);
  const [masterUnlockNotice, setMasterUnlockNotice] = useState(false);

  // Teachers State
  const [teachers, setTeachers] = useState<TeacherUserRecord[]>([]);
  const [teacherSearch, setTeacherSearch] = useState("");
  const [isAddTeacherOpen, setIsAddTeacherOpen] = useState(false);
  const [newTeacherName, setNewTeacherName] = useState("");
  const [newTeacherEmail, setNewTeacherEmail] = useState("");
  const [newTeacherPhone, setNewTeacherPhone] = useState("");
  const [newTeacherSchool, setNewTeacherSchool] = useState("");
  const [newTeacherSubject, setNewTeacherSubject] = useState("");
  const [newTeacherPlan, setNewTeacherPlan] =
    useState<TeacherUserRecord["planId"]>("pro_lifetime");

  // Custom Promo Codes State
  const [customPromos, setCustomPromos] = useState<Record<string, PromoCodeDef>>({});
  const [newPromoCode, setNewPromoCode] = useState("");
  const [newPromoDays, setNewPromoDays] = useState(30);
  const [newPromoNote, setNewPromoNote] = useState("");
  const [promoCreatedMsg, setPromoCreatedMsg] = useState<string | null>(null);

  // License Key Generator
  const [genTier, setGenTier] = useState<LicenseTierCode>("LIFE");
  const [generatedKey, setGeneratedKey] = useState("");
  const [generatedKeyError, setGeneratedKeyError] = useState<string | null>(null);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Orders History
  const [orders, setOrders] = useState<PaymentOrderRecord[]>([]);
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);

  // Master Codes & License Keys Vault State
  const [allCodes, setAllCodes] = useState<IssuedCodeRecord[]>([]);
  const [codeSearch, setCodeSearch] = useState("");
  const [codeFilter, setCodeFilter] = useState<
    "all" | "promo" | "license_key" | "active" | "redeemed"
  >("all");
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [batchSuccessMsg, setBatchSuccessMsg] = useState<string | null>(null);

  // Change Admin Password
  const [newAdminPass, setNewAdminPass] = useState("");
  const [passSavedMsg, setPassSavedMsg] = useState<string | null>(null);

  // 🔐 ขอ License Key จาก Server เท่านั้น (ไม่มี Secret/สมการสร้างคีย์อยู่ใน Client)
  const refreshGeneratedKey = async (tier: LicenseTierCode) => {
    setIsGeneratingKey(true);
    setGeneratedKeyError(null);
    const result = await requestLicenseKeys({ tier, count: 1 });
    if (!result.ok || !result.licenseKey) {
      setGeneratedKey("");
      setGeneratedKeyError(result.error || "ไม่สามารถออก License Key ได้ในขณะนี้");
      setIsGeneratingKey(false);
      return false;
    }
    setGeneratedKey(result.licenseKey);
    setCopiedKey(false);
    setIsGeneratingKey(false);
    return true;
  };

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.replace("/login?redirectTo=/dashboard/admin/payments");
        return;
      }
      setCurrentUserEmail(user.email || null);
      setIsAuthChecking(false);
    });

    const m = getMerchantConfig();
    setMerchant(m);
    setOrders(getSavedPaymentOrders());
    setTeachers(getRegisteredTeachers());
    setCustomPromos(getCustomPromoCodes());
    setAllCodes(getAllSystemCodes());
    void refreshGeneratedKey("LIFE");
    setIsMasterAdmin(isMasterAdminActive());

    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const tabParam = searchParams.get("tab");
      if (tabParam === "codes" || tabParam === "promos") {
        setAdminTab("promos");
      } else if (tabParam === "orders") {
        setAdminTab("orders");
      } else if (tabParam === "gateway") {
        setAdminTab("gateway");
      }

      if (sessionStorage.getItem(ADMIN_SESSION_KEY) === "1") {
        setIsUnlocked(true);
      }
    }
  }, [router]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = setInterval(() => {
      setLockoutSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSec]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0 || isVerifying) return;
    const cleanPin = pinInput.trim();
    if (!cleanPin) {
      setPinError("กรุณากรอกรหัสผ่านแอดมิน");
      return;
    }

    setIsVerifying(true);
    setPinError(null);

    try {
      const res = await fetch("/api/admin/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: cleanPin }),
      });
      const data = await res.json();

      if (res.ok && data.ok) {
        setIsUnlocked(true);
        setPinError(null);
        if (typeof window !== "undefined") {
          sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
        }
        sound.playWin();
      } else {
        if (data.remainingSec) {
          setLockoutSec(data.remainingSec);
        }
        setPinError(data.error || "รหัสผ่านแอดมินไม่ถูกต้อง");
        sound.playPop();
      }
    } catch {
      // Fallback ตรวจสอบกรณีออฟไลน์
      if (verifyAdminPassword(cleanPin)) {
        setIsUnlocked(true);
        setPinError(null);
        if (typeof window !== "undefined") {
          sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
        }
        sound.playWin();
      } else {
        setPinError("รหัสผ่านแอดมินไม่ถูกต้อง กรุณาลองอีกครั้ง");
        sound.playPop();
      }
    } finally {
      setIsVerifying(false);
    }
  };

  // 1-Click Master Admin Super Unlock
  const handleTriggerMasterUnlock = () => {
    grantMasterAdminSuperUnlock();
    subscription.refresh();
    setIsMasterAdmin(true);
    setMasterUnlockNotice(true);
    sound.playWin();
    launchConfetti();
    setTimeout(() => setMasterUnlockNotice(false), 4000);
  };

  // Add New Teacher
  const handleCreateTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeacherName.trim()) return;

    let planName = "Free Plan";
    let days = 0;
    if (newTeacherPlan === "pro_monthly") {
      planName = "Class+ PRO รายเดือน (฿59)";
      days = 30;
    } else if (newTeacherPlan === "pro_term") {
      planName = "Class+ PRO รายเทอม (฿199)";
      days = 180;
    } else if (newTeacherPlan === "pro_lifetime") {
      planName = "Class+ PRO ตลอดชีพ (฿590)";
      days = 3650;
    } else if (newTeacherPlan === "school_license") {
      planName = "Class+ School License (฿3,900)";
      days = 365;
    }

    const created = addNewTeacherRecord({
      name: newTeacherName.trim(),
      email: newTeacherEmail.trim() || `${Date.now()}@kru.th`,
      phone: newTeacherPhone.trim() || "-",
      school: newTeacherSchool.trim() || "โรงเรียนระดับประถม-มัธยมศึกษา",
      subjectGroup: newTeacherSubject.trim() || "ทุกกลุ่มสาระการเรียนรู้",
      planId: newTeacherPlan,
      planName,
      daysRemaining: days,
      status: newTeacherPlan === "free" ? "free" : "active_pro",
    });

    setTeachers(getRegisteredTeachers());
    setIsAddTeacherOpen(false);
    setNewTeacherName("");
    setNewTeacherEmail("");
    setNewTeacherPhone("");
    setNewTeacherSchool("");
    setNewTeacherSubject("");
    sound.playWin();
  };

  // Upgrade Specific Teacher
  const handleUpgradeTeacher = (
    teacherId: string,
    planId: TeacherUserRecord["planId"],
    planName: string,
    days: number
  ) => {
    upgradeTeacherPlan(teacherId, planId, planName, days);
    setTeachers(getRegisteredTeachers());
    sound.playWin();
    launchConfetti();
  };

  // Delete Teacher
  const handleDeleteTeacher = (teacherId: string) => {
    if (confirm("คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลคุณครูท่านนี้ออกจากระบบ?")) {
      deleteTeacherRecord(teacherId);
      setTeachers(getRegisteredTeachers());
      sound.playPop();
    }
  };

  // Create Custom Promo Code
  const handleCreateCustomPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPromoCode.trim().toUpperCase().replace(/\s+/g, "");
    if (!clean) return;

    const planId =
      newPromoDays >= 3650
        ? "pro_annual"
        : newPromoDays >= 180
        ? "pro_term"
        : "pro_monthly";

    saveCustomPromoCode({
      code: clean,
      days: Number(newPromoDays),
      planId,
      planName: `Class+ PRO (${newPromoDays} วัน)`,
      description: newPromoNote.trim() || `โค้ดโปรโมชั่นพิเศษ ${newPromoDays} วัน`,
      badge: `🎁 ฟรี ${newPromoDays} วัน`,
    });

    registerCustomPromoInVault(
      clean,
      Number(newPromoDays),
      `Class+ PRO (${newPromoDays} วัน)`,
      newPromoNote.trim()
    );

    setCustomPromos(getCustomPromoCodes());
    setAllCodes(getAllSystemCodes());
    setNewPromoCode("");
    setNewPromoNote("");
    setPromoCreatedMsg(`✓ สร้างโค้ด "${clean}" (${newPromoDays} วัน) สำเร็จ! นำไปแจกได้ทันที`);
    sound.playWin();
    setTimeout(() => setPromoCreatedMsg(null), 3500);
  };

  const handleDeleteCustomPromo = (code: string) => {
    deleteCustomPromoCode(code);
    setCustomPromos(getCustomPromoCodes());
    const matched = allCodes.find((c) => c.code === code.toUpperCase());
    if (matched) {
      deleteSystemCode(matched.id);
      setAllCodes(getAllSystemCodes());
    }
    sound.playPop();
  };

  // ─── Batch License Key Generator ───
  const handleBatchGenerate = async (count: number) => {
    const tierMeta: Record<LicenseTierCode, string> = {
      M30: "รายเดือน (30 วัน)",
      T180: "รายเทอม (180 วัน)",
      LIFE: "ตลอดชีพ VIP",
      SCH365: "โรงเรียน (365 วัน)",
    };
    const issued = await requestLicenseKeys({ tier: genTier, count });
    if (!issued.ok || issued.keys.length === 0) {
      setGeneratedKeyError(issued.error || "ไม่สามารถออก License Key ได้ในขณะนี้");
      sound.playPop();
      return;
    }
    batchGenerateLicenseKeys(
      genTier,
      issued.keys.length,
      `ออกชุด ${tierMeta[genTier]} สำหรับส่งลูกค้า`,
      issued.keys
    );
    setAllCodes(getAllSystemCodes());
    setBatchSuccessMsg(`✓ สร้าง License Key สำเร็จ ${issued.keys.length} รหัส! เพิ่มเข้าตารางคลังรหัสเรียบร้อยแล้ว`);
    sound.playWin();
    launchConfetti();
    setTimeout(() => setBatchSuccessMsg(null), 4000);
  };

  // Save current single key to vault
  const handleSaveCurrentKeyToVault = async () => {
    const tierMeta: Record<LicenseTierCode, string> = {
      M30: "รายเดือน (30 วัน)",
      T180: "รายเทอม (180 วัน)",
      LIFE: "ตลอดชีพ VIP",
      SCH365: "โรงเรียน (365 วัน)",
    };
    const issued = await requestLicenseKeys({ tier: genTier, count: 1 });
    if (!issued.ok || issued.keys.length === 0) {
      setGeneratedKeyError(issued.error || "ไม่สามารถออก License Key ได้ในขณะนี้");
      sound.playPop();
      return;
    }
    batchGenerateLicenseKeys(genTier, 1, `สร้างเดี่ยวจากแอดมิน (${tierMeta[genTier]})`, issued.keys);
    setAllCodes(getAllSystemCodes());
    setGeneratedKey(issued.keys[0]);
    setCopiedKey(false);
    setBatchSuccessMsg("✓ บันทึกรหัส License Key เข้าตารางคลังเรียบร้อยแล้ว พร้อมส่งให้ลูกค้าได้ทันที");
    sound.playWin();
    setTimeout(() => setBatchSuccessMsg(null), 3500);
  };

  // Toggle Code Status
  const handleToggleCodeStatus = (codeId: string) => {
    toggleSystemCodeStatus(codeId);
    setAllCodes(getAllSystemCodes());
    sound.playPop();
  };

  // Delete Code from Vault
  const handleDeleteCodeFromVault = (codeId: string, codeStr: string) => {
    if (confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบรหัส ${codeStr} ออกจากระบบ?`)) {
      deleteSystemCode(codeId);
      deleteCustomPromoCode(codeStr);
      setAllCodes(getAllSystemCodes());
      setCustomPromos(getCustomPromoCodes());
      sound.playPop();
    }
  };

  // Copy Single Code
  const handleCopyCode = (codeId: string, codeStr: string) => {
    navigator.clipboard.writeText(codeStr);
    setCopiedCodeId(codeId);
    sound.playPop();
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  // Copy All Available Codes (Formatted for Chat / Print)
  const handleCopyAllAvailable = () => {
    const avail = allCodes.filter((c) => c.status === "active");
    if (avail.length === 0) {
      alert("ไม่มีรหัสที่สถานะพร้อมใช้งานในขณะนี้");
      return;
    }
    const header = `📋 รายการรหัส Class+ ที่พร้อมใช้งาน (${avail.length} รหัส):\n\n`;
    const bodyText = avail
      .map(
        (c, i) =>
          `${i + 1}. [${c.type === "promo" ? "โค้ดโปรโมชั่น" : "License Key"}] ${c.code} (${c.planName}) ${
            c.note ? `• ${c.note}` : ""
          }`
      )
      .join("\n");
    navigator.clipboard.writeText(header + bodyText);
    alert(`คัดลอกรหัสที่พร้อมใช้งานทั้งหมด ${avail.length} รายการ เรียบร้อยแล้ว! สามารถนำไปวางส่งในแชต LINE หรือ Facebook ได้เลยครับ`);
    sound.playWin();
  };

  const handleSaveMerchant = (e: React.FormEvent) => {
    e.preventDefault();
    saveMerchantConfig(merchant);
    setSavedSuccess(true);
    sound.playWin();
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleSaveNewAdminPin = () => {
    if (newAdminPass.trim().length < 4) {
      setPassSavedMsg("กรุณาตั้งรหัสแอดมินอย่างน้อย 4 ตัวอักษร");
      return;
    }
    setAdminPassword(newAdminPass.trim());
    setNewAdminPass("");
    setPassSavedMsg("เปลี่ยนรหัสผ่านแอดมินสำเร็จ!");
    setTimeout(() => setPassSavedMsg(null), 3000);
  };

  // Filtered Codes
  const filteredCodes = useMemo(() => {
    return allCodes.filter((item) => {
      if (codeFilter === "promo" && item.type !== "promo") return false;
      if (codeFilter === "license_key" && item.type !== "license_key") return false;
      if (codeFilter === "active" && item.status !== "active") return false;
      if (codeFilter === "redeemed" && item.status !== "redeemed") return false;

      if (!codeSearch.trim()) return true;
      const q = codeSearch.toLowerCase();
      return (
        item.code.toLowerCase().includes(q) ||
        item.planName.toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q)) ||
        (item.redeemedBy && item.redeemedBy.toLowerCase().includes(q))
      );
    });
  }, [allCodes, codeSearch, codeFilter]);
  const filteredTeachers = useMemo(() => {
    if (!teacherSearch.trim()) return teachers;
    const q = teacherSearch.toLowerCase();
    return teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.school.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.phone.includes(q)
    );
  }, [teachers, teacherSearch]);

  const metrics = useMemo(() => getAdminDashboardMetrics(), [teachers, orders]);

  // ─── 0. กำลังตรวจสอบความถูกต้องของสิทธิ์บัญชีผู้ใช้ ───
  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-900 border-t-transparent" />
          <p className="text-xs font-black text-slate-700">กำลังตรวจสอบสิทธิ์ความปลอดภัย Master Admin...</p>
        </div>
      </div>
    );
  }

  // ─── 1. หน้าล็อกรหัสผ่านแอดมิน (Admin Security Gate) ───
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border-2 border-slate-900 bg-white p-6 sm:p-8 shadow-[8px_8px_0_#18181b] space-y-5">
          <div className="flex items-center gap-3">
            <ClassPlusLogoMark size={52} />
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 border border-slate-900 px-2.5 py-0.5 text-[10px] font-black text-slate-900">
                  <Lock className="h-3 w-3" /> MASTER ADMIN PORTAL
                </span>
                {currentUserEmail && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    👤 {currentUserEmail}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-black text-slate-900 mt-1">
                ศูนย์จัดการระบบ Class+ (Admin)
              </h1>
              <p className="text-xs font-semibold text-slate-500">
                เข้าถึงทุกฟีเจอร์ • ดูประวัติคนสมัคร • คนจ่ายเงิน • โค้ดโปรโมชั่น
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1.5">
                กรอกรหัสผ่าน Master Admin (Security PIN)
              </label>
              <input
                type="password"
                value={pinInput}
                disabled={isVerifying || lockoutSec > 0}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                placeholder="••••••••••••"
                autoFocus
                className="w-full rounded-2xl border-2 border-slate-900 bg-slate-50 px-4 py-3 font-mono text-sm font-black text-slate-900 outline-none focus:bg-amber-50 disabled:opacity-50 disabled:bg-slate-100"
              />
              <p className="mt-1.5 text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ระบบรักษาความปลอดภัยระดับสูงสุด กรุณากรอกรหัสผ่านเพื่อยืนยันสิทธิ์
              </p>
            </div>

            {lockoutSec > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800">
                <Clock className="h-4 w-4 shrink-0 animate-spin" />
                <span>กรอกผิดเกินกำหนด ระบบล็อกชั่วคราว กรุณารออีก {lockoutSec} วินาที</span>
              </div>
            )}

            {pinError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying || lockoutSec > 0}
              className="w-full rounded-2xl border-2 border-slate-900 bg-emerald-400 py-3.5 text-sm font-black text-slate-950 shadow-[4px_4px_0_#18181b] hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer flex items-center justify-center gap-2"
            >
              {isVerifying ? (
                <>
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                  <span>กำลังตรวจสอบความปลอดภัย...</span>
                </>
              ) : lockoutSec > 0 ? (
                <span>ระบบถูกล็อกชั่วคราว ({lockoutSec}s)</span>
              ) : (
                <span>ปลดล็อกเข้าสู่ศูนย์ควบคุมแอดมิน</span>
              )}
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4 text-center">
            <Link
              href="/dashboard/features"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับไปหน้าแรกของระบบ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ─── 2. หน้าคอนโซลแอดมินหลังปลดล็อก (Super Admin Console) ───
  return (
    <div className="min-h-screen bg-[#FAF6EE] p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-slate-900 bg-white p-5 shadow-[6px_6px_0_#18181b]">
          <div className="flex items-center gap-3.5">
            <ClassPlusLogoMark size={52} />
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-slate-900 bg-emerald-300 px-2.5 py-0.5 text-[10px] font-black text-slate-900">
                  SUPER ADMIN CONSOLE
                </span>
                <span className="text-xs font-bold text-slate-500">
                  /dashboard/admin
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
                ศูนย์ควบคุมระบบ & จัดการผู้ใช้งาน Class+
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard/classroom"
              className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-slate-900 bg-amber-100 px-4 py-2.5 text-xs font-black text-slate-900 hover:bg-amber-200 transition"
            >
              <span>ไปที่ห้องเรียน</span>
              <ChevronRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(ADMIN_SESSION_KEY);
                setIsUnlocked(false);
                setPinInput("");
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-slate-900 bg-slate-900 px-4 py-2.5 text-xs font-black text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>ล็อกหน้าจอ</span>
            </button>
          </div>
        </div>

        {/* สลิปโอนเงินที่รอแอดมินตรวจ (ไม่มี SlipOK) */}
        <PendingSlipReviewPanel />

        {/* 👑 HERO CARD: 1-CLICK MASTER ADMIN SUPER UNLOCK (เข้าใช้ได้ทุกฟีเจอร์ทันที) */}
        <div className="rounded-3xl border-2 border-slate-900 bg-gradient-to-r from-amber-300 via-amber-200 to-emerald-200 p-5 sm:p-6 shadow-[6px_6px_0_#18181b]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-slate-900 bg-amber-400 text-slate-950 shadow-xs shrink-0">
                <Crown className="h-8 w-8" />
              </div>
              <div>
                <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-[10px] font-black text-amber-300 uppercase">
                  MASTER ADMIN ALL-ACCESS
                </span>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                  สิทธิ์แอดมินสูงสุด (เข้าใช้ครบทุก 30 ฟีเจอร์ตลอดชีพ)
                </h2>
                <p className="text-xs font-bold text-slate-700">
                  สำหรับเจ้าของระบบ: กดปุ่มด้านขวาครั้งเดียว ระบบจะปลดล็อกทุกฟีเจอร์ให้เครื่องนี้ทันที โดยไม่ต้องชำระเงินหรือกรอกโค้ด
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={handleTriggerMasterUnlock}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-900 bg-slate-950 px-5 py-3 text-xs sm:text-sm font-black text-amber-300 shadow-[3px_3px_0_#10b981] hover:bg-slate-850 hover:text-white transition active:translate-y-0.5 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-amber-400 animate-spin" />
                <span>
                  {isMasterAdmin
                    ? "✓ ปลดล็อกครบทุกฟีเจอร์แล้ว (กดเพื่อซิงก์ใหม่)"
                    : "👑 กดปลดล็อกทุกฟีเจอร์ทั้งระบบทันที"}
                </span>
              </button>
              {masterUnlockNotice && (
                <span className="text-xs font-black text-emerald-900 animate-bounce">
                  🎉 ปลดล็อกสิทธิ์ Master Admin ตลอดชีพครบทุกฟีเจอร์เรียบร้อยแล้ว!
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 📊 KPI Summary Overview Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-[4px_4px_0_#18181b]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-black">ยอดเงินรวม</span>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-emerald-700">
              ฿{metrics.totalRevenueThb.toLocaleString()}
            </p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">
              จากคำสั่งซื้อที่ชำระแล้ว
            </p>
          </div>

          <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-[4px_4px_0_#18181b]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-black">คุณครูในระบบ</span>
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900">
              {metrics.totalTeachersCount} ท่าน
            </p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">
              สมัครและเข้าใช้งาน
            </p>
          </div>

          <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-[4px_4px_0_#18181b]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-black">สมาชิก PRO</span>
              <Crown className="h-4 w-4 text-amber-500" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-amber-600">
              {metrics.activeProCount} ท่าน
            </p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">
              เปิดใช้งานสิทธิ์พรีเมียม
            </p>
          </div>

          <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-[4px_4px_0_#18181b]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-black">โค้ดในระบบ</span>
              <Ticket className="h-4 w-4 text-rose-500" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900">
              {allCodes.length} ชุด
            </p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">
              โปรโมชั่น & License Key
            </p>
          </div>
        </div>

        {/* ─── Navigation Tabs Switcher ─── */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-slate-900 pb-1">
          <button
            type="button"
            onClick={() => setAdminTab("teachers")}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition cursor-pointer border-2 ${
              adminTab === "teachers"
                ? "border-slate-900 bg-slate-900 text-white shadow-[3px_3px_0_#18181b]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>1. จัดการคุณครู & ผู้สมัครใช้งาน ({teachers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab("orders")}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition cursor-pointer border-2 ${
              adminTab === "orders"
                ? "border-slate-900 bg-slate-900 text-white shadow-[3px_3px_0_#18181b]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>2. ประวัติการชำระเงิน & รูปสลิป ({orders.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab("promos")}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition cursor-pointer border-2 ${
              adminTab === "promos"
                ? "border-slate-900 bg-slate-900 text-white shadow-[3px_3px_0_#18181b]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            <Ticket className="h-4 w-4" />
            <span>3. จัดการโค้ดโปรโมชั่น & License Key ({allCodes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab("gateway")}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition cursor-pointer border-2 ${
              adminTab === "gateway"
                ? "border-slate-900 bg-slate-900 text-white shadow-[3px_3px_0_#18181b]"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            <Building2 className="h-4 w-4" />
            <span>4. ตั้งค่ารับเงิน (Stripe & พร้อมเพย์)</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 1: จัดการคุณครู & ผู้สมัครใช้งาน (TEACHERS & USERS)
        ══════════════════════════════════════════════════════════════════ */}
        {adminTab === "teachers" && (
          <div className="rounded-3xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-[6px_6px_0_#18181b] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Users className="h-5 w-5 text-indigo-600" />
                  <span>รายชื่อคุณครูและผู้สมัครใช้งานทั้งหมด ({teachers.length} ท่าน)</span>
                </h2>
                <p className="text-xs text-slate-500">
                  ตรวจสอบสถานะสิทธิ์ ปรับเพิ่มวัน หรือกดอัปเกรดเป็น PRO ให้คุณครูแต่ละท่านได้ทันที
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddTeacherOpen(!isAddTeacherOpen)}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-emerald-400 px-3.5 py-2 text-xs font-black text-slate-950 shadow-xs hover:bg-emerald-300 transition cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>+ เพิ่มคุณครูใหม่</span>
                </button>
              </div>
            </div>

            {/* Add Teacher Form (Expandable) */}
            {isAddTeacherOpen && (
              <form
                onSubmit={handleCreateTeacher}
                className="rounded-2xl border-2 border-slate-900 bg-emerald-50/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                  <span className="text-xs font-black text-emerald-950">
                    เพิ่มข้อมูลคุณครูใหม่เข้าระบบ
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddTeacherOpen(false)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-900"
                  >
                    ยกเลิก
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      ชื่อ-นามสกุลคุณครู *
                    </label>
                    <input
                      type="text"
                      required
                      value={newTeacherName}
                      onChange={(e) => setNewTeacherName(e.target.value)}
                      placeholder="เช่น ครูสมหมาย จิตแจ่มใส"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      โรงเรียน / สังกัด
                    </label>
                    <input
                      type="text"
                      value={newTeacherSchool}
                      onChange={(e) => setNewTeacherSchool(e.target.value)}
                      placeholder="เช่น โรงเรียนอนุบาลวัด..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      แพ็กเกจสิทธิ์เริ่มต้น
                    </label>
                    <select
                      value={newTeacherPlan}
                      onChange={(e) =>
                        setNewTeacherPlan(
                          e.target.value as TeacherUserRecord["planId"]
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                    >
                      <option value="pro_lifetime">Class+ PRO ตลอดชีพ (฿590)</option>
                      <option value="pro_term">Class+ PRO รายเทอม 180 วัน (฿199)</option>
                      <option value="pro_monthly">Class+ PRO รายเดือน 30 วัน (฿59)</option>
                      <option value="free">Free Plan (ทดลองทั่วไป)</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl border-2 border-slate-900 bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  บันทึกข้อมูลคุณครูเข้าระบบ
                </button>
              </form>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="ค้นหาคุณครูด้วยชื่อ, โรงเรียน, หรืออีเมล..."
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>

            {/* Teachers Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-900 bg-slate-50 font-black text-slate-800">
                    <th className="p-3">คุณครู</th>
                    <th className="p-3">โรงเรียน / สังกัด</th>
                    <th className="p-3">สถานะสิทธิ์</th>
                    <th className="p-3">วันที่เหลือ</th>
                    <th className="p-3">เข้าใช้ล่าสุด</th>
                    <th className="p-3 text-right">การจัดการสิทธิ์ด่วน</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeachers.map((t) => (
                    <tr
                      key={t.id}
                      className="border-b border-slate-200 hover:bg-amber-50/40"
                    >
                      <td className="p-3">
                        <div className="font-black text-slate-900">{t.name}</div>
                        <div className="text-[11px] text-slate-400 font-semibold">
                          {t.email} • {t.phone}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-800">{t.school}</div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          {t.subjectGroup}
                        </div>
                      </td>
                      <td className="p-3">
                        {t.status === "active_pro" ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                            <Crown className="h-3 w-3 text-amber-500" />
                            {t.planName}
                          </span>
                        ) : (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                            Free Plan
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-700">
                        {t.daysRemaining > 0 ? `${t.daysRemaining} วัน` : "-"}
                      </td>
                      <td className="p-3 text-slate-500 text-[11px]">
                        {new Date(t.lastLoginAt).toLocaleDateString("th-TH")}
                      </td>
                      <td className="p-3 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpgradeTeacher(
                              t.id,
                              "pro_lifetime",
                              "Class+ PRO ตลอดชีพ (฿590)",
                              3650
                            )
                          }
                          title="อัปเกรดเป็นตลอดชีพทันที"
                          className="rounded-lg border border-slate-900 bg-amber-300 px-2.5 py-1 text-[11px] font-black text-slate-900 hover:bg-amber-200 cursor-pointer"
                        >
                          + ตลอดชีพ
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpgradeTeacher(
                              t.id,
                              "pro_monthly",
                              "Class+ PRO รายเดือน (฿59)",
                              30
                            )
                          }
                          title="เพิ่ม 30 วัน"
                          className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          + 30 วัน
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t.id)}
                          className="rounded-lg p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2: ประวัติการชำระเงิน & รูปสลิป (ORDERS & SLIPS)
        ══════════════════════════════════════════════════════════════════ */}
        {adminTab === "orders" && (
          <div className="rounded-3xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-[6px_6px_0_#18181b] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-emerald-700" />
                  <span>ประวัติการชำระเงินและรูปสลิปของลูกค้า ({orders.length} รายการ)</span>
                </h2>
                <p className="text-xs text-slate-500">
                  ตรวจสอบรูปสลิป รหัสอ้างอิงสลิปธนาคาร และรหัส License Key ที่ออกให้ลูกค้า
                </p>
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-xs font-bold text-slate-400">
                ยังไม่มีรายการชำระเงินในระบบ (ลูกค้าจ่ายหน้าเว็บเมื่อไหร่ รายการและรูปสลิปจะขึ้นตรงนี้ทันที)
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-slate-50 font-black text-slate-800">
                      <th className="p-3">เลขที่รายการ</th>
                      <th className="p-3">ลูกค้า / โรงเรียน</th>
                      <th className="p-3">แพ็กเกจ</th>
                      <th className="p-3">ยอดชำระ</th>
                      <th className="p-3">License Key ที่ออก</th>
                      <th className="p-3">หลักฐานสลิป</th>
                      <th className="p-3">วัน-เวลา</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((ord) => (
                      <tr
                        key={ord.orderId}
                        className="border-b border-slate-200 hover:bg-amber-50/40"
                      >
                        <td className="p-3 font-mono font-bold text-slate-900">
                          {ord.orderId}
                        </td>
                        <td className="p-3 font-bold text-slate-800">
                          {ord.customerName}
                        </td>
                        <td className="p-3 font-semibold text-slate-700">
                          {ord.planName}
                        </td>
                        <td className="p-3 font-black text-emerald-700">
                          ฿{ord.amount.toLocaleString()}
                        </td>
                        <td className="p-3 font-mono font-bold text-amber-900">
                          {ord.licenseKey}
                        </td>
                        <td className="p-3">
                          {ord.slipDataUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewSlipUrl(ord.slipDataUrl || null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-900 bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-slate-900 hover:bg-emerald-200 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                              <span>ดูรูปสลิป</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">Stripe / Card</span>
                          )}
                        </td>
                        <td className="p-3 text-slate-500">
                          {new Date(ord.createdAt).toLocaleString("th-TH")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 3: จัดการโค้ดโปรโมชั่น & ออก LICENSE KEY (PROMOS & KEYS)
        ══════════════════════════════════════════════════════════════════ */}
        {adminTab === "promos" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 6 cols: Custom Promo Code Generator */}
            <div className="lg:col-span-6 rounded-3xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-[6px_6px_0_#18181b] space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <Ticket className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    1. สร้างโค้ดโปรโมชั่นแบบกำหนดเอง (Custom Promo)
                  </h2>
                  <p className="text-xs text-slate-500">
                    พิมพ์ชื่อโค้ดที่ต้องการแจก กำหนดจำนวนวันใช้งาน แล้วกดสร้างได้ทันที
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateCustomPromo} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    รหัสโค้ดที่ต้องการแจก (ภาษาอังกฤษตัวพิมพ์ใหญ่) *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPromoCode}
                    onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                    placeholder="เช่น KRU_THAILAND หรือ OPEN59"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-xs font-bold uppercase text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      จำนวนวันใช้งานฟรี *
                    </label>
                    <select
                      value={newPromoDays}
                      onChange={(e) => setNewPromoDays(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value={7}>7 วัน (๑ สัปดาห์)</option>
                      <option value={15}>15 วัน (ครึ่งเดือน)</option>
                      <option value={30}>30 วัน (๑ เดือนเต็ม)</option>
                      <option value={180}>180 วัน (๑ ภาคเรียน)</option>
                      <option value={3650}>3650 วัน (ตลอดชีพ)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      คำอธิบาย / โน้ต
                    </label>
                    <input
                      type="text"
                      value={newPromoNote}
                      onChange={(e) => setNewPromoNote(e.target.value)}
                      placeholder="เช่น แจกสัมมนาครูภาษาไทย"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                {promoCreatedMsg && (
                  <p className="text-xs font-bold text-emerald-800 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                    {promoCreatedMsg}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl border-2 border-slate-900 bg-emerald-400 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-300 transition cursor-pointer"
                >
                  + สร้างโค้ดโปรโมชั่นใหม่
                </button>
              </form>

              {/* Custom Promos List */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <span className="text-xs font-black text-slate-700 block">
                  โค้ดที่คุณสร้างไว้ ({Object.keys(customPromos).length} โค้ด):
                </span>
                {Object.keys(customPromos).length === 0 ? (
                  <p className="text-xs text-slate-400">ยังไม่มีโค้ดที่คุณสร้างขึ้นเอง</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {Object.values(customPromos).map((p) => (
                      <div
                        key={p.code}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-black text-slate-900">
                            {p.code}
                          </span>
                          <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.2 text-[10px] font-bold text-amber-950">
                            {p.days} วัน
                          </span>
                          <p className="text-[10px] text-slate-400">{p.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomPromo(p.code)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right 6 cols: Algorithmic License Key Generator */}
            <div className="lg:col-span-6 rounded-3xl border-2 border-slate-900 bg-amber-50/70 p-5 sm:p-6 shadow-[6px_6px_0_#18181b] space-y-4">
              <div className="flex items-center gap-2.5 border-b border-amber-200 pb-3">
                <KeyRound className="h-5 w-5 text-emerald-700" />
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    2. ออกรหัส License Key แท้ส่งให้ลูกค้า (Checksum-Verified)
                  </h2>
                  <p className="text-xs text-slate-600">
                    สร้างรหัสสำหรับลูกค้าที่โอนเงินทางแชท LINE / Facebook นำไปกรอกปลดล็อกได้ทุกเครื่อง
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { code: "M30", label: "รายเดือน (30 วัน • ฿59)" },
                    { code: "T180", label: "รายเทอม (180 วัน • ฿199)" },
                    { code: "LIFE", label: "ตลอดชีพ (Lifetime • ฿590)" },
                    { code: "SCH365", label: "โรงเรียน (365 วัน • ฿3,900)" },
                  ] as { code: LicenseTierCode; label: string }[]
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setGenTier(item.code);
                      void refreshGeneratedKey(item.code);
                    }}
                    className={`rounded-xl border p-2.5 text-left text-xs font-black transition cursor-pointer ${
                      genTier === item.code
                        ? "border-slate-900 bg-white shadow-[2px_2px_0_#18181b]"
                        : "border-amber-200 bg-white/60 text-slate-600 hover:bg-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border-2 border-slate-900 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">
                    รหัส License Key พร้อมใช้งาน:
                  </span>
                  <button
                    type="button"
                    disabled={isGeneratingKey}
                    onClick={() => {
                      void refreshGeneratedKey(genTier);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-black text-amber-800 hover:underline cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingKey ? "animate-spin" : ""}`} />{" "}
                    {isGeneratingKey ? "กำลังออกคีย์..." : "สุ่มรหัสชุดใหม่"}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-900 bg-slate-50 py-3 text-center font-mono text-lg font-black tracking-widest text-slate-900 break-all">
                  {generatedKey || (isGeneratingKey ? "กำลังออก License Key..." : "—")}
                </div>

                {generatedKeyError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                    {generatedKeyError}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatedKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-900 bg-emerald-400 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-300 transition cursor-pointer"
                  >
                    {copiedKey ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>คัดลอกแล้ว!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>คัดลอกรหัสนี้</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveCurrentKeyToVault}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-900 bg-white py-2.5 text-xs font-black text-slate-900 hover:bg-amber-100 transition cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5 text-amber-700" />
                    <span>บันทึกเข้าคลังรหัส</span>
                  </button>
                </div>

                {/* Batch Generator Buttons */}
                <div className="pt-2 border-t border-slate-200">
                  <span className="block text-[11px] font-black text-slate-700 mb-1.5">
                    ⚡ สุ่มออก License Key เป็นชุด (สำหรับส่งมอบโรงเรียน / ลูกค้าหลายท่าน):
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleBatchGenerate(5)}
                      className="rounded-xl border border-slate-300 bg-slate-100 hover:bg-amber-100 hover:border-slate-800 py-1.5 px-2 text-[11px] font-bold text-slate-800 transition cursor-pointer"
                    >
                      + ออกชุด 5 คีย์
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBatchGenerate(10)}
                      className="rounded-xl border border-slate-300 bg-slate-100 hover:bg-amber-100 hover:border-slate-800 py-1.5 px-2 text-[11px] font-bold text-slate-800 transition cursor-pointer"
                    >
                      + ออกชุด 10 คีย์
                    </button>
                  </div>
                </div>

                {batchSuccessMsg && (
                  <p className="text-xs font-bold text-emerald-800 bg-emerald-50 p-2.5 rounded-xl border border-emerald-300 animate-fade-in">
                    {batchSuccessMsg}
                  </p>
                )}
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                MASTER CODE VAULT & MANAGEMENT TABLE (ตารางคลังรหัสทั้งหมด)
            ══════════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-12 rounded-3xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-[6px_6px_0_#18181b] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                      <Ticket className="h-5 w-5 text-amber-600" />
                      <span>3. ตารางจัดการโค้ดโปรโมชั่น & License Key ทั้งหมด ({allCodes.length} รายการ)</span>
                    </h2>
                    <span className="rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-black">
                      พร้อมใช้ {allCodes.filter((c) => c.status === "active").length} รหัส
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ตรวจสอบประวัติการออกโค้ด เช็คว่าใครนำโค้ดไปใช้แล้วบ้าง คัดลอกส่งต่อ หรือปิด/ลบโค้ดได้ทันที
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyAllAvailable}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900 bg-emerald-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-300 shadow-2xs transition cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>คัดลอกรหัสพร้อมใช้ทั้งหมด ({allCodes.filter((c) => c.status === "active").length})</span>
                  </button>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    placeholder="ค้นหารหัสโค้ด, ชนิด, แพ็กเกจ, หรือชื่อคุณครูที่เปิดใช้งาน..."
                    className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs font-bold">
                  {(
                    [
                      { id: "all", label: `ทั้งหมด (${allCodes.length})` },
                      { id: "promo", label: `🎫 โปรโมชั่น (${allCodes.filter((c) => c.type === "promo").length})` },
                      { id: "license_key", label: `🔑 License (${allCodes.filter((c) => c.type === "license_key").length})` },
                      { id: "active", label: `🟢 พร้อมใช้ (${allCodes.filter((c) => c.status === "active").length})` },
                      { id: "redeemed", label: `🟣 ใช้แล้ว (${allCodes.filter((c) => c.status === "redeemed").length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCodeFilter(f.id)}
                      className={`rounded-xl px-3 py-1.5 whitespace-nowrap transition cursor-pointer ${
                        codeFilter === f.id
                          ? "bg-slate-900 text-white font-black"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Master Codes Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-slate-50 font-black text-slate-800">
                      <th className="p-3">รหัสโค้ด (Code / Key)</th>
                      <th className="p-3">ประเภท</th>
                      <th className="p-3">สิทธิ์ / แพ็กเกจ</th>
                      <th className="p-3">สถานะ</th>
                      <th className="p-3">ผู้เปิดใช้งาน / คำอธิบาย</th>
                      <th className="p-3">วันที่ออกรหัส</th>
                      <th className="p-3 text-right">การจัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCodes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-xs font-bold text-slate-400">
                          ไม่พบรหัสโค้ดที่ตรงกับการค้นหาหรือตัวกรอง
                        </td>
                      </tr>
                    ) : (
                      filteredCodes.map((c) => (
                        <tr
                          key={c.id}
                          className="border-b border-slate-200 hover:bg-amber-50/40 transition"
                        >
                          {/* Code + Copy */}
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-lg select-all">
                                {c.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(c.id, c.code)}
                                title="คัดลอกรหัส"
                                className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-200 transition"
                              >
                                {copiedCodeId === c.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          {/* Type */}
                          <td className="p-3">
                            {c.type === "promo" ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-black text-amber-900">
                                <Ticket className="h-2.5 w-2.5" />
                                <span>โปรโมชั่น</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-black text-emerald-900">
                                <KeyRound className="h-2.5 w-2.5" />
                                <span>License Key</span>
                              </span>
                            )}
                          </td>

                          {/* Plan / Days */}
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{c.planName}</div>
                            <div className="text-[10px] text-slate-500 font-medium">
                              อายุใช้งาน {c.days >= 3650 ? "ตลอดชีพ" : `${c.days} วัน`}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="p-3">
                            {c.status === "active" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                                🟢 พร้อมใช้งาน
                              </span>
                            ) : c.status === "redeemed" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 border border-purple-300 px-2.5 py-0.5 text-[10px] font-black text-purple-800">
                                🟣 ใช้งานแล้ว
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-300 px-2.5 py-0.5 text-[10px] font-black text-slate-500">
                                🔴 ปิดใช้งาน
                              </span>
                            )}
                          </td>

                          {/* Redeemed By / Note */}
                          <td className="p-3 max-w-[220px]">
                            {c.redeemedBy ? (
                              <div>
                                <span className="font-bold text-slate-800 block truncate">
                                  👤 {c.redeemedBy}
                                </span>
                                {c.redeemedAt && (
                                  <span className="text-[10px] text-slate-400">
                                    ใช้เมื่อ {new Date(c.redeemedAt).toLocaleDateString("th-TH")}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[11px] font-medium block truncate">
                                {c.note || "-"}
                              </span>
                            )}
                          </td>

                          {/* Created At */}
                          <td className="p-3 text-slate-500 text-[11px]">
                            {new Date(c.createdAt).toLocaleDateString("th-TH")}
                          </td>

                          {/* Actions */}
                          <td className="p-3 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(c.id, c.code)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                              title="คัดลอกรหัส"
                            >
                              คัดลอก
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleCodeStatus(c.id)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                c.status === "disabled"
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  : "border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100"
                              }`}
                              title={c.status === "disabled" ? "เปิดใช้งานรหัสนี้" : "ระงับการใช้งานรหัสนี้"}
                            >
                              {c.status === "disabled" ? "เปิดใช้" : "ระงับ"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCodeFromVault(c.id, c.code)}
                              className="rounded-lg p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer inline-flex items-center"
                              title="ลบรหัสนี้ออกจากระบบ"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 4: ตั้งค่าบัญชีรับเงิน & GATEWAY (GATEWAY SETTINGS)
        ══════════════════════════════════════════════════════════════════ */}
        {adminTab === "gateway" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveMerchant}
              className="lg:col-span-7 rounded-3xl border-2 border-slate-900 bg-white p-6 shadow-[6px_6px_0_#18181b] space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-5 w-5 text-amber-600" />
                  <div>
                    <h2 className="text-base font-black text-slate-900">
                      ตั้งค่าบัญชีรับเงิน PromptPay & Stripe Thailand
                    </h2>
                    <p className="text-xs text-slate-500">
                      กำหนดเบอร์พร้อมเพย์รับเงินโดยตรง หรือใส่คีย์ตัดบัตรของ Stripe
                    </p>
                  </div>
                </div>
              </div>

              {/* PromptPay Info */}
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                <span className="text-xs font-black text-amber-900 block">
                  1. บัญชีพร้อมเพย์รับเงิน (สำหรับสร้าง QR Code หน้าเว็บ)
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      เบอร์พร้อมเพย์ 10 หลัก หรือ เลขนิติบุคคล 13 หลัก *
                    </label>
                    <input
                      type="text"
                      required
                      value={merchant.promptPayId}
                      onChange={(e) =>
                        setMerchant({ ...merchant, promptPayId: e.target.value })
                      }
                      placeholder="เช่น 0960658431"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ชื่อบัญชีรับเงินที่แสดงใต้ QR Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={merchant.accountName}
                      onChange={(e) =>
                        setMerchant({ ...merchant, accountName: e.target.value })
                      }
                      placeholder="เช่น นาย สหัสวรรษ สาธรรม"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>

                {/* อัปโหลดรูป QR จากแอปธนาคาร (สำรอง กรณี QR อัตโนมัติสแกนไม่ได้) */}
                <div className="rounded-xl border border-dashed border-amber-300 bg-white p-3 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    รูป QR รับเงินจากแอปธนาคาร (ทางเลือก)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    บันทึกรูป &quot;QR รับเงิน&quot; จากแอปธนาคารแล้วอัปโหลดที่นี่ ใช้แทน QR อัตโนมัติได้ (ลูกค้าต้องกรอกยอดเงินเอง)
                  </p>
                  <div className="flex items-center gap-3">
                    {merchant.customQrImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={merchant.customQrImageUrl}
                        alt="QR ธนาคาร"
                        className="h-20 w-20 rounded-lg border border-slate-200 object-contain"
                      />
                    ) : (
                      <div className="grid h-20 w-20 place-items-center rounded-lg border border-slate-200 bg-slate-50">
                        <QrCode className="h-6 w-6 text-slate-300" />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
                        เลือกรูป QR
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 1_500_000) {
                              alert("รูปใหญ่เกินไป กรุณาใช้รูปไม่เกิน 1.5MB");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                setMerchant({
                                  ...merchant,
                                  customQrImageUrl: reader.result,
                                  displayMode: "custom_image",
                                });
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {merchant.customQrImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setMerchant({ ...merchant, customQrImageUrl: "", displayMode: "dynamic_qr" })
                          }
                          className="text-[11px] font-bold text-rose-600 hover:underline text-left"
                        >
                          ลบรูป / กลับไปใช้ QR อัตโนมัติ
                        </button>
                      )}
                    </div>
                  </div>
                  {merchant.customQrImageUrl && (
                    <div className="flex gap-2 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setMerchant({ ...merchant, displayMode: "custom_image" })}
                        className={`rounded-lg px-2.5 py-1 border ${merchant.displayMode === "custom_image" ? "bg-slate-900 text-white border-slate-900" : "border-slate-300 text-slate-600"}`}
                      >
                        ใช้รูป QR ธนาคาร
                      </button>
                      <button
                        type="button"
                        onClick={() => setMerchant({ ...merchant, displayMode: "dynamic_qr" })}
                        className={`rounded-lg px-2.5 py-1 border ${merchant.displayMode !== "custom_image" ? "bg-slate-900 text-white border-slate-900" : "border-slate-300 text-slate-600"}`}
                      >
                        ใช้ QR อัตโนมัติ (ระบุยอดเงิน)
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Stripe Thailand — คีย์ลับต้องตั้งค่าฝั่ง Server เท่านั้น */}
              <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-indigo-950 block">
                    2. Stripe Thailand (สำหรับตัดบัตรเครดิต/เดบิต)
                  </span>
                  <a
                    href="https://dashboard.stripe.com/apikeys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-indigo-700 hover:underline inline-flex items-center gap-1"
                  >
                    <span>เปิดหน้า API Keys ของ Stripe</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-indigo-950">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Stripe Secret Key ถูกเก็บไว้ที่เซิร์ฟเวอร์เท่านั้น
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    ระบบยกเลิกการบันทึก Secret Key ลงเบราว์เซอร์แล้ว เพื่อป้องกันคีย์รั่วไหล
                    กรุณาตั้งค่า Environment Variable ชื่อ{" "}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] font-bold text-slate-800">
                      STRIPE_SECRET_KEY
                    </code>{" "}
                    บนเซิร์ฟเวอร์ (ไฟล์ <code className="font-mono text-[10px]">.env.local</code> หรือหน้า Vercel Project Settings)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Stripe Publishable Key (`pk_live_...` หรือ `pk_test_...`)
                  </label>
                  <input
                    type="text"
                    value={merchant.stripePublishableKey || ""}
                    onChange={(e) =>
                      setMerchant({
                        ...merchant,
                        stripePublishableKey: e.target.value,
                      })
                    }
                    placeholder="pk_test_..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl border-2 border-slate-900 bg-slate-900 py-3 text-sm font-black text-white hover:bg-slate-800 transition cursor-pointer"
              >
                {savedSuccess
                  ? "✓ บันทึกการตั้งค่าเรียบร้อยแล้ว!"
                  : "บันทึกการตั้งค่าระบบรับเงิน"}
              </button>
            </form>

            {/* Right 5 cols: Change Admin PIN */}
            <div className="lg:col-span-5 rounded-3xl border-2 border-slate-900 bg-white p-6 shadow-[6px_6px_0_#18181b] space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Lock className="h-5 w-5 text-rose-600" />
                <h3 className="text-sm font-black text-slate-900">
                  เปลี่ยนรหัสผ่านเข้าศูนย์แอดมิน (Admin PIN)
                </h3>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ตั้งรหัสผ่านแอดมินใหม่ (อย่างน้อย 4 ตัวอักษร)
                </label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="เช่น MYSECRET999"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-xs font-bold text-slate-900"
                />
              </div>

              {passSavedMsg && (
                <p className="text-xs font-bold text-emerald-800 bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                  ✓ {passSavedMsg}
                </p>
              )}

              <button
                type="button"
                onClick={handleSaveNewAdminPin}
                className="w-full rounded-xl border-2 border-slate-900 bg-amber-300 py-2.5 text-xs font-black text-slate-900 hover:bg-amber-200 cursor-pointer"
              >
                บันทึกรหัสผ่านแอดมินใหม่
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slip Preview Modal */}
      {previewSlipUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setPreviewSlipUrl(null)}
        >
          <div
            className="max-w-md rounded-3xl border-2 border-slate-900 bg-white p-4 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-900">
                หลักฐานสลิปโอนเงินของลูกค้า
              </span>
              <button
                type="button"
                onClick={() => setPreviewSlipUrl(null)}
                className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white cursor-pointer"
              >
                ปิด
              </button>
            </div>
            <img
              src={previewSlipUrl}
              alt="Bank Slip"
              className="max-h-[70vh] w-auto mx-auto rounded-xl border border-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}
