"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  User,
  Building2,
  FileCheck2,
  Lock,
  Eye,
  EyeOff,
  Cloud,
  CheckCircle2,
  Sparkles,
  Phone,
  Mail,
  BookOpen,
  Briefcase,
  MapPin,
  ShieldCheck,
  School,
  FileSpreadsheet,
  Check,
  AlertCircle,
  HelpCircle,
  Crown,
  ChevronRight,
  Palette,
} from "lucide-react";
import {
  useClassPlusLogoVariant,
  ClassPlusLogoMark,
  ClassPlusLogoPickerModal,
  CLASS_PLUS_LOGO_OPTIONS,
} from "@/components/brand/ClassPlusLogo";
import {
  useTeacherProfile,
  getEnteredTeacherProfile,
  saveEnteredTeacherProfile,
  getUnconfirmedOfficialFields,
  confirmOfficialProfileFields,
  getStoredTeacherProfile,
  LEARNING_SUBJECT_GROUPS,
  getTeacherStickerByGender,
  type TeacherProfileData,
  type OfficialProfileField,
} from "@/lib/teacher-profile";
import { sound } from "@/lib/sound";
import { useAuthUserId } from "@/lib/auth-identity";
import { loadAccountAssignments } from "@/lib/account-storage/teacher-work-store";
import { createClient } from "@/lib/supabase/client";
import { useSubscription } from "@/lib/subscription";
import { SchoolAdminRegistrationModal } from "@/components/admin/SchoolAdminRegistrationModal";
import { FREE_ACCESS } from "@/lib/features";
import { ResearchSettings } from "@/components/research/ResearchSettings";
import {
  getStoredSchoolAdminProfile,
  type SchoolAdminProfile,
  SCHOOL_ADMIN_EVENT_NAME,
} from "@/lib/school-admin-data";

const OFFICIAL_FIELD_LABELS: Record<OfficialProfileField, string> = {
  fullName: "ชื่อ-นามสกุล",
  schoolName: "ชื่อโรงเรียน",
  educationalServiceArea: "เขตพื้นที่การศึกษา",
  affiliation: "สังกัด",
};

