"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Upload,
  Sparkles,
  Trash2,
  Crown,
  Heart,
  Zap,
  Check,
  ImageIcon,
} from "lucide-react";
import { sound } from "@/lib/sound";
import {
  getStoredTeacherProfile,
  saveStoredTeacherProfile,
  subscribeTeacherProfile,
  type TeacherProfileData,
} from "@/lib/teacher-profile";

export type ProfileFrameTheme = "royal_gold" | "sweet_blossom" | "cyber_glass";

export interface TeacherProfileFrameProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  teacherName?: string;
  onPhotoUploaded?: (photoUrl: string | null) => void;
  onFrameClick?: () => void;
}

const CHEER_MESSAGES = [
  "✨ +10 พลังใจคุณครูคนเก่ง!",
  "⭐ รอยยิ้มสดใส พร้อมลุยสอนทั้งวัน!",
  "💖 คุณครูคือหัวใจของห้องเรียนนะคะ!",
  "👑 สวยงาม สง่างาม สมเกียรติครูไทย!",
  "🎉 นวัตกรรมห้องเรียนยุคใหม่!",
];

export function TeacherProfileFrame({
  className = "",
  size = "md",
  teacherName = "สมศรี",
  onPhotoUploaded,
  onFrameClick,
}: TeacherProfileFrameProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [frameTheme, setFrameTheme] = useState<ProfileFrameTheme>("royal_gold");
  const [cheerPops, setCheerPops] = useState<{ id: number; text: string }[]>([]);
  const [isHovered, setIsHovered] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Load existing photo from localStorage or profile
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTheme = localStorage.getItem("teacher_profile_frame_theme");
      if (savedTheme === "royal_gold" || savedTheme === "sweet_blossom" || savedTheme === "cyber_glass") {
        setFrameTheme(savedTheme as ProfileFrameTheme);
      }
      const savedPhoto = localStorage.getItem("teacher_custom_profile_photo");
      if (savedPhoto) {
        setPhotoUrl(savedPhoto);
      } else {
        const profile = getStoredTeacherProfile(teacherName);
        if (profile.avatarPhotoUrl) {
          setPhotoUrl(profile.avatarPhotoUrl);
        }
      }
    }

    const unsubscribe = subscribeTeacherProfile((profile) => {
      if (profile.avatarPhotoUrl) {
        setPhotoUrl(profile.avatarPhotoUrl);
      }
    });

    return () => unsubscribe();
  }, [teacherName]);

  const handleThemeChange = (theme: ProfileFrameTheme) => {
    sound.playPop();
    setFrameTheme(theme);
    if (typeof window !== "undefined") {
      localStorage.setItem("teacher_profile_frame_theme", theme);
    }
  };

  // Image Upload & Resizing via Canvas
  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setIsProcessing(true);
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            // Resize to max 800x800 for optimal crispness & compact storage
            const maxDim = 800;
            let width = img.width;
            let height = img.height;

            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.88);

              setPhotoUrl(compressedDataUrl);
              if (typeof window !== "undefined") {
                try {
                  localStorage.setItem("teacher_custom_profile_photo", compressedDataUrl);
                  const currentProfile = getStoredTeacherProfile(teacherName);
                  saveStoredTeacherProfile({
                    ...currentProfile,
                    avatarPhotoUrl: compressedDataUrl,
                  });
                } catch (err) {
                  console.warn("Storage quota exceeded, storing only in memory", err);
                }
              }
              onPhotoUploaded?.(compressedDataUrl);
              sound.playStarChime();
            }
          } catch (err) {
            console.error("Failed to process image canvas", err);
          } finally {
            setIsProcessing(false);
          }
        };
        img.onerror = () => {
          console.error("Failed to decode uploaded image");
          setIsProcessing(false);
        };
        img.src = reader.result as string;
      };
      reader.onerror = () => {
        setIsProcessing(false);
      };
      reader.readAsDataURL(file);

      // Reset file input value so same file can be re-selected if desired
      e.target.value = "";
    },
    [teacherName, onPhotoUploaded]
  );

  const handleRemovePhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playPop();
    setPhotoUrl(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("teacher_custom_profile_photo");
      const currentProfile = getStoredTeacherProfile(teacherName);
      saveStoredTeacherProfile({
        ...currentProfile,
        avatarPhotoUrl: "",
      });
    }
    onPhotoUploaded?.(null);
  };

  const handleCardClick = () => {
    sound.playStarChime();
    onFrameClick?.();

    // Trigger floating cheer text
    const msg = CHEER_MESSAGES[Math.floor(Math.random() * CHEER_MESSAGES.length)];
    const newPop = { id: Date.now(), text: msg };
    setCheerPops((prev) => [...prev.slice(-3), newPop]);
    setTimeout(() => {
      setCheerPops((prev) => prev.filter((p) => p.id !== newPop.id));
    }, 1800);
  };

  // Dimensions based on size prop
  const frameDimensions = {
    sm: "w-[240px] h-[320px]",
    md: "w-[290px] h-[390px] sm:w-[320px] sm:h-[420px]",
    lg: "w-[340px] h-[450px]",
    xl: "w-[380px] h-[490px]",
  }[size];

  // Theme Styles Configuration
  const themeConfig = {
    royal_gold: {
      outerBorder:
        "border-[3px] border-amber-400 bg-gradient-to-br from-amber-300 via-amber-100 to-amber-400 shadow-2xl shadow-amber-500/25",
      innerBezel:
        "border-2 border-amber-300/90 bg-gradient-to-br from-amber-50/95 via-white to-amber-100/70",
      accentBadge: "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-white shadow-amber-500/30",
      nameplateBg: "bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-white border border-amber-300/80 shadow-md shadow-amber-600/20",
      icon: Crown,
      label: "ทอง รอยัลโกลด์",
      glowColor: "from-amber-400/20 to-orange-400/20",
    },
    sweet_blossom: {
      outerBorder:
        "border-[3px] border-pink-300 bg-gradient-to-br from-pink-300 via-rose-100 to-pink-300 shadow-2xl shadow-pink-500/25",
      innerBezel:
        "border-2 border-pink-200/90 bg-gradient-to-br from-rose-50/95 via-white to-pink-50/80",
      accentBadge: "bg-gradient-to-r from-pink-500 via-rose-400 to-pink-500 text-white shadow-pink-500/30",
      nameplateBg: "bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 text-white border border-pink-200/80 shadow-md shadow-pink-600/20",
      icon: Heart,
      label: "พาสเทลซากุระ",
      glowColor: "from-pink-400/20 to-rose-300/20",
    },
    cyber_glass: {
      outerBorder:
        "border-[3px] border-sky-400 bg-gradient-to-br from-sky-400 via-indigo-200 to-purple-400 shadow-2xl shadow-sky-500/25",
      innerBezel:
        "border-2 border-sky-200/90 bg-gradient-to-br from-sky-50/95 via-white to-indigo-50/80",
      accentBadge: "bg-gradient-to-r from-sky-600 via-cyan-500 to-indigo-600 text-white shadow-sky-500/30",
      nameplateBg: "bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 text-white border border-sky-200/80 shadow-md shadow-indigo-600/20",
      icon: Zap,
      label: "ไซเบอร์โฮโล",
      glowColor: "from-sky-400/20 to-indigo-400/20",
    },
  }[frameTheme];

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      {/* Hidden File Input for Image Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Frame Theme Switcher Bar */}
      <div className="mb-2.5 flex items-center justify-center gap-1.5 rounded-full bg-white/90 p-1 border border-amber-200 shadow-2xs backdrop-blur-md z-10">
        {(["royal_gold", "sweet_blossom", "cyber_glass"] as const).map((t) => {
          const cfg = {
            royal_gold: { label: "👑 ลายทองรอยัลโกลด์", color: "text-amber-800" },
            sweet_blossom: { label: "🌸 ซากุระหวาน", color: "text-pink-800" },
            cyber_glass: { label: "💎 ไซเบอร์โฮโล", color: "text-sky-800" },
          }[t];
          const active = frameTheme === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => handleThemeChange(t)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs scale-102"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
              }`}
            >
              {cfg.label}
            </button>
          );
        })}
      </div>

      {/* Master Interactive Profile Card */}
      <motion.div
        whileHover={{ scale: 1.015 }}
        whileTap={{ scale: 0.985 }}
        onClick={handleCardClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`relative ${frameDimensions} cursor-pointer rounded-[2.5rem] p-3.5 transition-all duration-300 ${themeConfig.outerBorder}`}
      >
        {/* Subtle Ambient Glow */}
        <div
          className={`pointer-events-none absolute -inset-1 rounded-[2.8rem] bg-gradient-to-r ${themeConfig.glowColor} blur-xl opacity-70`}
        />

        {/* Inner Glass Bezel Container */}
        <div
          className={`relative h-full w-full rounded-[2rem] p-3.5 flex flex-col items-center justify-between overflow-hidden ${themeConfig.innerBezel}`}
        >
          {/* Top Ornate Embellishment Ribbons */}
          <div className="w-full flex items-center justify-between px-1">
            <span className="text-amber-500/80 text-xs font-black">✦ ✦</span>
            <div
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black shadow-xs ${themeConfig.accentBadge}`}
            >
              <Sparkles className="w-3 h-3" />
              <span>{themeConfig.label}</span>
            </div>
            <span className="text-amber-500/80 text-xs font-black">✦ ✦</span>
          </div>

          {/* Photo Display / Upload Area */}
          <div className="relative my-auto flex-1 w-full max-w-[240px] max-h-[280px] rounded-2xl overflow-hidden border-2 border-white shadow-inner bg-slate-100 flex items-center justify-center group">
            {photoUrl ? (
              <>
                <img
                  src={photoUrl}
                  alt={`รูปโปรไฟล์ครู ${teacherName}`}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {/* Subtle vignette lighting */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-white/10" />
              </>
            ) : (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="h-full w-full flex flex-col items-center justify-center p-4 text-center cursor-pointer bg-gradient-to-b from-amber-50/80 via-white to-amber-100/50 hover:bg-amber-100/80 transition-colors"
              >
                {/* Default Teacher Avatar Graphic */}
                <div className="relative mb-2 flex items-center justify-center">
                  <img
                    src="/teachers/teacher-female-1-trans.png?v=v9"
                    alt="ตัวอย่างรูปครู"
                    className="w-24 h-24 object-contain opacity-75"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="rounded-full bg-amber-500/90 text-white p-2.5 shadow-lg animate-bounce">
                      <Camera className="w-5 h-5" />
                    </span>
                  </div>
                </div>
                <span className="text-xs font-black text-amber-950">
                  แตะเพื่อใส่รูปโปรไฟล์คุณครู
                </span>
                <span className="text-[10px] font-bold text-amber-700/80 mt-0.5">
                  รองรับ PNG, JPG, WEBP
                </span>
              </div>
            )}

            {/* Quick Action Overlay (Change / Remove Photo) */}
            {photoUrl && (
              <motion.div
                initial={false}
                animate={{ opacity: isHovered ? 1 : 0 }}
                className="absolute inset-0 bg-black/40 backdrop-blur-2xs flex items-center justify-center gap-2 transition-opacity p-2"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/95 text-slate-900 px-3 py-1.5 text-xs font-black shadow-md hover:bg-white active:scale-95 transition"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-600" />
                  <span>เปลี่ยนรูป</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-500/90 text-white px-2.5 py-1.5 text-xs font-black shadow-md hover:bg-rose-600 active:scale-95 transition"
                  title="ลบรูปภาพออก"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {/* Processing Spinner */}
            {isProcessing && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-xs flex flex-col items-center justify-center">
                <span className="text-xs font-black text-amber-900 animate-pulse">
                  กำลังประมวลผลรูปภาพ...
                </span>
              </div>
            )}
          </div>

          {/* Bottom Royal Gold Nameplate */}
          <div
            className={`w-full mt-2 rounded-xl py-2 px-3 text-center transition-all ${themeConfig.nameplateBg}`}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-sm">👩‍🏫</span>
              <p className="text-xs sm:text-sm font-black tracking-wide truncate">
                ครู{teacherName}
              </p>
            </div>
            <p className="text-[10px] font-bold text-white/90 opacity-90 truncate mt-0.5">
              ★ ผู้ช่วยครูประจำห้องเรียน • รุ่นปี 2569
            </p>
          </div>
        </div>

        {/* Floating Upload Icon Button at Bottom Right */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/35 border-2 border-white hover:scale-110 active:scale-95 transition cursor-pointer"
          title="อัปโหลดรูปภาพของคุณครู"
        >
          <Camera className="w-4 h-4" />
        </button>

        {/* Floating Cheer Particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {cheerPops.map((pop) => (
            <motion.div
              key={pop.id}
              initial={{ opacity: 1, y: 120, scale: 0.8 }}
              animate={{ opacity: 0, y: -20, scale: 1.15 }}
              transition={{ duration: 1.6, ease: "easeOut" }}
              className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-pink-500 px-3.5 py-1 text-xs font-black text-white shadow-xl shadow-rose-500/30"
            >
              {pop.text}
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

export default TeacherProfileFrame;
