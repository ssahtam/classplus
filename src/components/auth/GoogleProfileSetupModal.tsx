"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, School, User, Check, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setTeacherProfile, getUserEnteredSchoolName } from "@/lib/teacher-profile";
import { sound } from "@/lib/sound";

const SETUP_DISMISSED_KEY = "teacher_hub_google_setup_completed_v1";

export function GoogleProfileSetupModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [prefix, setPrefix] = useState("ครู");
  const [fullName, setFullName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [affiliation, setAffiliation] = useState("การศึกษาขั้นพื้นฐาน");
  const [gender, setGender] = useState<"female" | "male">("female");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // ตรวจสอบว่าเคยตั้งค่าหรือเคยกดข้ามไปแล้วหรือไม่
    try {
      const alreadyCompleted = localStorage.getItem(SETUP_DISMISSED_KEY);
      if (alreadyCompleted) return;

      const supabase = createClient();
      void supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) return;

        // ตรวจสอบว่าเป็นผู้ใช้ Google หรือยังไม่มีข้อมูลโรงเรียน
        const isGoogle = user.app_metadata.provider === "google";
        const meta = user.user_metadata || {};
        // DOC-6D: ค่าตัวอย่างในโปรไฟล์ไม่นับว่าครูกรอกข้อมูลโรงเรียนแล้ว
        const hasFullInfo = meta.school_name || getUserEnteredSchoolName();

        // ถ้าเข้าด้วย Google และยังไม่เคยกรอกข้อมูลโรงเรียน ให้เปิด Modal
        if (isGoogle && !hasFullInfo) {
          const googleName = meta.full_name || meta.name || "";
          setFullName(googleName);
          setIsOpen(true);
        }
      });
    } catch {
      /* ignore */
    }
  }, []);

  const handleClose = () => {
    try {
      localStorage.setItem(SETUP_DISMISSED_KEY, "true");
    } catch {
      /* ignore */
    }
    setIsOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const supabase = createClient();
      const politeParticle = gender === "male" ? "ครับ" : "ค่ะ";

      // 1. อัปเดต User Metadata ใน Supabase Auth
      await supabase.auth.updateUser({
        data: {
          teacher_prefix: prefix,
          full_name: fullName.trim() || undefined,
          school_name: schoolName.trim() || undefined,
          affiliation: affiliation.trim() || undefined,
          gender,
        },
      });

      // 2. อัปเดต Teacher Profile ลงใน LocalStorage ผ่าน helper
      setTeacherProfile({
        // DOC-6D: ไม่กรอก → ว่าง (ห้ามบันทึกชื่อโรงเรียน/สังกัดสำรองเป็นข้อมูลจริง)
        displayName: `${prefix}${fullName.trim() || "คุณครู"}`,
        fullName: fullName.trim(),
        schoolName: schoolName.trim(),
        affiliation: affiliation.trim(),
        gender,
        politeParticle,
      });

      sound.playWin();
      handleClose();
    } catch (err) {
      console.warn("Failed to update Google user profile:", err);
      handleClose();
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 15 }}
          transition={{ type: "spring", stiffness: 350, damping: 25 }}
          className="relative w-full max-w-lg overflow-hidden rounded-[2rem] bg-white p-6 sm:p-8 shadow-2xl border border-amber-100"
        >
          {/* ป้ายด้านบน */}
          <div className="flex items-center justify-between pb-4 border-b border-amber-100/60">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-400 text-white shadow-md">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base sm:text-lg font-black text-amber-950">
                  ยินดีต้อนรับคุณครูสู่ Class+!
                </h3>
                <p className="text-xs text-amber-800/80">ตั้งค่าข้อมูลเบื้องต้นเพื่อปรับแต่งห้องเรียนของคุณ</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition"
              title="ปิด"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4 pt-5">
            {/* คำนำหน้า และ ชื่อ-นามสกุล */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                คำนำหน้าและชื่อ-นามสกุลของคุณครู
              </label>
              <div className="flex gap-2">
                <select
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
                >
                  <option value="ครู">ครู</option>
                  <option value="คุณครู">คุณครู</option>
                  <option value="นาย">นาย</option>
                  <option value="นาง">นาง</option>
                  <option value="นางสาว">นางสาว</option>
                  <option value="อ.">อ.</option>
                  <option value="ดร.">ดร.</option>
                </select>
                <div className="relative flex-1">
                  <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="ชื่อ - นามสกุล"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* เพศสำหรับคำลงท้าย */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                คำลงท้ายของคุณครู (สำหรับข้อความต้อนรับและให้กำลังใจ)
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setGender("female")}
                  className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition ${
                    gender === "female"
                      ? "border-pink-300 bg-pink-50 text-pink-700 font-black shadow-xs ring-2 ring-pink-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  👩🏻‍🏫 ครูผู้หญิง (ลงท้าย &ldquo;ค่ะ&rdquo;)
                </button>
                <button
                  type="button"
                  onClick={() => setGender("male")}
                  className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition ${
                    gender === "male"
                      ? "border-sky-300 bg-sky-50 text-sky-700 font-black shadow-xs ring-2 ring-sky-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  👨🏻‍🏫 ครูผู้ชาย (ลงท้าย &ldquo;ครับ&rdquo;)
                </button>
              </div>
            </div>

            {/* ชื่อโรงเรียน */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ชื่อโรงเรียน / สถานศึกษา
              </label>
              <div className="relative">
                <School className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="เช่น โรงเรียนอนุบาลเชียงใหม่"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
                />
              </div>
            </div>

            {/* สังกัด */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                หน่วยงานสังกัด
              </label>
              <select
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
              >
                <option value="การศึกษาขั้นพื้นฐาน">สถานศึกษาขั้นพื้นฐาน (รัฐบาล)</option>
                <option value="การศึกษาเอกชน">สถานศึกษาเอกชน</option>
                <option value="การศึกษาท้องถิ่น">สถานศึกษาองค์กรปกครองส่วนท้องถิ่น / เทศบาล</option>
                <option value="โรงเรียนสาธิต">โรงเรียนสาธิตมหาวิทยาลัย</option>
                <option value="อื่นๆ">อื่นๆ</option>
              </select>
            </div>

            {/* ปุ่มกด */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100 transition"
              >
                ข้ามไปก่อน (แก้ไขทีหลังได้ในโปรไฟล์)
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 px-6 py-2.5 text-xs font-black text-white shadow-md transition hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{loading ? "กำลังบันทึก..." : "บันทึกและเริ่มสอนทันที ✨"}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
