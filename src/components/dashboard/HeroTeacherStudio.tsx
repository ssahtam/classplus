"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  Sparkles,
  RefreshCw,
  MousePointerClick,
  Pencil,
  Award,
  Star,
  Calendar,
  Check,
  X,
} from "lucide-react";
import { getTeacherAvatar } from "@/lib/teacher-avatars";
import {
  getDefaultTeacherProfile,
  getStoredTeacherProfile,
  saveStoredTeacherProfile,
  subscribeTeacherProfile,
  getTeacherStickerByGender,
  useTeacherProfile,
  type TeacherProfileData,
} from "@/lib/teacher-profile";
import { createClient } from "@/lib/supabase/client";
import { sound } from "@/lib/sound";

type TeacherPoseIndex =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16;

const POSE_SPEECH: Record<
  TeacherPoseIndex,
  { shortLabel: string; speechFemale: string; speechMale: string }
> = {
  1: {
    shortLabel: "ถือหนังสือพร้อมสอน",
    speechFemale: "วันนี้เรามาสนุกกับบทเรียนใหม่กันนะคะ! 📚",
    speechMale: "วันนี้เรามาสนุกกับบทเรียนใหม่กันนะครับ! 📚",
  },
  2: {
    shortLabel: "ชูกำปั้นฮึกเหิม",
    speechFemale: "พร้อมลุยคาบเรียนวันนี้กันเต็มร้อยเลยค่ะ! 💪✨",
    speechMale: "พร้อมลุยคาบเรียนวันนี้กันเต็มร้อยเลยครับ! 💪✨",
  },
  3: {
    shortLabel: "ครุ่นคิดวิเคราะห์",
    speechFemale: "เอ๊ะ... ข้อนี้ใครตอบครูได้บ้างเอ่ย? 🤔",
    speechMale: "เอ๊ะ... ข้อนี้ใครตอบครูได้บ้างครับ? 🤔",
  },
  4: {
    shortLabel: "กอดอกภูมิใจ",
    speechFemale: "ห้องเรียนของเราเก่งและตั้งใจเรียนทุกคนเลยค่ะ! 🌟",
    speechMale: "ห้องเรียนของเราเก่งและตั้งใจเรียนทุกคนเลยครับ! 🌟",
  },
  5: {
    shortLabel: "เปิดตำราค้นคว้า",
    speechFemale: "เตรียมแผนการสอน 10 องค์ประกอบพร้อมแล้วค่ะ 📖",
    speechMale: "เตรียมแผนการสอน 10 องค์ประกอบพร้อมแล้วครับ 📖",
  },
  6: {
    shortLabel: "ครูดิจิทัลยุคใหม่",
    speechFemale: "เช็คชื่อและให้ดาวผ่านสมาร์ตโฟนได้ทันทีเลยค่ะ! 📱",
    speechMale: "เช็คชื่อและให้ดาวผ่านสมาร์ตโฟนได้ทันทีเลยครับ! 📱",
  },
  7: {
    shortLabel: "ขยับแว่นปิ๊งไอเดีย",
    speechFemale: "วันนี้จะสุ่มวงล้อหาผู้โชคดีคนไหนดีน้า? 🎡",
    speechMale: "วันนี้จะสุ่มวงล้อหาผู้โชคดีคนไหนดีน้า? 🎡",
  },
  8: {
    shortLabel: "ชูสองนิ้วขยิบตา",
    speechFemale: "สู้ๆ นะคะคุณครูและนักเรียนทุกคน เยี่ยมมาก! ✌️",
    speechMale: "สู้ๆ นะครับคุณครูและนักเรียนทุกคน เยี่ยมมาก! ✌️",
  },
  9: {
    shortLabel: "ถือตำราทักทาย",
    speechFemale: "เปิดหนังสือหน้าต่อไปพร้อมกันเลยนะคะเด็กๆ 📘",
    speechMale: "เปิดหนังสือหน้าต่อไปพร้อมกันเลยนะครับเด็กๆ 📘",
  },
  10: {
    shortLabel: "เชียร์นักเรียนสุดใจ",
    speechFemale: "เก่งมากเลยค่ะ ตอบถูกกันยกห้องเลย! 🎉",
    speechMale: "เก่งมากเลยครับ ตอบถูกกันยกห้องเลย! 🎉",
  },
  11: {
    shortLabel: "เอ๊ะสงสัยจัง",
    speechFemale: "หืม... การบ้านกลุ่มนี้ส่งครบหรือยังน้า? 🧐",
    speechMale: "หืม... การบ้านกลุ่มนี้ส่งครบหรือยังน้า? 🧐",
  },
  12: {
    shortLabel: "กอดอกยิ้มใจดี",
    speechFemale: "เห็นเด็กๆ ตั้งใจเรียน ครูก็ชื่นใจที่สุดเลยค่ะ 💖",
    speechMale: "เห็นเด็กๆ ตั้งใจเรียน ครูก็ชื่นใจที่สุดเลยครับ 💖",
  },
  13: {
    shortLabel: "อ่านนิทานสนุก",
    speechFemale: "คาบนี้มีกิจกรรมเกมห้องเรียนสนุกๆ รออยู่นะคะ! 🎮",
    speechMale: "คาบนี้มีกิจกรรมเกมห้องเรียนสนุกๆ รออยู่นะครับ! 🎮",
  },
  14: {
    shortLabel: "เช็คชื่อออนไลน์",
    speechFemale: "สแกน QR เช็คชื่อเข้าเรียนเรียบร้อยครบทุกคนค่ะ ✅",
    speechMale: "สแกน QR เช็คชื่อเข้าเรียนเรียบร้อยครบทุกคนครับ ✅",
  },
  15: {
    shortLabel: "กุมขมับงานตรึม",
    speechFemale: "เอกสาร ปพ.5 กับ วPA ให้ระบบช่วยสรุปแป๊บเดียวเสร็จค่ะ! 😅",
    speechMale: "เอกสาร ปพ.5 กับ วPA ให้ระบบช่วยสรุปแป๊บเดียวเสร็จครับ! 😅",
  },
  16: {
    shortLabel: "ชูสองนิ้วยิ้มตาหยี",
    speechFemale: "แจกพลังบวกให้ทุกคนในห้องเรียนเลยนะคะ เย้! 🌈✌️",
    speechMale: "แจกพลังบวกให้ทุกคนในห้องเรียนเลยนะครับ เย้! 🌈✌️",
  },
};

