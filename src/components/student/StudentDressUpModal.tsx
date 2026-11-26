"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Sparkles,
  Dices,
  Check,
  Palette,
  Shirt,
  Smile,
  Crown,
  Briefcase,
  Layers,
  Save,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";

export type HairOrHatStyle =
  | "kinder-hat"
  | "spiky-boy"
  | "twin-tails"
  | "dino-hood"
  | "astro-helmet"
  | "crown-gold";

export type FaceExpressionStyle =
  | "thick-brows-grin"
  | "star-eyes"
  | "nerd-glasses"
  | "cheeky-wink"
  | "shocked-funny";

export type StudentOutfitStyle =
  | "kinder-smock"
  | "sailor-uniform"
  | "red-yellow-play"
  | "hero-cape"
  | "lab-coat";

export type StudentAccessoryStyle =
  | "randoseru"
  | "crayon-wand"
  | "trophy-star"
  | "cheering-fan"
  | "none";

export interface StudentCustomization {
  skinTone: string;
  hairOrHat: HairOrHatStyle;
  faceStyle: FaceExpressionStyle;
  outfitStyle: StudentOutfitStyle;
  accessory: StudentAccessoryStyle;
  bgColor: string;
}

export const HAIR_HAT_OPTIONS: { id: HairOrHatStyle; label: string; icon: string }[] = [
  { id: "kinder-hat", label: "หมวกอนุบาลสีเหลือง", icon: "👒" },
  { id: "spiky-boy", label: "ทรงผมตั้งสุดกวน", icon: "⚡" },
  { id: "twin-tails", label: "ผมแกละสองข้างซ่า", icon: "🎀" },
  { id: "dino-hood", label: "ฮู้ดไดโนเสาร์เขียว", icon: "🦖" },
  { id: "astro-helmet", label: "หมวกนักบินอวกาศ", icon: "🚀" },
  { id: "crown-gold", label: "มงกุฎแชมป์ทองคำ", icon: "👑" },
];

export const FACE_STYLE_OPTIONS: { id: FaceExpressionStyle; label: string; icon: string }[] = [
  { id: "thick-brows-grin", label: "คิ้วหนาสุดกวนยิ้มแฉ่ง", icon: "😄" },
  { id: "star-eyes", label: "ตาประกายดาวแก้มป่อง", icon: "🤩" },
  { id: "nerd-glasses", label: "แว่นกลมดอกเตอร์", icon: "🤓" },
  { id: "cheeky-wink", label: "ยักคิ้วหลิ่วตาสุดซ่า", icon: "😜" },
  { id: "shocked-funny", label: "หน้าเหวอสุดฮา", icon: "😲" },
];

export const OUTFIT_OPTIONS: { id: StudentOutfitStyle; label: string; icon: string }[] = [
  { id: "kinder-smock", label: "ชุดอนุบาลป้ายทานตะวัน", icon: "🌻" },
  { id: "sailor-uniform", label: "ชุดนักเรียนกะลาสี", icon: "⚓" },
  { id: "red-yellow-play", label: "เสื้อแดงเอี๊ยมเหลือง", icon: "🎒" },
  { id: "hero-cape", label: "ชุดซูเปอร์ฮีโร่ผ้าคลุม", icon: "🦸" },
  { id: "lab-coat", label: "เสื้อกาวน์นักวิทย์", icon: "🥼" },
];

export const ACCESSORY_OPTIONS: { id: StudentAccessoryStyle; label: string; icon: string }[] = [
  { id: "randoseru", label: "กระเป๋ารันโดเซลสะพาย", icon: "🎒" },
  { id: "crayon-wand", label: "แท่งสีเทียนยักษ์", icon: "🖍️" },
  { id: "trophy-star", label: "ดาวทองคำชนะเลิศ", icon: "⭐" },
  { id: "cheering-fan", label: "พัดเชียร์หน้าห้อง", icon: "🪭" },
  { id: "none", label: "ไม่ถือพร็อพ", icon: "❌" },
];

export const SKIN_TONE_OPTIONS = ["#FFE0BD", "#FFD1A4", "#F5C18E", "#E0A370"];
export const BG_COLOR_OPTIONS = ["#FDE047", "#7DD3FC", "#F9A8D4", "#86EFAC", "#C4B5FD", "#FDBA74"];

export const DEFAULT_STUDENT_CUSTOMIZATION: StudentCustomization = {
  skinTone: "#FFE0BD",
  hairOrHat: "kinder-hat",
  faceStyle: "thick-brows-grin",
  outfitStyle: "kinder-smock",
  accessory: "randoseru",
  bgColor: "#FDE047",
};

export function randomizeStudentCustomization(): StudentCustomization {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    skinTone: pick(SKIN_TONE_OPTIONS),
    hairOrHat: pick(HAIR_HAT_OPTIONS).id,
    faceStyle: pick(FACE_STYLE_OPTIONS).id,
    outfitStyle: pick(OUTFIT_OPTIONS).id,
    accessory: pick(ACCESSORY_OPTIONS).id,
    bgColor: pick(BG_COLOR_OPTIONS),
  };
}