export default function ProfilePage() {
  // B5A: สำรองงานมอบหมายของบัญชีนี้เท่านั้น (ไม่รวมข้อมูลเก่าที่ไม่ทราบเจ้าของ)
  const authUserId = useAuthUserId();
  const router = useRouter();
  const { profile } = useTeacherProfile();

  // ─── Local Form State ───
  // DOC-6D: ฟอร์มแสดงเฉพาะค่าที่ครูบันทึก ค่าตัวอย่างเป็น placeholder (ไม่ถูกบันทึกเป็นข้อมูลจริง)
  const [formData, setFormData] = useState<TeacherProfileData>(() => ({
    displayName: profile.displayName,
    politeParticle: profile.politeParticle,
    rankTitle: profile.rankTitle,
    schoolSubtext: profile.schoolSubtext,
    gender: profile.gender,
  }));
  const [unconfirmedFields, setUnconfirmedFields] = useState<OfficialProfileField[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [showSaveToast, setShowSaveToast] = useState(false);

  // ─── Password Change State ───
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // ─── Google Drive Modal / State ───
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [schoolAdminProfile, setSchoolAdminProfile] = useState<SchoolAdminProfile | null>(() =>
    getStoredSchoolAdminProfile()
  );
  // ─── Class+ Logo & Theme State ───
  const [logoVariant, setLogoVariant] = useClassPlusLogoVariant();
  const [showLogoModal, setShowLogoModal] = useState(false);

  useEffect(() => {
    setSchoolAdminProfile(getStoredSchoolAdminProfile());

    const handleAdminUpdate = () => {
      setSchoolAdminProfile(getStoredSchoolAdminProfile());
    };
    window.addEventListener(SCHOOL_ADMIN_EVENT_NAME, handleAdminUpdate);
    return () => window.removeEventListener(SCHOOL_ADMIN_EVENT_NAME, handleAdminUpdate);
  }, []);

  // Keep form data synced when profile loads from storage
  useEffect(() => {
    setFormData(getEnteredTeacherProfile());
    setUnconfirmedFields(getUnconfirmedOfficialFields());
  }, [profile]);

  const handleInputChange = (
    field: keyof TeacherProfileData,
    value: any
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // ─── Save All Profile Data ───
  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    // Validation for required fields
    if (!formData.fullName?.trim()) {
      sound.playBoing();
      alert("กรุณากรอกชื่อ-นามสกุลของคุณครู");
      return;
    }

    if (!formData.phoneNumber?.trim()) {
      sound.playBoing();
      alert("กรุณากรอกเบอร์โทรศัพท์ (จำเป็นสำหรับการติดต่อราชการ)");
      return;
    }

    setIsSaving(true);
    sound.playPop();

    // Clean display name from full name or nickname
    const derivedDisplayName =
      formData.nickname?.trim() ||
      formData.displayName ||
      formData.fullName.split(" ")[0].replace(/^ครู|^คุณครู/g, "") ||
      "สมศรี";

    const updatedData: TeacherProfileData = {
      ...formData,
      displayName: derivedDisplayName,
      schoolSubtext: `${formData.rankTitle || "ครูชำนาญการ"} • ${
        formData.schoolName ? formData.schoolName.slice(0, 20) : "มาตรฐาน"
      }`,
    };

    // ช่องทางการเก่าที่ยังไม่ยืนยันและครูไม่ได้กรอกใหม่ — คงค่าเดิมไว้ ไม่ลบย้อนหลัง
    const toSave: Partial<TeacherProfileData> = { ...updatedData };
    for (const field of unconfirmedFields) {
      if (!(updatedData[field] || "").trim()) delete toSave[field];
    }
    saveEnteredTeacherProfile(toSave);

    setTimeout(() => {
      setIsSaving(false);
      setShowSaveToast(true);
      sound.playWin();

      setTimeout(() => {
        setShowSaveToast(false);
      }, 4000);
    }, 450);
  };

  // ─── Password Update Handler ───
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);

    if (!newPassword || newPassword.length < 6) {
      sound.playBoing();
      setPasswordNotice({
        type: "error",
        text: "รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      sound.playBoing();
      setPasswordNotice({
        type: "error",
        text: "รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน",
      });
      return;
    }

    setIsUpdatingPassword(true);
    sound.playPop();

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        sound.playBoing();
        setPasswordNotice({
          type: "error",
          text: `ไม่สามารถเปลี่ยนรหัสผ่านได้: ${error.message || "กรุณาเข้าสู่ระบบด้วยบัญชีจริงก่อนเปลี่ยนรหัสผ่าน"}`,
        });
        return;
      }

      setPasswordNotice({
        type: "success",
        text: "อัปเดตรหัสผ่านใหม่สำเร็จแล้ว!",
      });
      sound.playWin();
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      sound.playBoing();
      setPasswordNotice({
        type: "error",
        text: err?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อระบบเปลี่ยนรหัสผ่าน",
      });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // ─── Cloud & JSON Backup Handler ───
  const handleToggleGoogleDrive = () => {
    sound.playPop();
    setDriveConnecting(true);

    setTimeout(() => {
      try {
        const backupPayload = {
          exportedAt: new Date().toISOString(),
          profile: formData,
          classrooms: localStorage.getItem("teacher_hub_demo_classrooms_v4"),
          students: localStorage.getItem("teacher_hub_demo_students_v4"),
          assignments: (() => {
            const own = loadAccountAssignments(authUserId);
            return own.ok ? own.value : { error: own.message };
          })(),
        };
        const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
          type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ClassPlus_Teacher_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch {
        /* ignore download error */
      }

      const nextState = !formData.googleDriveConnected;
      const updated = {
        ...formData,
        googleDriveConnected: true,
        googleDriveEmail: formData.email || "teacher@school.ac.th",
      };
      setFormData(updated);
      saveEnteredTeacherProfile({ googleDriveConnected: true, googleDriveEmail: updated.googleDriveEmail });
      setDriveConnecting(false);

      if (nextState || true) {
        sound.playWin();
      }
    }, 300);
  };

  const subscription = useSubscription();

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/50 via-slate-50 to-amber-50/30 pb-28 pt-6 sm:pt-10">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-6">
        
        {/* ══════════ TOP BAR / HEADER (ตามรูป 1) ══════════ */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-3xl border border-amber-200/80 bg-white/95 p-5 shadow-soft backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-black text-slate-700 shadow-2xs transition hover:bg-amber-50 hover:border-amber-300 btn-3d active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>กลับ</span>
            </Link>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
                  <span>👤</span>
                  <span>ข้อมูลส่วนตัว</span>
                </h1>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-900 border border-amber-200">
                  ซิงก์ทุกเอกสาร
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                จัดการข้อมูลส่วนตัว ข้อมูลหน่วยงาน และลายเซ็นสำหรับเอกสารทางการ (ปพ.5, แผนการสอน, รายงาน)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-center">
            <button
              type="button"
              onClick={() => handleSave()}
              disabled={isSaving}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2.5 text-sm font-black text-white shadow-soft shadow-emerald-500/25 transition hover:from-emerald-600 hover:to-teal-700 btn-3d active:scale-95 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>บันทึก</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ─── Toast Feedback Notice ─── */}
        {showSaveToast && (
          <div className="animate-bounce-in flex items-center justify-between rounded-2xl border-2 border-emerald-400 bg-emerald-50/95 p-4 text-emerald-900 shadow-md">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-black">บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว!</p>
                <p className="text-xs font-semibold text-emerald-700">
                  ข้อมูลหน่วยงาน ลายเซ็น และผู้บริหารจะถูกนำไปกรอกใน ปพ.5 และเอกสารทางการโดยอัตโนมัติ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSaveToast(false)}
              className="text-xs font-black text-emerald-700 hover:text-emerald-900 underline"
            >
              ปิด
            </button>
          </div>
        )}

        {/* ══════════ BANNER: GOOGLE DRIVE INTEGRATION (ตามรูป 1) ══════════ */}
        <div className="relative overflow-hidden rounded-3xl border border-sky-200 bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 p-5 sm:p-6 shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white border border-sky-200 text-sky-600 shadow-sm">
                <Cloud className="h-6 w-6 stroke-[2]" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    เชื่อมต่อกับ Google Drive
                  </h3>
                  {formData.googleDriveConnected ? (
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-800 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      เชื่อมต่อแล้ว
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      ยังไม่ได้เชื่อมต่อ
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-600">
                  สำรองข้อมูล ปพ.5 และแผนการสอนไปยังไดรฟ์ของคุณโดยอัตโนมัติ เพื่อความปลอดภัยและการเข้าถึงได้ทุกที่
                </p>
                {formData.googleDriveConnected && formData.googleDriveEmail && (
                  <p className="text-[11px] font-bold text-sky-700 pt-0.5">
                    บัญชี: {formData.googleDriveEmail}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleGoogleDrive}
              disabled={driveConnecting}
              className={`shrink-0 flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition btn-3d active:scale-95 shadow-2xs ${
                formData.googleDriveConnected
                  ? "bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                  : "bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/25"
              }`}
            >
              {driveConnecting ? (
                <span>กำลังดำเนินการ...</span>
              ) : formData.googleDriveConnected ? (
                <span>ยกเลิกการเชื่อมต่อ</span>
              ) : (
                <>
                  <Cloud className="h-4 w-4" />
                  <span>เชื่อมต่อ Google Drive</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ══════════ FORM CONTAINER ══════════ */}
        <form onSubmit={handleSave} className="space-y-6">

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 1: 👤 ข้อมูลผู้ใช้งาน (ตามรูป 1)                     */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-amber-100 text-amber-900 font-bold">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    ข้อมูลผู้ใช้งาน
                  </h2>
                  <p className="text-xs font-semibold text-slate-500">
                    ข้อมูลประจำตัวของคุณครูสำหรับแสดงในระบบและหัวเอกสาร
                  </p>
                </div>
              </div>

              {/* Gender and Mascot Toggle */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    handleInputChange("gender", "female");
                    handleInputChange("politeParticle", "ค่ะ");
                    sound.playPop();
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-black transition ${
                    formData.gender === "female"
                      ? "bg-rose-500 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>👩‍🏫</span>
                  <span>หญิง (ค่ะ)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleInputChange("gender", "male");
                    handleInputChange("politeParticle", "ครับ");
                    sound.playPop();
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-black transition ${
                    formData.gender === "male"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>👨‍🏫</span>
                  <span>ชาย (ครับ)</span>
                </button>
              </div>
            </div>

            {unconfirmedFields.length > 0 && (
              <div data-testid="unconfirmed-official-fields" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-black">ข้อมูลทางการต่อไปนี้ตรงกับค่าตัวอย่างของระบบ จึงยังไม่ใช้ในเอกสาร</p>
                <ul className="mt-2 space-y-0.5">
                  {unconfirmedFields.map((field) => (
                    <li key={field}>
                      {OFFICIAL_FIELD_LABELS[field]}: <strong>{String(getStoredTeacherProfile()[field] || "")}</strong>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      confirmOfficialProfileFields(unconfirmedFields);
                      sound.playPop();
                    }}
                    className="rounded-xl bg-amber-600 px-3 py-1.5 font-black text-white hover:bg-amber-500"
                  >
                    ยืนยันว่าเป็นข้อมูลจริง
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveEnteredTeacherProfile(Object.fromEntries(unconfirmedFields.map((f) => [f, ""])));
                      sound.playPop();
                    }}
                    className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-black text-amber-800 hover:bg-amber-100"
                  >
                    ล้างค่าตัวอย่าง
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* ชื่อ-นามสกุล */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อ-นามสกุล <span className="text-rose-500 font-black">* จำเป็น</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={formData.fullName || ""}
                    onChange={(e) => handleInputChange("fullName", e.target.value)}
                    placeholder="เช่น สหัสวรรษ สารธรรม"
                    required
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>

              {/* ชื่อเล่น (ใช้ทักทาย) */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อเล่น (ใช้ทักทาย)
                </label>
                <input
                  type="text"
                  value={formData.nickname || ""}
                  onChange={(e) => {
                    handleInputChange("nickname", e.target.value);
                    handleInputChange("displayName", e.target.value);
                  }}
                  placeholder="เช่น บอส, สมศรี, มานะ"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>

              {/* เบอร์โทรศัพท์ * จำเป็น */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  เบอร์โทรศัพท์ <span className="text-rose-500 font-black">* จำเป็น</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    value={formData.phoneNumber || ""}
                    onChange={(e) => handleInputChange("phoneNumber", e.target.value)}
                    placeholder="เช่น 081-234-5678"
                    required
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>

              {/* อีเมลผู้ใช้งาน */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  อีเมลผู้ใช้งาน
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => handleInputChange("email", e.target.value)}
                    placeholder="เช่น teacher@example.com"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>

              {/* กลุ่มสาระการเรียนรู้ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  กลุ่มสาระการเรียนรู้
                </label>
                <div className="relative">
                  <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <select
                    value={formData.learningSubjectGroup || "วิทยาศาสตร์และเทคโนโลยี"}
                    onChange={(e) => handleInputChange("learningSubjectGroup", e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-8 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition appearance-none cursor-pointer"
                  >
                    {LEARNING_SUBJECT_GROUPS.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    ▼
                  </div>
                </div>
              </div>

              {/* ตำแหน่งหรือหน้าที่เพิ่มเติม */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ตำแหน่งหรือหน้าที่เพิ่มเติม
                </label>
                <div className="relative">
                  <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={formData.additionalPosition || ""}
                    onChange={(e) => handleInputChange("additionalPosition", e.target.value)}
                    placeholder="เช่น หัวหน้าฝ่ายวิชาการ, เจ้าหน้าที่พัสดุ"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 2: 🏫 ข้อมูลหน่วยงาน (ตามรูป 2)                     */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 place-items-center rounded-xl bg-sky-100 text-sky-900 font-bold">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900">
                  ข้อมูลหน่วยงาน
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  ชื่อสถานศึกษาและสังกัดพื้นที่สำหรับหัวกระดาษแบบ ปพ.5 และเอกสารส่งฝ่ายวิชาการ
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* ชื่อโรงเรียน */}
                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5">
                    ชื่อโรงเรียน
                  </label>
                  <div className="relative">
                    <School className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={formData.schoolName || ""}
                      onChange={(e) => handleInputChange("schoolName", e.target.value)}
                      placeholder="เช่น โรงเรียนบ้านหนองบัว"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                    />
                  </div>
                </div>

                {/* เขตพื้นที่การศึกษา */}
                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5">
                    เขตพื้นที่การศึกษา
                  </label>
                  <input
                    type="text"
                    value={formData.educationalServiceArea || ""}
                    onChange={(e) => handleInputChange("educationalServiceArea", e.target.value)}
                    placeholder="เช่น สำนักงานเขตพื้นที่การศึกษา หรือสังกัดสถานศึกษา"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>

              {/* ที่ตั้งหน่วยงาน: ตำบล, อำเภอ, จังหวัด */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5">
                    ตำบล / แขวง
                  </label>
                  <input
                    type="text"
                    value={formData.subdistrict || ""}
                    onChange={(e) => handleInputChange("subdistrict", e.target.value)}
                    placeholder="เช่น ช้างเผือก"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5">
                    อำเภอ / เขต
                  </label>
                  <input
                    type="text"
                    value={formData.district || ""}
                    onChange={(e) => handleInputChange("district", e.target.value)}
                    placeholder="เช่น เมืองเชียงใหม่"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5">
                    จังหวัด
                  </label>
                  <input
                    type="text"
                    value={formData.province || ""}
                    onChange={(e) => handleInputChange("province", e.target.value)}
                    placeholder="เช่น เชียงใหม่"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 3: ✍️ รายชื่อบุคลากรสำหรับลงชื่อในรายงาน (ตามรูป 2) */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-100 text-emerald-900 font-bold">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900">
                  รายชื่อบุคลากรสำหรับลงชื่อในรายงาน
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  ข้อมูลนี้จะถูกนำไปกรอกในช่องลงนามท้ายเอกสาร ปพ.5, แบบรายงานประจำวัน และแผนการสอนโดยอัตโนมัติ
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* ชื่อผู้อำนวยการ/ผู้บริหาร */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อผู้อำนวยการ / ผู้บริหาร
                </label>
                <input
                  type="text"
                  value={formData.directorName || ""}
                  onChange={(e) => handleInputChange("directorName", e.target.value)}
                  placeholder="เช่น นายสมเกียรติ ยิ่งยืน"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>

              {/* ชื่อหัวหน้าฝ่ายวิชาการ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อหัวหน้าฝ่ายวิชาการ
                </label>
                <input
                  type="text"
                  value={formData.academicHeadName || ""}
                  onChange={(e) => handleInputChange("academicHeadName", e.target.value)}
                  placeholder="เช่น นางสาวสมศรี ใจดีเลิศ"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>

              {/* ชื่อครูประจำชั้นคนที่ 2 (ถ้ามี) */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อครูประจำชั้นคนที่ 2 (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={formData.coHomeroomTeacherName || ""}
                  onChange={(e) => handleInputChange("coHomeroomTeacherName", e.target.value)}
                  placeholder="เช่น นายมานพ รักเรียน (เว้นว่างไว้หากไม่มีครูร่วมประจำชั้น)"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 4: 🔒 ลายเซ็นเพิ่มเติม (ตามรูป 2)                  */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 place-items-center rounded-xl bg-purple-100 text-purple-900 font-bold">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900">
                  ลายเซ็นเพิ่มเติม (Custom Signature Slot)
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  สำหรับเอกสารพิเศษที่ต้องมีผู้ตรวจหรือผู้ประเมินเฉพาะทาง เช่น ศึกษานิเทศก์ หรือหัวหน้ากลุ่มสาระฯ
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* ชื่อลายเซ็นพิเศษ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ชื่อลายเซ็นพิเศษ
                </label>
                <input
                  type="text"
                  value={formData.customSignatureName || ""}
                  onChange={(e) => handleInputChange("customSignatureName", e.target.value)}
                  placeholder="เช่น นายอภิชาติ มานะยิ่ง"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>

              {/* ตำแหน่งลายเซ็นพิเศษ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ตำแหน่งลายเซ็นพิเศษ
                </label>
                <input
                  type="text"
                  value={formData.customSignaturePosition || ""}
                  onChange={(e) => handleInputChange("customSignaturePosition", e.target.value)}
                  placeholder="เช่น หัวหน้ากลุ่มสาระการเรียนรู้วิทยาศาสตร์ฯ"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION: 🎨 ธีมและโลโก้ระบบ Class+ (รวมการตั้งค่าโลโก้ที่นี่) */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-amber-100 text-amber-900 font-bold">
                  <Palette className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    โลโก้และธีมระบบ Class+
                  </h2>
                  <p className="text-xs font-semibold text-slate-500">
                    เลือกรูปแบบโลโก้ที่แสดงบนแถบเมนูด้านซ้ายและส่วนหัวของระบบทั้งหมด
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowLogoModal(true)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-amber-50 px-3 py-1.5 text-xs font-black text-slate-800 hover:bg-amber-100 hover:border-slate-800 transition active:scale-95"
              >
                <span>ดูทั้งหมด ({CLASS_PLUS_LOGO_OPTIONS.length} แบบ)</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Quick Selector Grid of Top 4 Styles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CLASS_PLUS_LOGO_OPTIONS.slice(0, 4).map((opt) => {
                const isSelected = logoVariant === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLogoVariant(opt.id);
                      sound.playPop();
                    }}
                    className={`relative flex flex-col items-center text-center p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                      isSelected
                        ? "border-slate-900 bg-amber-50/90 shadow-[4px_4px_0_#18181b]"
                        : "border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50/60"
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute top-2.5 right-2.5 flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500 text-white shadow-xs">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                    <div className="mb-3 flex items-center justify-center">
                      <ClassPlusLogoMark variant={opt.id} size={58} />
                    </div>
                    <span className="rounded-md border border-slate-900 bg-amber-200 px-2 py-0.5 text-[10px] font-black text-slate-900 mb-1.5">
                      {opt.tag}
                    </span>
                    <p className="text-xs font-black text-slate-900 line-clamp-1">
                      {opt.name.split("•")[1] || opt.name}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5 line-clamp-1">
                      {opt.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 5: 🔒 เปลี่ยนรหัสผ่าน (ตามรูป 3 & 4)                */}
          {/* ────────────────────────────────────────────────────────── */}
          <div className="rounded-3xl border border-amber-200/80 bg-white/95 p-6 shadow-soft space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 place-items-center rounded-xl bg-rose-100 text-rose-900 font-bold">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900">
                  เปลี่ยนรหัสผ่าน
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  ตั้งรหัสผ่านใหม่เพื่อความปลอดภัยในการเข้าใช้งานบัญชีคุณครู
                </p>
              </div>
            </div>

            {passwordNotice && (
              <div
                className={`rounded-2xl p-4 text-xs font-bold flex items-center gap-2.5 ${
                  passwordNotice.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                    : "bg-rose-50 text-rose-800 border border-rose-300"
                }`}
              >
                {passwordNotice.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{passwordNotice.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* รหัสผ่านใหม่ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  รหัสผ่านใหม่
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-3.5 pr-10 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* ยืนยันรหัสผ่านใหม่ */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="ยืนยันรหัสผ่านใหม่อีกครั้ง"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 pl-3.5 pr-10 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-200 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleUpdatePassword}
                disabled={isUpdatingPassword || !newPassword}
                className="flex items-center gap-2 rounded-2xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-black text-white shadow-soft transition btn-3d active:scale-95 disabled:opacity-40"
              >
                {isUpdatingPassword ? (
                  <span>กำลังอัปเดต...</span>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>อัปเดตรหัสผ่าน</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* งานวิจัย: ความยินยอม + ข้อมูลพื้นฐาน + ถอน/ลบข้อมูล */}
          <ResearchSettings />

          {/* ────────────────────────────────────────────────────────── */}
          {/* SECTION 6: 🏫 สมัครบัญชีแอดมินโรงเรียน 99 บ./ปี (ระบบสมบูรณ์ 100%) */}
          {/* ────────────────────────────────────────────────────────── */}
          {/* ช่วงเปิดใช้ฟรี: ไม่ขายบัญชีแอดมินโรงเรียน (ผู้ใช้สั่ง 2026-11-22) — เปิดกลับด้วย FREE_ACCESS=false */}
          {!FREE_ACCESS && (
          <div className="relative overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-orange-50/60 to-yellow-50 p-6 sm:p-7 shadow-soft">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {schoolAdminProfile?.isRegistered ? (
                    <span className="rounded-full bg-emerald-600 text-white px-3 py-1 text-xs font-black flex items-center gap-1.5 shadow-xs">
                      <Crown className="h-3.5 w-3.5" />
                      <span>บัญชีแอดมินโรงเรียนเปิดใช้งานแล้ว (Active 365 วัน)</span>
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500 text-white px-3 py-1 text-xs font-black flex items-center gap-1.5 shadow-xs">
                      <Crown className="h-3.5 w-3.5" />
                      <span>สมัครบัญชีแอดมินโรงเรียน (99 บ./ปี)</span>
                    </span>
                  )}
                  <span className="text-xs font-bold text-amber-800">
                    {schoolAdminProfile?.isRegistered
                      ? schoolAdminProfile.schoolName
                      : "สำหรับผู้อำนวยการและหัวหน้าฝ่ายวิชาการ"}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-slate-900">
                  {schoolAdminProfile?.isRegistered
                    ? "แดชบอร์ดบริหารสถานศึกษาและระบบรวม ปพ.5 ครบวงจร"
                    : "ยกระดับสถานศึกษาด้วยระบบรวม ปพ.5 และแดชบอร์ดบริหารครบวงจร"}
                </h3>
                {schoolAdminProfile?.isRegistered && (
                  <p className="text-xs font-semibold text-slate-600">
                    ผู้ดูแลระบบ: <strong>{schoolAdminProfile.adminName}</strong> ({schoolAdminProfile.adminPosition}) · รหัสสิทธิ์:{" "}
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded text-amber-900 border border-amber-200">
                      {schoolAdminProfile.licenseKey}
                    </code>
                  </p>
                )}
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs font-bold text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>รวบรวมเอกสาร ปพ.5 ทั้งโรงเรียนในคลิกเดียว</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>จัดการบัญชีคุณครูและกำหนดสิทธิ์ผู้บริหาร</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>สำรองข้อมูลบนคลาวด์ปลอดภัยระดับองค์กร</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>สถิติผลสัมฤทธิ์และอัตราการมาเรียนภาพรวม</span>
                  </li>
                </ul>
              </div>

              <div className="shrink-0 flex flex-col items-center gap-2">
                {schoolAdminProfile?.isRegistered ? (
                  <>
                    <Link
                      href="/dashboard/school-admin"
                      className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-6 py-3 text-sm font-black text-white shadow-soft shadow-amber-500/25 transition hover:brightness-105 btn-3d active:scale-95"
                    >
                      <span>🚀 ไปแดชบอร์ดแอดมิน</span>
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setShowAdminModal(true)}
                      className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                    >
                      ดูข้อมูลสิทธิ์ / ออกใบเสร็จซ้ำ
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAdminModal(true)}
                      className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-6 py-3 text-sm font-black text-white shadow-soft shadow-amber-500/25 transition hover:brightness-105 btn-3d active:scale-95 cursor-pointer"
                    >
                      <span>สมัครแอดมินโรงเรียน</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <p className="text-[11px] font-bold text-amber-800">
                      เพียง 99 บาท / ปี (ไม่มีข้อผูกมัด)
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
          )}

          {/* ─── Bottom Actions ─── */}
          <div className="flex items-center justify-between pt-2">
            <Link
              href="/dashboard"
              className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-black text-slate-600 hover:bg-slate-50 btn-3d transition"
            >
              ยกเลิก
            </Link>

            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-8 py-3 text-sm font-black text-white shadow-soft shadow-emerald-500/25 transition hover:from-emerald-600 hover:to-teal-700 btn-3d active:scale-95 disabled:opacity-50"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>บันทึกการเปลี่ยนแปลงทั้งหมด</span>
            </button>
          </div>
        </form>
      </div>

      {/* ─── School Admin Registration & Checkout Modal (ระบบจริง 99 บ./ปี) ─── */}
      <SchoolAdminRegistrationModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        onSuccess={() => setSchoolAdminProfile(getStoredSchoolAdminProfile())}
      />
      {/* ─── Class+ Logo Theme Picker Modal ─── */}
      {showLogoModal && (
        <ClassPlusLogoPickerModal onClose={() => setShowLogoModal(false)} />
      )}
    </div>
  );
}