const RANK_PRESETS = [
  "Lv. 12 ครูชำนาญการ",
  "Lv. 15 ครูชำนาญการพิเศษ",
  "Lv. 10 ครูผู้ช่วย",
  "Lv. 20 ครูเชี่ยวชาญ",
  "ครูประจำชั้นดีเด่น",
];

/**
 * รูปคุณครูที่เปลี่ยนเพศ (หญิง/ชาย) ตามที่เลือกแบบเรียลไทม์ทั่วทั้งเว็บ
 */
export function GenderAwareTeacherImg({
  pose,
  alt,
  className,
}: {
  pose: number | string;
  alt: string;
  className?: string;
}) {
  const { profile } = useTeacherProfile();
  const src = getTeacherStickerByGender(pose, profile.gender);
  return <img src={src} alt={alt} className={className} />;
}

export function HeroWelcomeHeader({ initialName }: { initialName: string }) {
  const [profile, setProfile] = useState<TeacherProfileData>(() =>
    getDefaultTeacherProfile(initialName)
  );
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftParticle, setDraftParticle] = useState<"ครับ" | "ค่ะ">(profile.politeParticle);
  const [draftRank, setDraftRank] = useState(profile.rankTitle);
  const [draftGender, setDraftGender] = useState<"female" | "male">(profile.gender);
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const loaded = getStoredTeacherProfile(initialName);
    setProfile(loaded);
    return subscribeTeacherProfile((updated) => {
      setProfile(updated);
    });
  }, [initialName]);

  const openEditor = () => {
    setDraftName(profile.displayName);
    setDraftParticle(profile.politeParticle);
    setDraftRank(profile.rankTitle);
    setDraftGender(profile.gender);
    setIsEditing(true);
    sound.playPop();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const nextProfile: TeacherProfileData = {
      displayName: draftName.trim() || "สมศรี",
      politeParticle: draftParticle,
      rankTitle: draftRank.trim() || "Lv. 12 ครูชำนาญการ",
      schoolSubtext: `${draftRank.replace(/^Lv\.\s*\d+\s*/i, "")} • ครูมืออาชีพ`,
      gender: draftGender,
    };
    saveStoredTeacherProfile(nextProfile);
    setProfile(nextProfile);

    // พยายามบันทึกลง Supabase user_metadata ด้วยหากล็อกอินอยู่
    try {
      const supabase = createClient();
      await supabase.auth.updateUser({
        // DOC-6D1: ชื่อแสดงผลไม่ใช่ชื่อทางการ — เขียนลง display_name (full_name ใช้เป็นชื่อผู้จัดทำในเอกสาร)
        data: { display_name: nextProfile.displayName },
      });
    } catch {
      /* fallback localStorage */
    }

    setSaving(false);
    setIsEditing(false);
    sound.playWin();
  };

  return (
    <>
      <div className="space-y-4">
        {/* Subtle Category Pill */}
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-100/90 px-3.5 py-1 text-xs font-black text-amber-900 border border-amber-200/90 shadow-2xs">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          <span>ระบบจัดการห้องเรียน & AI การสอนอัจฉริยะ 2569</span>
        </div>

        {/* Clean Modern Heading */}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl leading-tight text-slate-900">
            สวัสดี{profile.politeParticle}, คุณครู{profile.displayName || "สมศรี"}
            <Sparkles className="inline-block ml-2.5 h-7 w-7 text-amber-500 animate-pulse-subtle" />
          </h1>

          <button
            type="button"
            onClick={openEditor}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-200/80 bg-white/90 px-3 py-1.5 text-xs font-black text-slate-700 shadow-2xs transition hover:bg-amber-50 hover:text-amber-800 active:scale-95"
            title="แก้ไขชื่อแสดงผลและข้อมูลคุณครู"
          >
            <Pencil className="h-3.5 w-3.5 text-amber-500" />
            <span>แก้ไขชื่อ</span>
          </button>
        </div>

        {/* Concise Description */}
        <p className="text-sm font-semibold leading-relaxed text-slate-600 sm:text-base max-w-xl">
          ยินดีต้อนรับสู่ Class+ ห้องเรียนอัจฉริยะ! จัดการห้องเรียน เช็คชื่อ สุ่มชื่อด้วยวงล้อ 3D เกมตอบคำถามสด Arena และบันทึกคะแนน ปพ.5 ได้ครบจบในที่เดียว
        </p>

        {/* Minimal Teacher Info Tags */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={openEditor}
            className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-100/80 px-3 py-1.5 text-xs font-black text-amber-900 shadow-2xs transition hover:bg-amber-200/80 active:scale-95"
            title="คลิกเพื่อเปลี่ยนวิทยฐานะ"
          >
            <Award className="h-3.5 w-3.5 text-amber-600" />
            <span>วิทยฐานะ:</span>
            <span className="font-bold text-amber-950">
              {profile.rankTitle || "ครูชำนาญการ"}
            </span>
          </button>

          <div className="flex items-center gap-1.5 rounded-xl bg-white/80 border border-slate-200/80 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>ดาวห้องเรียน:</span>
            <span className="font-black text-slate-900 tabular-nums">
              1,420 ดวง
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-white/80 border border-slate-200/80 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs">
            <Calendar className="h-3.5 w-3.5 text-amber-600" />
            <span>ตารางสอนวันนี้:</span>
            <span className="font-black text-slate-900">
              3 คาบ (ประจำวัน)
            </span>
          </div>
        </div>
      </div>

      {/* Modal แก้ไขชื่อครูและตำแหน่งวิทยฐานะ (Mounted via Portal) */}
      {mounted && isEditing && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-amber-200 bg-white text-slate-800 shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Pencil className="h-5 w-5" />
                <h3 className="text-lg font-black">ตั้งค่าชื่อแสดงผลและข้อมูลคุณครู</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-black/20 text-white hover:bg-black/35"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-black text-slate-700">
                  ชื่อคุณครูที่ต้องการแสดง (ไม่ต้องพิมพ์คำว่า &ldquo;ครู&rdquo; นำหน้า)
                </label>
                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-amber-100 px-3 py-2.5 text-sm font-black text-amber-900">
                    ครู
                  </span>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="เช่น สมศรี, มานะ, กานดา"
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-black text-slate-700">
                    คำทักทาย
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["ค่ะ", "ครับ"] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => {
                          setDraftParticle(pt);
                          setDraftGender(pt === "ค่ะ" ? "female" : "male");
                        }}
                        className={`rounded-xl py-2 text-xs font-black transition ${
                          draftParticle === pt
                            ? "bg-amber-500 text-white shadow-xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        สวัสดี{pt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-black text-slate-700">
                    ตัวละครครูหลัก
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftGender("female");
                        setDraftParticle("ค่ะ");
                      }}
                      className={`rounded-xl py-2 text-xs font-black transition ${
                        draftGender === "female"
                          ? "bg-pink-500 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      👩‍🏫 ครูหญิง
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftGender("male");
                        setDraftParticle("ครับ");
                      }}
                      className={`rounded-xl py-2 text-xs font-black transition ${
                        draftGender === "male"
                          ? "bg-sky-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      👨‍🏫 ครูชาย
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black text-slate-700">
                  ตำแหน่ง / วิทยฐานะ
                </label>
                <input
                  type="text"
                  value={draftRank}
                  onChange={(e) => setDraftRank(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {RANK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDraftRank(preset)}
                      className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-emerald-500 transition"
                >
                  <Check className="h-4 w-4" />
                  <span>{saving ? "กำลังบันทึก..." : "บันทึกชื่อครู"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

import { SimsTeacher3D } from "@/components/character/SimsTeacher3D";

export function HeroTeacherStudio({ teacherName }: { teacherName: string }) {
  const [profile, setProfile] = useState<TeacherProfileData>(() =>
    getDefaultTeacherProfile(teacherName)
  );

  useEffect(() => {
    setProfile(getStoredTeacherProfile(teacherName));
    if (typeof window !== "undefined") {
      // Clear legacy model modes so 3D Sims is always active
      localStorage.removeItem("teacher_avatar_model_mode");
    }
    return subscribeTeacherProfile((updated) => {
      setProfile(updated);
    });
  }, [teacherName]);

  return (
    <div className="relative flex flex-col items-center justify-center text-center py-1 px-1">
      {/* ─── Teacher Avatar (มาสคอตครู Class+ หันตามเมาส์ 9 ทิศ สลับครูหญิง/ชาย) ─── */}
      <SimsTeacher3D
        size="md"
        teacherName={profile.displayName}
        initialGender={profile.gender}
        showSpeech={true}
        showBadge={false}
        showModelSelector={false}
        defaultModelMode="mascot"
      />
    </div>
  );
}