/**
 * 🎨 Vector SVG Student Avatar (Quirky 90s Crayon Art Style)
 */
export const StudentAvatarRenderer: React.FC<{
  customization: StudentCustomization;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}> = ({ customization, size = "md", className = "" }) => {
  const sizeClasses = {
    sm: "w-11 h-11 rounded-xl border-2 shadow-[0_3px_0_#14110F]",
    md: "w-14 h-14 rounded-2xl border-[3px] shadow-[0_4px_0_#14110F]",
    lg: "w-20 h-20 rounded-2xl border-[3.5px] shadow-[0_6px_0_#14110F]",
    xl: "w-28 h-28 rounded-3xl border-4 shadow-[0_8px_0_#14110F]",
  }[size];

  const { skinTone, hairOrHat, faceStyle, outfitStyle, accessory, bgColor } = customization;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 border-[#14110F] overflow-hidden select-none transition-transform ${sizeClasses} ${className}`}
      style={{ backgroundColor: bgColor }}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
        {/* Subtle Halftone polka dots in Background */}
        <circle cx="18" cy="22" r="5" fill="rgba(255,255,255,0.45)" />
        <circle cx="102" cy="28" r="7" fill="rgba(255,255,255,0.45)" />
        <circle cx="16" cy="88" r="4" fill="rgba(255,255,255,0.35)" />

        {/* Back Prop / Randoseru Backpack */}
        {accessory === "randoseru" && (
          <g>
            <rect
              x="22"
              y="72"
              width="76"
              height="38"
              rx="10"
              fill="#EF233C"
              stroke="#14110F"
              strokeWidth="4"
            />
            <rect x="27" y="76" width="66" height="8" rx="4" fill="#FCA5A5" />
          </g>
        )}

        {/* Hero Cape Back */}
        {outfitStyle === "hero-cape" && (
          <path
            d="M22,78 L10,118 L110,118 L98,78 Z"
            fill="#EF233C"
            stroke="#14110F"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        )}

        {/* ==================== OUTFIT / BODY LAYER ==================== */}
        {outfitStyle === "kinder-smock" && (
          <g>
            <path
              d="M28,118 C28,88 92,88 92,118 Z"
              fill="#38BDF8"
              stroke="#14110F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M42,88 Q52,100 60,90 Q68,100 78,88"
              fill="#FFFFFF"
              stroke="#14110F"
              strokeWidth="3.5"
            />
            <circle cx="73" cy="105" r="7" fill="#FACC15" stroke="#14110F" strokeWidth="2.5" />
            <circle cx="73" cy="105" r="3" fill="#B45309" />
          </g>
        )}

        {outfitStyle === "sailor-uniform" && (
          <g>
            <path
              d="M28,118 C28,88 92,88 92,118 Z"
              fill="#1E3A8A"
              stroke="#14110F"
              strokeWidth="4"
            />
            <polygon
              points="40,88 60,108 80,88"
              fill="#FFFFFF"
              stroke="#14110F"
              strokeWidth="3.5"
            />
            <polygon
              points="54,102 66,102 60,116"
              fill="#EF233C"
              stroke="#14110F"
              strokeWidth="3"
            />
          </g>
        )}

        {outfitStyle === "red-yellow-play" && (
          <g>
            <path
              d="M26,118 C26,86 94,86 94,118 Z"
              fill="#EF233C"
              stroke="#14110F"
              strokeWidth="4"
            />
            <rect x="40" y="90" width="9" height="28" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
            <rect x="71" y="90" width="9" height="28" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
            <rect x="38" y="106" width="44" height="14" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
          </g>
        )}

        {outfitStyle === "hero-cape" && (
          <g>
            <path
              d="M28,118 C28,88 92,88 92,118 Z"
              fill="#2563EB"
              stroke="#14110F"
              strokeWidth="4"
            />
            <circle cx="60" cy="105" r="9" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
            <polygon points="61,98 55,106 61,106 58,112 66,104 60,104" fill="#EF233C" />
          </g>
        )}

        {outfitStyle === "lab-coat" && (
          <g>
            <path
              d="M26,118 C26,88 94,88 94,118 Z"
              fill="#FFFFFF"
              stroke="#14110F"
              strokeWidth="4"
            />
            <polygon points="48,88 60,118 72,88" fill="#10B981" stroke="#14110F" strokeWidth="3" />
            <path d="M60,94 L60,118" stroke="#14110F" strokeWidth="3" />
          </g>
        )}

        {/* ==================== QUIRKY POTATO-CHEEK HEAD LAYER ==================== */}
        <path
          d="M32,54 C30,36 44,28 60,28 C78,28 89,37 88,54 C96,58 97,76 84,83 C74,89 44,90 33,82 C21,75 23,57 32,54 Z"
          fill={skinTone}
          stroke="#14110F"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {/* Ears */}
        <circle cx="26" cy="62" r="7" fill={skinTone} stroke="#14110F" strokeWidth="3.5" />
        <circle cx="94" cy="62" r="7" fill={skinTone} stroke="#14110F" strokeWidth="3.5" />

        {/* Rosy Crayon Cheeks */}
        <ellipse cx="36" cy="70" rx="7" ry="4.5" fill="#FB7185" opacity="0.65" />
        <ellipse cx="84" cy="70" rx="7" ry="4.5" fill="#FB7185" opacity="0.65" />

        {/* ==================== FACE LAYER ==================== */}
        {faceStyle === "thick-brows-grin" && (
          <g>
            <path d="M36,44 Q45,36 53,44" fill="none" stroke="#14110F" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M67,44 Q75,36 84,44" fill="none" stroke="#14110F" strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="46" cy="55" r="5.5" fill="#14110F" />
            <circle cx="44" cy="53" r="2" fill="#FFFFFF" />
            <circle cx="74" cy="55" r="5.5" fill="#14110F" />
            <circle cx="72" cy="53" r="2" fill="#FFFFFF" />
            <path d="M47,68 Q60,82 73,68 Z" fill="#EF233C" stroke="#14110F" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M53,74 Q60,78 67,74" fill="none" stroke="#FCA5A5" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {faceStyle === "star-eyes" && (
          <g>
            <path d="M36,43 Q45,38 53,43" fill="none" stroke="#14110F" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M67,43 Q75,38 84,43" fill="none" stroke="#14110F" strokeWidth="5.5" strokeLinecap="round" />
            <circle cx="46" cy="55" r="6.5" fill="#14110F" />
            <polygon points="46,50 48,54 52,55 48,56 46,60 44,56 40,55 44,54" fill="#FACC15" />
            <circle cx="74" cy="55" r="6.5" fill="#14110F" />
            <polygon points="74,50 76,54 80,55 76,56 74,60 72,56 68,55 72,54" fill="#FACC15" />
            <ellipse cx="64" cy="72" rx="6" ry="7.5" fill="#EF233C" stroke="#14110F" strokeWidth="3.5" />
          </g>
        )}

        {faceStyle === "nerd-glasses" && (
          <g>
            <path d="M36,42 L53,45" fill="none" stroke="#14110F" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M84,42 L67,45" fill="none" stroke="#14110F" strokeWidth="5.5" strokeLinecap="round" />
            <circle cx="45" cy="56" r="10" fill="#E0F2FE" stroke="#14110F" strokeWidth="4" />
            <circle cx="75" cy="56" r="10" fill="#E0F2FE" stroke="#14110F" strokeWidth="4" />
            <line x1="55" y1="56" x2="65" y2="56" stroke="#14110F" strokeWidth="4" />
            <circle cx="45" cy="56" r="3.5" fill="#14110F" />
            <circle cx="75" cy="56" r="3.5" fill="#14110F" />
            <path d="M48,71 Q54,76 60,71 Q66,76 72,71" fill="none" stroke="#14110F" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}

        {faceStyle === "cheeky-wink" && (
          <g>
            <path d="M36,41 Q45,34 53,42" fill="none" stroke="#14110F" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M67,45 Q75,39 84,44" fill="none" stroke="#14110F" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M39,51 L51,56 L39,61" fill="none" stroke="#14110F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="74" cy="55" r="5.5" fill="#14110F" />
            <circle cx="72" cy="53" r="2" fill="#FFFFFF" />
            <path d="M46,68 Q60,76 74,67" fill="none" stroke="#14110F" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M55,71 Q60,82 66,71 Z" fill="#FB7185" stroke="#14110F" strokeWidth="3" />
          </g>
        )}

        {faceStyle === "shocked-funny" && (
          <g>
            <path d="M35,38 Q45,32 53,40" fill="none" stroke="#14110F" strokeWidth="6" strokeLinecap="round" />
            <path d="M67,40 Q75,32 85,38" fill="none" stroke="#14110F" strokeWidth="6" strokeLinecap="round" />
            <circle cx="45" cy="54" r="7" fill="#FFFFFF" stroke="#14110F" strokeWidth="3.5" />
            <circle cx="45" cy="54" r="2.5" fill="#14110F" />
            <circle cx="75" cy="54" r="7" fill="#FFFFFF" stroke="#14110F" strokeWidth="3.5" />
            <circle cx="75" cy="54" r="2.5" fill="#14110F" />
            <ellipse cx="60" cy="73" rx="8" ry="10" fill="#EF233C" stroke="#14110F" strokeWidth="3.5" />
          </g>
        )}

        {/* ==================== HAIR & HAT LAYER ==================== */}
        {hairOrHat === "kinder-hat" && (
          <g>
            <ellipse cx="60" cy="32" rx="38" ry="9" fill="#FACC15" stroke="#14110F" strokeWidth="4" />
            <path
              d="M32,31 C32,10 88,10 88,31 Z"
              fill="#FDE047"
              stroke="#14110F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M33,28 Q60,32 87,28" fill="none" stroke="#EF233C" strokeWidth="4.5" />
          </g>
        )}

        {hairOrHat === "spiky-boy" && (
          <path
            d="M28,44 L24,28 L38,32 L45,16 L58,28 L68,14 L77,28 L92,22 L89,43 Q60,32 28,44 Z"
            fill="#14110F"
            stroke="#14110F"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        )}

        {hairOrHat === "twin-tails" && (
          <g>
            <circle cx="17" cy="44" r="11" fill="#3B2314" stroke="#14110F" strokeWidth="3.5" />
            <circle cx="103" cy="44" r="11" fill="#3B2314" stroke="#14110F" strokeWidth="3.5" />
            <circle cx="26" cy="40" r="4.5" fill="#EF233C" stroke="#14110F" strokeWidth="2.5" />
            <circle cx="94" cy="40" r="4.5" fill="#EF233C" stroke="#14110F" strokeWidth="2.5" />
            <path
              d="M28,44 C30,18 90,18 92,44 Q75,32 60,38 Q45,32 28,44 Z"
              fill="#3B2314"
              stroke="#14110F"
              strokeWidth="3.5"
            />
          </g>
        )}

        {hairOrHat === "dino-hood" && (
          <g>
            <polygon points="44,16 52,6 58,15" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
            <polygon points="58,15 66,4 73,16" fill="#FACC15" stroke="#14110F" strokeWidth="3" />
            <path
              d="M26,44 C26,12 94,12 94,44 L86,36 L76,42 L66,35 L54,42 L44,35 L34,42 Z"
              fill="#22A618"
              stroke="#14110F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {hairOrHat === "astro-helmet" && (
          <g>
            <path
              d="M24,42 C24,12 96,12 96,42 Q60,30 24,42 Z"
              fill="#F8FAFC"
              stroke="#14110F"
              strokeWidth="4"
            />
            <rect x="44" y="16" width="32" height="12" rx="6" fill="#38BDF8" stroke="#14110F" strokeWidth="3" />
            <line x1="60" y1="16" x2="60" y2="5" stroke="#14110F" strokeWidth="4" />
            <circle cx="60" cy="5" r="4.5" fill="#EF233C" stroke="#14110F" strokeWidth="2.5" />
          </g>
        )}

        {hairOrHat === "crown-gold" && (
          <polygon
            points="30,36 34,12 48,25 60,8 72,25 86,12 90,36"
            fill="#FACC15"
            stroke="#14110F"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        )}

        {/* ==================== FOREGROUND PROP LAYER ==================== */}
        {accessory === "crayon-wand" && (
          <g transform="translate(88, 76) rotate(-22)">
            <rect x="-6" y="-18" width="12" height="32" rx="2" fill="#EF233C" stroke="#14110F" strokeWidth="3" />
            <polygon points="-6,-18 6,-18 0,-30" fill="#FCA5A5" stroke="#14110F" strokeWidth="3" />
          </g>
        )}

        {accessory === "trophy-star" && (
          <g transform="translate(92, 84)">
            <polygon
              points="0,-16 5,-5 16,-4 8,4 10,15 0,9 -10,15 -8,4 -16,-4 -5,-5"
              fill="#FACC15"
              stroke="#14110F"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {accessory === "cheering-fan" && (
          <g transform="translate(92, 80) rotate(12)">
            <circle cx="0" cy="-6" r="13" fill="#EC4899" stroke="#14110F" strokeWidth="3" />
            <rect x="-2.5" y="6" width="5" height="14" fill="#FDE047" stroke="#14110F" strokeWidth="2.5" />
          </g>
        )}
      </svg>
    </div>
  );
};

/**
 * แปลงชุดแต่งตัวนักเรียนเป็น SVG Data URI สำหรับใช้งานในแท็ก <img src={...} /> ได้ทุกที่
 */
export function getStudentAvatarDataUri(customization: StudentCustomization): string {
  const { skinTone, hairOrHat, faceStyle, outfitStyle, accessory, bgColor } = customization;

  let outfitSvg = "";
  if (outfitStyle === "kinder-smock") {
    outfitSvg = `<path d="M28,118 C28,88 92,88 92,118 Z" fill="#38BDF8" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>
      <path d="M42,88 Q52,100 60,90 Q68,100 78,88" fill="#FFFFFF" stroke="#14110F" stroke-width="3.5"/>
      <circle cx="73" cy="105" r="7" fill="#FACC15" stroke="#14110F" stroke-width="2.5"/><circle cx="73" cy="105" r="3" fill="#B45309"/>`;
  } else if (outfitStyle === "sailor-uniform") {
    outfitSvg = `<path d="M28,118 C28,88 92,88 92,118 Z" fill="#1E3A8A" stroke="#14110F" stroke-width="4"/>
      <polygon points="40,88 60,108 80,88" fill="#FFFFFF" stroke="#14110F" stroke-width="3.5"/>
      <polygon points="54,102 66,102 60,116" fill="#EF233C" stroke="#14110F" stroke-width="3"/>`;
  } else if (outfitStyle === "red-yellow-play") {
    outfitSvg = `<path d="M26,118 C26,86 94,86 94,118 Z" fill="#EF233C" stroke="#14110F" stroke-width="4"/>
      <rect x="40" y="90" width="9" height="28" fill="#FACC15" stroke="#14110F" stroke-width="3"/>
      <rect x="71" y="90" width="9" height="28" fill="#FACC15" stroke="#14110F" stroke-width="3"/>
      <rect x="38" y="106" width="44" height="14" fill="#FACC15" stroke="#14110F" stroke-width="3"/>`;
  } else if (outfitStyle === "hero-cape") {
    outfitSvg = `<path d="M28,118 C28,88 92,88 92,118 Z" fill="#2563EB" stroke="#14110F" stroke-width="4"/>
      <circle cx="60" cy="105" r="9" fill="#FACC15" stroke="#14110F" stroke-width="3"/>
      <polygon points="61,98 55,106 61,106 58,112 66,104 60,104" fill="#EF233C"/>`;
  } else if (outfitStyle === "lab-coat") {
    outfitSvg = `<path d="M26,118 C26,88 94,88 94,118 Z" fill="#FFFFFF" stroke="#14110F" stroke-width="4"/>
      <polygon points="48,88 60,118 72,88" fill="#10B981" stroke="#14110F" stroke-width="3"/>
      <path d="M60,94 L60,118" stroke="#14110F" stroke-width="3"/>`;
  }

  let faceSvg = "";
  if (faceStyle === "thick-brows-grin") {
    faceSvg = `<path d="M36,44 Q45,36 53,44" fill="none" stroke="#14110F" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M67,44 Q75,36 84,44" fill="none" stroke="#14110F" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="46" cy="55" r="5.5" fill="#14110F"/><circle cx="44" cy="53" r="2" fill="#FFFFFF"/>
      <circle cx="74" cy="55" r="5.5" fill="#14110F"/><circle cx="72" cy="53" r="2" fill="#FFFFFF"/>
      <path d="M47,68 Q60,82 73,68 Z" fill="#EF233C" stroke="#14110F" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M53,74 Q60,78 67,74" fill="none" stroke="#FCA5A5" stroke-width="3" stroke-linecap="round"/>`;
  } else if (faceStyle === "star-eyes") {
    faceSvg = `<path d="M36,43 Q45,38 53,43" fill="none" stroke="#14110F" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M67,43 Q75,38 84,43" fill="none" stroke="#14110F" stroke-width="5.5" stroke-linecap="round"/>
      <circle cx="46" cy="55" r="6.5" fill="#14110F"/><polygon points="46,50 48,54 52,55 48,56 46,60 44,56 40,55 44,54" fill="#FACC15"/>
      <circle cx="74" cy="55" r="6.5" fill="#14110F"/><polygon points="74,50 76,54 80,55 76,56 74,60 72,56 68,55 72,54" fill="#FACC15"/>
      <ellipse cx="64" cy="72" rx="6" ry="7.5" fill="#EF233C" stroke="#14110F" stroke-width="3.5"/>`;
  } else if (faceStyle === "nerd-glasses") {
    faceSvg = `<path d="M36,42 L53,45" fill="none" stroke="#14110F" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M84,42 L67,45" fill="none" stroke="#14110F" stroke-width="5.5" stroke-linecap="round"/>
      <circle cx="45" cy="56" r="10" fill="#E0F2FE" stroke="#14110F" stroke-width="4"/><circle cx="75" cy="56" r="10" fill="#E0F2FE" stroke="#14110F" stroke-width="4"/>
      <line x1="55" y1="56" x2="65" y2="56" stroke="#14110F" stroke-width="4"/>
      <circle cx="45" cy="56" r="3.5" fill="#14110F"/><circle cx="75" cy="56" r="3.5" fill="#14110F"/>
      <path d="M48,71 Q54,76 60,71 Q66,76 72,71" fill="none" stroke="#14110F" stroke-width="3.5" stroke-linecap="round"/>`;
  } else if (faceStyle === "cheeky-wink") {
    faceSvg = `<path d="M36,41 Q45,34 53,42" fill="none" stroke="#14110F" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M67,45 Q75,39 84,44" fill="none" stroke="#14110F" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M39,51 L51,56 L39,61" fill="none" stroke="#14110F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="74" cy="55" r="5.5" fill="#14110F"/><circle cx="72" cy="53" r="2" fill="#FFFFFF"/>
      <path d="M46,68 Q60,76 74,67" fill="none" stroke="#14110F" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M55,71 Q60,82 66,71 Z" fill="#FB7185" stroke="#14110F" stroke-width="3"/>`;
  } else if (faceStyle === "shocked-funny") {
    faceSvg = `<path d="M35,38 Q45,32 53,40" fill="none" stroke="#14110F" stroke-width="6" stroke-linecap="round"/>
      <path d="M67,40 Q75,32 85,38" fill="none" stroke="#14110F" stroke-width="6" stroke-linecap="round"/>
      <circle cx="45" cy="54" r="7" fill="#FFFFFF" stroke="#14110F" stroke-width="3.5"/><circle cx="45" cy="54" r="2.5" fill="#14110F"/>
      <circle cx="75" cy="54" r="7" fill="#FFFFFF" stroke="#14110F" stroke-width="3.5"/><circle cx="75" cy="54" r="2.5" fill="#14110F"/>
      <ellipse cx="60" cy="73" rx="8" ry="10" fill="#EF233C" stroke="#14110F" stroke-width="3.5"/>`;
  }

  let hairSvg = "";
  if (hairOrHat === "kinder-hat") {
    hairSvg = `<ellipse cx="60" cy="32" rx="38" ry="9" fill="#FACC15" stroke="#14110F" stroke-width="4"/>
      <path d="M32,31 C32,10 88,10 88,31 Z" fill="#FDE047" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>
      <path d="M33,28 Q60,32 87,28" fill="none" stroke="#EF233C" stroke-width="4.5"/>`;
  } else if (hairOrHat === "spiky-boy") {
    hairSvg = `<path d="M28,44 L24,28 L38,32 L45,16 L58,28 L68,14 L77,28 L92,22 L89,43 Q60,32 28,44 Z" fill="#14110F" stroke="#14110F" stroke-width="3" stroke-linejoin="round"/>`;
  } else if (hairOrHat === "twin-tails") {
    hairSvg = `<circle cx="17" cy="44" r="11" fill="#3B2314" stroke="#14110F" stroke-width="3.5"/>
      <circle cx="103" cy="44" r="11" fill="#3B2314" stroke="#14110F" stroke-width="3.5"/>
      <circle cx="26" cy="40" r="4.5" fill="#EF233C" stroke="#14110F" stroke-width="2.5"/><circle cx="94" cy="40" r="4.5" fill="#EF233C" stroke="#14110F" stroke-width="2.5"/>
      <path d="M28,44 C30,18 90,18 92,44 Q75,32 60,38 Q45,32 28,44 Z" fill="#3B2314" stroke="#14110F" stroke-width="3.5"/>`;
  } else if (hairOrHat === "dino-hood") {
    hairSvg = `<polygon points="44,16 52,6 58,15" fill="#FACC15" stroke="#14110F" stroke-width="3"/>
      <polygon points="58,15 66,4 73,16" fill="#FACC15" stroke="#14110F" stroke-width="3"/>
      <path d="M26,44 C26,12 94,12 94,44 L86,36 L76,42 L66,35 L54,42 L44,35 L34,42 Z" fill="#22A618" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>`;
  } else if (hairOrHat === "astro-helmet") {
    hairSvg = `<path d="M24,42 C24,12 96,12 96,42 Q60,30 24,42 Z" fill="#F8FAFC" stroke="#14110F" stroke-width="4"/>
      <rect x="44" y="16" width="32" height="12" rx="6" fill="#38BDF8" stroke="#14110F" stroke-width="3"/>
      <line x1="60" y1="16" x2="60" y2="5" stroke="#14110F" stroke-width="4"/>
      <circle cx="60" cy="5" r="4.5" fill="#EF233C" stroke="#14110F" stroke-width="2.5"/>`;
  } else if (hairOrHat === "crown-gold") {
    hairSvg = `<polygon points="30,36 34,12 48,25 60,8 72,25 86,12 90,36" fill="#FACC15" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>`;
  }

  let propSvg = "";
  if (accessory === "crayon-wand") {
    propSvg = `<g transform="translate(88, 76) rotate(-22)">
      <rect x="-6" y="-18" width="12" height="32" rx="2" fill="#EF233C" stroke="#14110F" stroke-width="3"/>
      <polygon points="-6,-18 6,-18 0,-30" fill="#FCA5A5" stroke="#14110F" stroke-width="3"/></g>`;
  } else if (accessory === "trophy-star") {
    propSvg = `<g transform="translate(92, 84)">
      <polygon points="0,-16 5,-5 16,-4 8,4 10,15 0,9 -10,15 -8,4 -16,-4 -5,-5" fill="#FACC15" stroke="#14110F" stroke-width="3" stroke-linejoin="round"/></g>`;
  } else if (accessory === "cheering-fan") {
    propSvg = `<g transform="translate(92, 80) rotate(12)">
      <circle cx="0" cy="-6" r="13" fill="#EC4899" stroke="#14110F" stroke-width="3"/>
      <rect x="-2.5" y="6" width="5" height="14" fill="#FDE047" stroke="#14110F" stroke-width="2.5"/></g>`;
  }

  const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <rect width="120" height="120" fill="${bgColor}"/>
    <circle cx="18" cy="22" r="5" fill="rgba(255,255,255,0.45)"/>
    <circle cx="102" cy="28" r="7" fill="rgba(255,255,255,0.45)"/>
    <circle cx="16" cy="88" r="4" fill="rgba(255,255,255,0.35)"/>
    ${accessory === "randoseru" ? `<rect x="22" y="72" width="76" height="38" rx="10" fill="#EF233C" stroke="#14110F" stroke-width="4"/><rect x="27" y="76" width="66" height="8" rx="4" fill="#FCA5A5"/>` : ""}
    ${outfitStyle === "hero-cape" ? `<path d="M22,78 L10,118 L110,118 L98,78 Z" fill="#EF233C" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>` : ""}
    ${outfitSvg}
    <path d="M32,54 C30,36 44,28 60,28 C78,28 89,37 88,54 C96,58 97,76 84,83 C74,89 44,90 33,82 C21,75 23,57 32,54 Z" fill="${skinTone}" stroke="#14110F" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="26" cy="62" r="7" fill="${skinTone}" stroke="#14110F" stroke-width="3.5"/>
    <circle cx="94" cy="62" r="7" fill="${skinTone}" stroke="#14110F" stroke-width="3.5"/>
    <ellipse cx="36" cy="70" rx="7" ry="4.5" fill="#FB7185" opacity="0.65"/>
    <ellipse cx="84" cy="70" rx="7" ry="4.5" fill="#FB7185" opacity="0.65"/>
    ${faceSvg}
    ${hairSvg}
    ${propSvg}
  </svg>`;

  return "data:image/svg+xml;utf8," + encodeURIComponent(rawSvg);
}

interface StudentDressUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName?: string;
  initialCustomization?: StudentCustomization;
  onSave?: (customization: StudentCustomization, studentName?: string) => void;
}

export const StudentDressUpModal: React.FC<StudentDressUpModalProps> = ({
  isOpen,
  onClose,
  studentName = "นักเรียน Class+",
  initialCustomization,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<"hat" | "face" | "outfit" | "prop">("hat");
  const [name, setName] = useState(studentName);
  const [customization, setCustomization] = useState<StudentCustomization>(() => {
    return initialCustomization || DEFAULT_STUDENT_CUSTOMIZATION;
  });

  useEffect(() => {
    if (isOpen) {
      if (initialCustomization) {
        setCustomization(initialCustomization);
      } else {
        try {
          const saved = localStorage.getItem("classplus_student_customization");
          if (saved) {
            setCustomization(JSON.parse(saved));
          }
        } catch {
          // ignore
        }
      }
      setName(studentName);
    }
  }, [isOpen, initialCustomization, studentName]);

  if (!isOpen) return null;

  const updateField = <K extends keyof StudentCustomization>(
    key: K,
    val: StudentCustomization[K]
  ) => {
    sound.playPop();
    setCustomization((prev) => ({ ...prev, [key]: val }));
  };

  const handleRandomize = () => {
    sound.playPop();
    setCustomization(randomizeStudentCustomization());
  };

  const handleSave = () => {
    sound.playWin();
    launchConfetti();
    try {
      localStorage.setItem("classplus_student_customization", JSON.stringify(customization));
    } catch {
      // ignore
    }
    if (onSave) {
      onSave(customization, name);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-2xl max-h-[92vh] bg-[#161132] text-white rounded-3xl shadow-2xl border-4 border-[#14110F] overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-slate-950 shrink-0 border-b-4 border-[#14110F]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border-2 border-[#14110F] shadow-[0_3px_0_#14110F] text-lg">
              🎨
            </span>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-950/80">
                Class+ Student Studio
              </div>
              <h3 className="text-base sm:text-lg font-black tracking-tight leading-none text-slate-950">
                ห้องแต่งตัวนักเรียน 3D ลายเส้นสีเทียน
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 bg-white/20 hover:bg-white/40 text-slate-950 transition cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#1E1744]">
          {/* Avatar Stage & Profile Name */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#130E2E] p-4 rounded-2xl border-2 border-[#14110F] shadow-[0_4px_0_#14110F]">
            <div className="sm:col-span-5 flex flex-col items-center justify-center">
              <StudentAvatarRenderer customization={customization} size="xl" />
              <button
                type="button"
                onClick={handleRandomize}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-[#14110F] rounded-xl shadow-[0_3px_0_#14110F] active:translate-y-0.5 transition cursor-pointer"
              >
                <Dices className="w-4 h-4 text-slate-900" />
                <span>🎲 สุ่มชุดสุดกวน (Randomize)</span>
              </button>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div>
                <label className="block text-xs font-black text-amber-300 mb-1">
                  ชื่อเล่นนักเรียนบนจอการแข่งขัน:
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น กิตติศักดิ์ สุดเท่"
                  className="w-full px-3 py-2 text-xs font-extrabold bg-[#0B081B] border-2 border-[#14110F] rounded-xl text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Skin Tone & Background Pickers */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] font-bold text-indigo-200 mb-1">
                    สีผิวตัวละคร
                  </span>
                  <div className="flex items-center gap-1.5">
                    {SKIN_TONE_OPTIONS.map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => updateField("skinTone", tone)}
                        className={`w-6 h-6 rounded-full border-2 border-[#14110F] cursor-pointer transition-transform ${
                          customization.skinTone === tone ? "scale-120 ring-2 ring-amber-300" : ""
                        }`}
                        style={{ backgroundColor: tone }}
                        title={tone}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-indigo-200 mb-1">
                    สีการ์ดพื้นหลัง
                  </span>
                  <div className="flex items-center gap-1.5">
                    {BG_COLOR_OPTIONS.map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => updateField("bgColor", bg)}
                        className={`w-6 h-6 rounded-lg border-2 border-[#14110F] cursor-pointer transition-transform ${
                          customization.bgColor === bg ? "scale-120 ring-2 ring-white" : ""
                        }`}
                        style={{ backgroundColor: bg }}
                        title={bg}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "hat", label: "1. หมวก & ทรงผม", icon: "👒" },
              { id: "face", label: "2. คิ้วเข้ม & หน้าตา", icon: "😄" },
              { id: "outfit", label: "3. ชุดนักเรียน", icon: "👕" },
              { id: "prop", label: "4. กระเป๋า & พร็อพ", icon: "🎒" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playPop();
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`flex-1 min-w-[120px] py-2 px-3 text-xs font-black rounded-xl border-2 border-[#14110F] transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === tab.id
                    ? "bg-amber-400 text-slate-950 shadow-[0_3px_0_#14110F]"
                    : "bg-[#130E2E] text-indigo-200 hover:text-white"
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Options Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
            {activeTab === "hat" &&
              HAIR_HAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField("hairOrHat", opt.id)}
                  className={`flex items-center gap-2 p-2 rounded-2xl border-2 border-[#14110F] text-left cursor-pointer transition active:scale-95 ${
                    customization.hairOrHat === opt.id
                      ? "bg-indigo-600 text-white shadow-[0_4px_0_#14110F]"
                      : "bg-[#130E2E] text-indigo-200 hover:bg-indigo-950"
                  }`}
                >
                  <StudentAvatarRenderer
                    customization={{ ...customization, hairOrHat: opt.id }}
                    size="sm"
                  />
                  <span className="text-[11px] font-extrabold leading-tight">{opt.label}</span>
                </button>
              ))}

            {activeTab === "face" &&
              FACE_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField("faceStyle", opt.id)}
                  className={`flex items-center gap-2 p-2 rounded-2xl border-2 border-[#14110F] text-left cursor-pointer transition active:scale-95 ${
                    customization.faceStyle === opt.id
                      ? "bg-indigo-600 text-white shadow-[0_4px_0_#14110F]"
                      : "bg-[#130E2E] text-indigo-200 hover:bg-indigo-950"
                  }`}
                >
                  <StudentAvatarRenderer
                    customization={{ ...customization, faceStyle: opt.id }}
                    size="sm"
                  />
                  <span className="text-[11px] font-extrabold leading-tight">{opt.label}</span>
                </button>
              ))}

            {activeTab === "outfit" &&
              OUTFIT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField("outfitStyle", opt.id)}
                  className={`flex items-center gap-2 p-2 rounded-2xl border-2 border-[#14110F] text-left cursor-pointer transition active:scale-95 ${
                    customization.outfitStyle === opt.id
                      ? "bg-indigo-600 text-white shadow-[0_4px_0_#14110F]"
                      : "bg-[#130E2E] text-indigo-200 hover:bg-indigo-950"
                  }`}
                >
                  <StudentAvatarRenderer
                    customization={{ ...customization, outfitStyle: opt.id }}
                    size="sm"
                  />
                  <span className="text-[11px] font-extrabold leading-tight">{opt.label}</span>
                </button>
              ))}

            {activeTab === "prop" &&
              ACCESSORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField("accessory", opt.id)}
                  className={`flex items-center gap-2 p-2 rounded-2xl border-2 border-[#14110F] text-left cursor-pointer transition active:scale-95 ${
                    customization.accessory === opt.id
                      ? "bg-indigo-600 text-white shadow-[0_4px_0_#14110F]"
                      : "bg-[#130E2E] text-indigo-200 hover:bg-indigo-950"
                  }`}
                >
                  <StudentAvatarRenderer
                    customization={{ ...customization, accessory: opt.id }}
                    size="sm"
                  />
                  <span className="text-[11px] font-extrabold leading-tight">{opt.label}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#130E2E] border-t-2 border-[#14110F] shrink-0">
          <span className="text-[11px] text-indigo-300 font-bold">
            ✨ คาแรคเตอร์จะแสดงบนจอ Live Arena และบัตรนักเรียนทันที
          </span>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white rounded-xl border-2 border-[#14110F] shadow-[0_4px_0_#14110F] active:translate-y-0.5 transition cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>บันทึกชุดนักเรียนพร้อมลุย! ▶</span>
          </button>
        </div>
      </div>
    </div>
  );
};
