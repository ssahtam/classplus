"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Zap,
  Crown,
  Lightbulb,
  Users2,
  Flame,
  Shield,
  BookOpen,
  Timer,
  Shuffle,
  Gift,
  RotateCcw,
  Check,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Trophy,
  Star,
  X,
  ChevronRight,
  Eye,
  Dice5,
  CheckCircle2,
  Layers,
  ArrowRight,
  Pencil,
  Trash2,
  Plus,
  Save,
  FolderPlus,
  Copy,
  Heart,
  Wand2,
  Award,
  PartyPopper,
  GraduationCap,
  Smile,
  Music,
  Filter,
  HelpCircle,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { launchConfetti } from "@/lib/confetti";
import { getStudentAvatarUrl } from "@/lib/student-3d-models";
import type { Student } from "../types";
import { STARS_ENABLED } from "@/lib/features";

export type CardRarity = "legendary" | "epic" | "rare" | "special";

export interface TwistCardDef {
  id: number | string;
  code: string;
  title: string;
  subtitle: string;
  desc: string;
  actionHint: string;
  rarity: CardRarity;
  rarityLabel: string;
  iconName?: string;
  icon: LucideIcon;
  foilGradient: string;
  borderColor: string;
  glowColor: string;
  bgGradient: string;
  actionType:
    | "double_xp"
    | "timer_30"
    | "timer_15"
    | "timer_60"
    | "partner"
    | "poll"
    | "shield"
    | "gang_bonus"
    | "challenge_teacher"
    | "reroll"
    | "dice_bonus"
    | "custom_stars"
    | string;
  rewardStars?: number;
  timerSeconds?: number;
  isCustom?: boolean;
  isEdited?: boolean;
}

// ─── ICON REGISTRY FOR SERIALIZATION & CUSTOM CARDS ───
export const ICON_REGISTRY: Record<string, LucideIcon> = {
  Crown,
  Zap,
  Lightbulb,
  Users2,
  Flame,
  Shield,
  BookOpen,
  Sparkles,
  Timer,
  Shuffle,
  Dice5,
  Star,
  Trophy,
  Gift,
  Heart,
  Wand2,
  Award,
  CheckCircle2,
  PartyPopper,
  Music,
  Smile,
  GraduationCap,
};

export const AVAILABLE_ICONS = [
  { name: "Crown", icon: Crown, label: "มงกุฎ" },
  { name: "Zap", icon: Zap, label: "สายฟ้า" },
  { name: "Sparkles", icon: Sparkles, label: "ประกายดาว" },
  { name: "Flame", icon: Flame, label: "เปลวไฟ" },
  { name: "Star", icon: Star, label: "ดาวทอง" },
  { name: "Shield", icon: Shield, label: "เกราะ" },
  { name: "Timer", icon: Timer, label: "นาฬิกา" },
  { name: "Lightbulb", icon: Lightbulb, label: "หลอดไฟ" },
  { name: "Users2", icon: Users2, label: "เพื่อนคู่คิด" },
  { name: "Trophy", icon: Trophy, label: "ถ้วยรางวัล" },
  { name: "Gift", icon: Gift, label: "กล่องของขวัญ" },
  { name: "Dice5", icon: Dice5, label: "ลูกเต๋า" },
  { name: "Wand2", icon: Wand2, label: "ไม้กายสิทธิ์" },
  { name: "Heart", icon: Heart, label: "หัวใจ" },
  { name: "Shuffle", icon: Shuffle, label: "สลับการ์ด" },
  { name: "BookOpen", icon: BookOpen, label: "หนังสือ" },
  { name: "Award", icon: Award, label: "เหรียญรางวัล" },
  { name: "PartyPopper", icon: PartyPopper, label: "พลุปาร์ตี้" },
  { name: "Music", icon: Music, label: "ดนตรี" },
  { name: "GraduationCap", icon: GraduationCap, label: "หมวกปริญญา" },
];

export function getCardIcon(name?: string, fallback: LucideIcon = Sparkles): LucideIcon {
  if (name && ICON_REGISTRY[name]) {
    return ICON_REGISTRY[name];
  }
  return fallback;
}

export function getRarityStyles(rarity: CardRarity) {
  switch (rarity) {
    case "legendary":
      return {
        rarityLabel: "ระดับตำนาน 👑",
        foilGradient: "from-amber-400 via-yellow-300 to-orange-500",
        borderColor: "border-amber-400",
        glowColor: "rgba(251, 191, 36, 0.7)",
        bgGradient: "from-amber-950/90 via-[#181102] to-slate-950",
        badgeBg: "bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 text-slate-950",
        auraClass: "from-amber-500/40 via-yellow-500/25 to-orange-500/10",
      };
    case "epic":
      return {
        rarityLabel: "ระดับมหากาพย์ 💜",
        foilGradient: "from-purple-400 via-fuchsia-400 to-indigo-500",
        borderColor: "border-purple-400",
        glowColor: "rgba(168, 85, 247, 0.7)",
        bgGradient: "from-purple-950/90 via-[#150a24] to-slate-950",
        badgeBg: "bg-gradient-to-r from-purple-400 via-fuchsia-400 to-indigo-500 text-slate-950",
        auraClass: "from-purple-500/40 via-fuchsia-500/25 to-indigo-500/10",
      };
    case "rare":
      return {
        rarityLabel: "ระดับหายาก 💙",
        foilGradient: "from-sky-400 via-cyan-300 to-blue-500",
        borderColor: "border-sky-400",
        glowColor: "rgba(14, 165, 233, 0.7)",
        bgGradient: "from-sky-950/90 via-[#07162c] to-slate-950",
        badgeBg: "bg-gradient-to-r from-sky-400 via-cyan-300 to-blue-500 text-slate-950",
        auraClass: "from-sky-500/40 via-cyan-500/25 to-blue-500/10",
      };
    case "special":
    default:
      return {
        rarityLabel: "ระดับพิเศษ 💚",
        foilGradient: "from-emerald-400 via-teal-300 to-green-500",
        borderColor: "border-emerald-400",
        glowColor: "rgba(16, 185, 129, 0.7)",
        bgGradient: "from-emerald-950/90 via-[#072418] to-slate-950",
        badgeBg: "bg-gradient-to-r from-emerald-400 via-teal-300 to-green-500 text-slate-950",
        auraClass: "from-emerald-500/40 via-teal-500/25 to-green-500/10",
      };
  }
}

export const DEFAULT_TWIST_CARDS_DECK: TwistCardDef[] = [
  {
    id: 1,
    code: "TC-01",
    title: "สลับบทบาทถามครู!",
    subtitle: "Reverse the Roles",
    desc: "นักเรียนได้รับสิทธิ์ตั้งคำถามท้าทายคุณครู 1 ข้อ! หากคุณครูตอบไม่ได้ หรือตอบไม่ทันใน 1 นาที นักเรียนรับแต้มพิเศษทันที!",
    actionHint: "นักเรียนถามคำถามท้าทายครู หรือให้ครูช่วยใบ้คำตอบให้ครึ่งหนึ่ง",
    rarity: "legendary",
    rarityLabel: "ระดับตำนาน 👑",
    iconName: "Crown",
    icon: Crown,
    foilGradient: "from-amber-400 via-yellow-300 to-amber-500",
    borderColor: "border-amber-400",
    glowColor: "rgba(251, 191, 36, 0.6)",
    bgGradient: "from-amber-950/80 via-slate-900 to-amber-950/90",
    actionType: "challenge_teacher",
  },
  {
    id: 2,
    code: "TC-02",
    title: "คะแนนคูณสอง (Double XP)",
    subtitle: "2x Star Multiplier",
    desc: "หากตอบคำถามข้อนี้ถูกต้อง จะได้รับแต้มความดีเพิ่มขึ้นเป็น 2 เท่า (x2) ทันที!",
    actionHint: "ตอบถูกรับแต้มคูณ 2 เท่าทันที!",
    rarity: "legendary",
    rarityLabel: "ระดับตำนาน 👑",
    iconName: "Zap",
    icon: Zap,
    foilGradient: "from-yellow-400 via-amber-300 to-orange-500",
    borderColor: "border-yellow-400",
    glowColor: "rgba(250, 204, 21, 0.6)",
    bgGradient: "from-amber-950/80 via-slate-900 to-orange-950/90",
    actionType: "double_xp",
  },
  {
    id: 3,
    code: "TC-03",
    title: "ขอคำใบ้พิเศษ 2 ชั้น",
    subtitle: "Double Hint Wisdom",
    desc: "คุณครูต้องบอกคำใบ้สำคัญให้ 2 อย่าง หรือช่วยตัดตัวเลือกที่ไม่ถูกต้องทิ้ง 2 ช้อยส์ทันที!",
    actionHint: "ตัด 2 ตัวเลือกที่ผิด หรือให้คำใบ้เด็ด 2 ข้อ",
    rarity: "epic",
    rarityLabel: "ระดับมหากาพย์ 💜",
    iconName: "Lightbulb",
    icon: Lightbulb,
    foilGradient: "from-purple-400 via-fuchsia-400 to-indigo-500",
    borderColor: "border-purple-400",
    glowColor: "rgba(168, 85, 247, 0.6)",
    bgGradient: "from-purple-950/80 via-slate-900 to-indigo-950/90",
    actionType: "timer_30",
  },
  {
    id: 4,
    code: "TC-04",
    title: "จับคู่คิด (Think-Pair 30s)",
    subtitle: "Call a Study Buddy",
    desc: "เรียกเพื่อนสนิทในห้องมาช่วยกระซิบปรึกษาหาคำตอบได้ 1 คน มีเวลาปรึกษา 30 วินาที!",
    actionHint: "เลือกเพื่อน 1 คนมาช่วยกระซิบตอบ",
    rarity: "epic",
    rarityLabel: "ระดับมหากาพย์ 💜",
    iconName: "Users2",
    icon: Users2,
    foilGradient: "from-fuchsia-400 via-pink-400 to-rose-500",
    borderColor: "border-fuchsia-400",
    glowColor: "rgba(217, 70, 239, 0.6)",
    bgGradient: "from-fuchsia-950/80 via-slate-900 to-purple-950/90",
    actionType: "partner",
  },
  {
    id: 5,
    code: "TC-05",
    title: "ส่งไม้ต่อให้เพื่อน!",
    subtitle: "Pass the Torch",
    desc: "สามารถส่งต่อคำถามข้อนี้ให้เพื่อนคนไหนก็ได้ในห้องช่วยตอบแทน ถ้าเพื่อนตอบถูก รับแต้มคู่กันทั้งสองคน!",
    actionHint: "ส่งต่อให้เพื่อนตอบ ถ้าถูกรับแต้มคู่กันทั้ง 2 คน",
    rarity: "epic",
    rarityLabel: "ระดับมหากาพย์ 💜",
    iconName: "Flame",
    icon: Flame,
    foilGradient: "from-rose-400 via-pink-400 to-orange-500",
    borderColor: "border-rose-400",
    glowColor: "rgba(244, 63, 94, 0.6)",
    bgGradient: "from-rose-950/80 via-slate-900 to-orange-950/90",
    actionType: "partner",
  },
  {
    id: 6,
    code: "TC-06",
    title: "โหวตช่วยกันทั้งห้อง",
    subtitle: "Classroom Democratic Poll",
    desc: "ให้เพื่อนทั้งห้องยกมือโหวตคำตอบที่คิดว่าถูกต้องที่สุด แล้วตัดสินใจตามเสียงข้างมากได้เลย!",
    actionHint: "ให้เพื่อนในห้องช่วยยกมือโหวตช้อยส์ที่คิดว่าถูก",
    rarity: "rare",
    rarityLabel: "ระดับหายาก 💙",
    iconName: "CheckCircle2",
    icon: CheckCircle2,
    foilGradient: "from-sky-400 via-cyan-300 to-blue-500",
    borderColor: "border-sky-400",
    glowColor: "rgba(14, 165, 233, 0.6)",
    bgGradient: "from-sky-950/80 via-slate-900 to-blue-950/90",
    actionType: "poll",
  },
  {
    id: 7,
    code: "TC-07",
    title: "เกราะป้องกันตอบผิด 1 ครั้ง",
    subtitle: "Safety Shield",
    desc: "หากตอบผิดในรอบนี้ จะไม่เสียสิทธิ์ และสามารถลองคิดตอบใหม่อีก 1 ครั้งฟรีโดยไม่หักคะแนน!",
    actionHint: "เปิดใช้งานเกราะ ตอบผิดไม่ถูกหักแต้มและตอบใหม่ได้",
    rarity: "rare",
    rarityLabel: "ระดับหายาก 💙",
    iconName: "Shield",
    icon: Shield,
    foilGradient: "from-cyan-400 via-teal-300 to-blue-500",
    borderColor: "border-cyan-400",
    glowColor: "rgba(6, 182, 212, 0.6)",
    bgGradient: "from-cyan-950/80 via-slate-900 to-slate-950",
    actionType: "shield",
  },
  {
    id: 8,
    code: "TC-08",
    title: "เปิดสมุดดูโพยได้ 15 วินาที",
    subtitle: "Book Peek 15s",
    desc: "ได้รับอนุญาตให้เปิดหนังสือเรียนหรือสมุดจดสรุปเนื้อหาดูได้เป็นเวลา 15 วินาทีเต็ม!",
    actionHint: "เปิดดูสมุด/หนังสือได้ 15 วินาที",
    rarity: "rare",
    rarityLabel: "ระดับหายาก 💙",
    iconName: "BookOpen",
    icon: BookOpen,
    foilGradient: "from-indigo-400 via-blue-400 to-violet-500",
    borderColor: "border-indigo-400",
    glowColor: "rgba(99, 102, 241, 0.6)",
    bgGradient: "from-indigo-950/80 via-slate-900 to-slate-950",
    actionType: "timer_15",
  },
  {
    id: 9,
    code: "TC-09",
    title: "โบนัสยกแก๊ง! (+1 แต้มแถวเดียวกัน)",
    subtitle: "Gang Bonus Party",
    desc: "ถ้าตอบถูก เพื่อนที่นั่งโต๊ะแถวเดียวกันหรือกลุ่มเดียวกัน รับแต้มความดีพิเศษไปด้วยทุกคน!",
    actionHint: "ถ้าตอบถูก เพื่อนร่วมแถวรับแต้มไปด้วยทุกคน",
    rarity: "special",
    rarityLabel: "ระดับพิเศษ 💚",
    iconName: "Sparkles",
    icon: Sparkles,
    foilGradient: "from-emerald-400 via-teal-300 to-green-500",
    borderColor: "border-emerald-400",
    glowColor: "rgba(16, 185, 129, 0.6)",
    bgGradient: "from-emerald-950/80 via-slate-900 to-teal-950/90",
    actionType: "gang_bonus",
  },
  {
    id: 10,
    code: "TC-10",
    title: "เพิ่มเวลาคิด 60 วินาที",
    subtitle: "Time Extension 60s",
    desc: "ขอหยุดเวลาในห้องเรียนและเพิ่มเวลาในการคิดวิเคราะห์คำตอบอีก 60 วินาทีเต็ม!",
    actionHint: "ได้เวลาคิดเพิ่มอีก 1 นาทีเต็ม",
    rarity: "special",
    rarityLabel: "ระดับพิเศษ 💚",
    iconName: "Timer",
    icon: Timer,
    foilGradient: "from-teal-400 via-emerald-400 to-cyan-500",
    borderColor: "border-teal-400",
    glowColor: "rgba(20, 184, 166, 0.6)",
    bgGradient: "from-teal-950/80 via-slate-900 to-slate-950",
    actionType: "timer_60",
  },
  {
    id: 11,
    code: "TC-11",
    title: "เปลี่ยนข้อใหม่ (Question Reroll)",
    subtitle: "Reroll Question",
    desc: "ขอเปลี่ยนโจทย์คำถามข้ามไปข้อใหม่ที่คุณครูเตรียมไว้ได้ทันที 1 ครั้ง!",
    actionHint: "ขอสลับไปตอบคำถามข้อใหม่แทน",
    rarity: "special",
    rarityLabel: "ระดับพิเศษ 💚",
    iconName: "Shuffle",
    icon: Shuffle,
    foilGradient: "from-lime-400 via-green-400 to-emerald-500",
    borderColor: "border-lime-400",
    glowColor: "rgba(132, 204, 22, 0.6)",
    bgGradient: "from-lime-950/80 via-slate-900 to-slate-950",
    actionType: "reroll",
  },
  {
    id: 12,
    code: "TC-12",
    title: "ลูกเต๋าทวีคูณ (Dice Multiplier)",
    subtitle: "Lucky Dice Roll",
    desc: "ทอยลูกเต๋านำโชค ถ้าตอบถูกจะได้รับแต้มคูณตามแต้มลูกเต๋า 1 ถึง 6 เท่า!",
    actionHint: "ทอยลูกเต๋า 1-6 เพื่อรับแต้มทวีคูณตามแต้มที่ออก",
    rarity: "legendary",
    rarityLabel: "ระดับตำนาน 👑",
    iconName: "Dice5",
    icon: Dice5,
    foilGradient: "from-amber-400 via-orange-400 to-rose-500",
    borderColor: "border-amber-400",
    glowColor: "rgba(245, 158, 11, 0.6)",
    bgGradient: "from-amber-950/80 via-slate-900 to-orange-950/90",
    actionType: "dice_bonus",
  },
];

export const TWIST_CARDS_DECK = DEFAULT_TWIST_CARDS_DECK;

export interface ClassroomTwistCardsArenaProps {
  students: Student[];
  onAwardPoints?: (studentId: string, amount: number, reason?: string) => void;
  onAwardTeamPoints?: (studentIds: string[], amount: number) => void;
  onClose?: () => void;
  initialStudent?: Student | null;
}

export function ClassroomTwistCardsArena({
  students = [],
  onAwardPoints,
  onAwardTeamPoints,
  onClose,
  initialStudent = null,
}: ClassroomTwistCardsArenaProps) {
  // Tabs: "arena" (Interactive 3D Table) vs "codex" (Full Cards Library)
  const [activeTab, setActiveTab] = useState<"arena" | "codex">("arena");

  // Filter in Codex View
  const [codexFilter, setCodexFilter] = useState<"all" | CardRarity | "custom">("all");

  // Selected student who is drawing the card
  const [activeStudent, setActiveStudent] = useState<Student | null>(() => {
    if (initialStudent) return initialStudent;
    if (students.length > 0) return students[0];
    return null;
  });

  // ─── CUSTOM CARDS & OVERRIDES PERSISTENCE (LOCAL STORAGE) ───
  const [customCards, setCustomCards] = useState<TwistCardDef[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("th_twist_cards_custom_v3");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed.map((c) => ({
              ...c,
              icon: getCardIcon(c.iconName),
            }));
          }
        } catch {}
      }
    }
    return [];
  });

  const [cardOverrides, setCardOverrides] = useState<Record<string, Partial<TwistCardDef>>>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("th_twist_cards_overrides_v3");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object") return parsed;
        } catch {}
      }
    }
    return {};
  });

  // Save to LocalStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const serialized = customCards.map(({ icon, ...rest }) => rest);
      localStorage.setItem("th_twist_cards_custom_v3", JSON.stringify(serialized));
    }
  }, [customCards]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("th_twist_cards_overrides_v3", JSON.stringify(cardOverrides));
    }
  }, [cardOverrides]);

  // Combined Active Deck
  const activeDeck = useMemo<TwistCardDef[]>(() => {
    const baseWithOverrides = DEFAULT_TWIST_CARDS_DECK.map((card) => {
      const override = cardOverrides[card.code];
      if (!override) return card;
      const styles = override.rarity ? getRarityStyles(override.rarity) : {};
      const icon = override.iconName ? getCardIcon(override.iconName) : card.icon;
      return {
        ...card,
        ...styles,
        ...override,
        icon,
        isEdited: true,
      };
    });
    return [...baseWithOverrides, ...customCards];
  }, [customCards, cardOverrides]);

  // Filtered Deck for Codex
  const filteredDeck = useMemo(() => {
    if (codexFilter === "all") return activeDeck;
    if (codexFilter === "custom") return activeDeck.filter((c) => c.isCustom || c.isEdited);
    return activeDeck.filter((c) => c.rarity === codexFilter);
  }, [activeDeck, codexFilter]);

  // Card Draw & Flip state
  const [drawnCard, setDrawnCard] = useState<TwistCardDef>(() => activeDeck[0] || DEFAULT_TWIST_CARDS_DECK[0]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isFlipped, setIsFlipped] = useState(true);
  const [screenRumble, setScreenRumble] = useState(false);

  // In-card Live Action Mechanics
  const [actionTimer, setActionTimer] = useState<number | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [pollVotes, setPollVotes] = useState<Record<string, number>>({ ก: 0, ข: 0, ค: 0, ง: 0 });
  const [partnerStudent, setPartnerStudent] = useState<Student | null>(null);
  const [diceScore, setDiceScore] = useState<number | null>(null);
  const [isRollingDice, setIsRollingDice] = useState(false);
  const [appliedEffectToast, setAppliedEffectToast] = useState<string | null>(null);

  // Sound & Mute state
  const [isMuted, setIsMuted] = useState(false);

  // 3D Card Hover Angle
  const [cardMousePos, setCardMousePos] = useState({ x: 0, y: 0 });

  // ─── ADD / EDIT CARD MODAL STATE ───
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<TwistCardDef | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formSubtitle, setFormSubtitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formActionHint, setFormActionHint] = useState("");
  const [formRarity, setFormRarity] = useState<CardRarity>("legendary");
  const [formIconName, setFormIconName] = useState("Crown");
  const [formActionType, setFormActionType] = useState("custom_stars");
  const [formRewardStars, setFormRewardStars] = useState(2);
  const [formTimerSeconds, setFormTimerSeconds] = useState(30);
  const [formError, setFormError] = useState<string | null>(null);

  // Fallback student if list is empty
  const effectiveStudents = useMemo(() => {
    if (students.length > 0) return students;
    return [
      { id: "s1", name: "ด.ช. กิตติศักดิ์ เจริญสุข", number: 1, points: 15, nickname: "กิต" } as Student,
      { id: "s2", name: "ด.ญ. ชลธิชา สิทธิผล", number: 2, points: 18, nickname: "ฝน" } as Student,
      { id: "s3", name: "ด.ช. ธีรภัทร เมธากุล", number: 3, points: 12, nickname: "พีท" } as Student,
    ];
  }, [students]);

  // Sync initial student
  useEffect(() => {
    if (!activeStudent && effectiveStudents.length > 0) {
      setActiveStudent(effectiveStudents[0]);
    }
  }, [effectiveStudents, activeStudent]);

  // Audio helper
  const playSoundEffect = (type: "draw" | "reveal" | "win" | "chime" | "dice") => {
    if (isMuted) return;
    if (type === "draw") {
      try {
        const audio = new Audio("/sounds/common/whoosh.mp3");
        audio.volume = 0.65;
        audio.play().catch(() => sound.playTick());
      } catch {
        sound.playTick();
      }
    } else if (type === "reveal") {
      try {
        const audio = new Audio("/sounds/circus-wheel/reveal.wav");
        audio.volume = 0.8;
        audio.play().catch(() => sound.playStarChime());
      } catch {
        sound.playStarChime();
      }
    } else if (type === "win") {
      try {
        const sfx = new Audio("/sounds/circus-wheel/kaching.mp3");
        sfx.volume = 0.85;
        sfx.play().catch(() => sound.playWin());
      } catch {
        sound.playWin();
      }
    } else if (type === "chime") {
      sound.playStarChime();
    } else if (type === "dice") {
      sound.playPop();
    } else {
      sound.playPop();
    }
  };

  // Timer countdown engine
  useEffect(() => {
    if (!isTimerRunning || actionTimer === null || actionTimer <= 0) return;
    const interval = setInterval(() => {
      setActionTimer((prev) => {
        if (prev === null || prev <= 1) {
          setIsTimerRunning(false);
          sound.playAlarm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, actionTimer]);

  // ─── SPECTACULAR 3D CARD DRAW & REVEAL ACTION ───
  const handleDrawCard = (cardToDraw?: TwistCardDef) => {
    if (isDrawing) return;
    setIsDrawing(true);
    setIsFlipped(false);
    setActionTimer(null);
    setIsTimerRunning(false);
    setPartnerStudent(null);
    setDiceScore(null);
    setScreenRumble(true);
    setTimeout(() => setScreenRumble(false), 300);

    playSoundEffect("draw");

    // Phase 1: 3D Deck launch & summoning spin
    setTimeout(() => {
      const pick =
        cardToDraw ||
        activeDeck[Math.floor(Math.random() * activeDeck.length)] ||
        DEFAULT_TWIST_CARDS_DECK[0];
      setDrawnCard(pick);

      // Phase 2: Dramatic 3D Flip reveal
      setTimeout(() => {
        setIsFlipped(true);
        setIsDrawing(false);
        setScreenRumble(true);
        setTimeout(() => setScreenRumble(false), 400);
        playSoundEffect("reveal");

        if (pick.rarity === "legendary" || pick.rarity === "epic") {
          playSoundEffect("win");
          launchConfetti();
        } else {
          playSoundEffect("chime");
        }
      }, 500);
    }, 650);
  };

  // Pick random student from class
  const handleRandomizeStudent = () => {
    if (effectiveStudents.length === 0) return;
    const randomIndex = Math.floor(Math.random() * effectiveStudents.length);
    const chosen = effectiveStudents[randomIndex];
    setActiveStudent(chosen);
    sound.playPop();
  };

  // Roll Dice Action
  const handleRollDice = () => {
    if (isRollingDice) return;
    setIsRollingDice(true);
    playSoundEffect("dice");
    let count = 0;
    const interval = setInterval(() => {
      setDiceScore(Math.floor(Math.random() * 6) + 1);
      count++;
      if (count > 8) {
        clearInterval(interval);
        const finalScore = Math.floor(Math.random() * 6) + 1;
        setDiceScore(finalScore);
        setIsRollingDice(false);
        playSoundEffect("win");
        launchConfetti();
      }
    }, 70);
  };

  // Activate Card Rewards
  const handleApplyReward = (amount: number, reason: string) => {
    if (!activeStudent) return;
    if (onAwardPoints) {
      onAwardPoints(activeStudent.id, amount, reason);
    }
    playSoundEffect("win");
    launchConfetti();
    setAppliedEffectToast(`มอบ +${amount} แต้ม ให้ ${activeStudent.name} (${reason}) สำเร็จ! 🎉`);
    setTimeout(() => setAppliedEffectToast(null), 3000);
  };

  // Activate Row/Gang Bonus Reward
  const handleApplyGangReward = () => {
    if (!activeStudent) return;
    if (onAwardPoints) {
      onAwardPoints(activeStudent.id, 1, "โบนัสตอบถูกการ์ดยกแก๊ง");
    }
    const others = effectiveStudents.filter((s) => s.id !== activeStudent.id).slice(0, 4);
    others.forEach((o) => {
      if (onAwardPoints) onAwardPoints(o.id, 1, "โบนัสเพื่อนร่วมแถวตอบถูก");
    });

    playSoundEffect("win");
    launchConfetti();
    setAppliedEffectToast(`มอบแต้ม +1 ให้ ${activeStudent.name} และเพื่อนอีก ${others.length} คนยกแก๊ง! 🌟`);
    setTimeout(() => setAppliedEffectToast(null), 3000);
  };

  // Mouse move tilt effect
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 22;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -22;
    setCardMousePos({ x, y });
  };

  const handleMouseLeave = () => {
    setCardMousePos({ x: 0, y: 0 });
  };

  // ─── CARD CREATION & EDITING HANDLERS ───
  const handleOpenCreateCard = () => {
    setEditingCard(null);
    setFormTitle("");
    setFormSubtitle("");
    setFormDesc("");
    setFormActionHint("");
    setFormRarity("legendary");
    setFormIconName("Crown");
    setFormActionType("custom_stars");
    setFormRewardStars(2);
    setFormTimerSeconds(30);
    setFormError(null);
    setShowCardModal(true);
    sound.playPop();
  };

  const handleOpenEditCard = (card: TwistCardDef, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingCard(card);
    setFormTitle(card.title);
    setFormSubtitle(card.subtitle);
    setFormDesc(card.desc);
    setFormActionHint(card.actionHint);
    setFormRarity(card.rarity);
    setFormIconName(card.iconName || "Sparkles");
    setFormActionType(card.actionType || "custom_stars");
    setFormRewardStars(card.rewardStars || 2);
    setFormTimerSeconds(card.timerSeconds || 30);
    setFormError(null);
    setShowCardModal(true);
    sound.playPop();
  };

  const handleSaveCard = () => {
    if (!formTitle.trim()) {
      setFormError("กรุณากรอกชื่อการ์ดพลังพิเศษ");
      return;
    }
    if (!formDesc.trim()) {
      setFormError("กรุณากรอกคำอธิบายกติกาของการ์ด");
      return;
    }

    const styles = getRarityStyles(formRarity);
    const resolvedIcon = getCardIcon(formIconName);

    if (editingCard) {
      if (editingCard.isCustom) {
        // Edit custom card
        setCustomCards((prev) =>
          prev.map((c) =>
            c.id === editingCard.id
              ? {
                  ...c,
                  ...styles,
                  title: formTitle.trim(),
                  subtitle: formSubtitle.trim() || "Special Ability",
                  desc: formDesc.trim(),
                  actionHint: formActionHint.trim() || "ทำตามภารกิจบนการ์ด",
                  rarity: formRarity,
                  iconName: formIconName,
                  icon: resolvedIcon,
                  actionType: formActionType,
                  rewardStars: formRewardStars,
                  timerSeconds: formTimerSeconds,
                }
              : c
          )
        );
      } else {
        // Save override for default card
        setCardOverrides((prev) => ({
          ...prev,
          [editingCard.code]: {
            title: formTitle.trim(),
            subtitle: formSubtitle.trim() || editingCard.subtitle,
            desc: formDesc.trim(),
            actionHint: formActionHint.trim() || editingCard.actionHint,
            rarity: formRarity,
            iconName: formIconName,
            actionType: formActionType,
            rewardStars: formRewardStars,
            timerSeconds: formTimerSeconds,
          },
        }));
      }

      // Update current card if it's the one displayed
      if (drawnCard?.id === editingCard.id || drawnCard?.code === editingCard.code) {
        setDrawnCard({
          ...editingCard,
          ...styles,
          title: formTitle.trim(),
          subtitle: formSubtitle.trim() || editingCard.subtitle,
          desc: formDesc.trim(),
          actionHint: formActionHint.trim() || editingCard.actionHint,
          rarity: formRarity,
          iconName: formIconName,
          icon: resolvedIcon,
          actionType: formActionType,
          rewardStars: formRewardStars,
          timerSeconds: formTimerSeconds,
        });
      }
    } else {
      // New custom card
      const newCardCode = `TC-${activeDeck.length + 1 < 10 ? "0" : ""}${activeDeck.length + 1}`;
      const newCard: TwistCardDef = {
        id: `custom_${Date.now()}`,
        code: newCardCode,
        title: formTitle.trim(),
        subtitle: formSubtitle.trim() || "Custom Power",
        desc: formDesc.trim(),
        actionHint: formActionHint.trim() || "ทำตามภารกิจบนการ์ด",
        rarity: formRarity,
        ...styles,
        iconName: formIconName,
        icon: resolvedIcon,
        actionType: formActionType,
        rewardStars: formRewardStars,
        timerSeconds: formTimerSeconds,
        isCustom: true,
      };

      setCustomCards((prev) => [...prev, newCard]);
      setDrawnCard(newCard);
      setActiveTab("arena");
    }

    setShowCardModal(false);
    setFormError(null);
    playSoundEffect("win");
    launchConfetti();
    setAppliedEffectToast(`บันทึกการ์ด "${formTitle.trim()}" สำเร็จ! ✨`);
    setTimeout(() => setAppliedEffectToast(null), 3000);
  };

  const handleDeleteOrResetCard = (card: TwistCardDef, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (card.isCustom) {
      if (!window.confirm(`ต้องการลบการ์ด "${card.title}" หรือไม่?`)) return;
      setCustomCards((prev) => prev.filter((c) => c.id !== card.id));
      if (drawnCard?.id === card.id) {
        setDrawnCard(DEFAULT_TWIST_CARDS_DECK[0]);
      }
      sound.playPop();
    } else {
      if (!window.confirm(`ต้องการคืนค่าการ์ด "${card.title}" เป็นค่าเริ่มต้นหรือไม่?`)) return;
      setCardOverrides((prev) => {
        const next = { ...prev };
        delete next[card.code];
        return next;
      });
      sound.playPop();
    }
  };

  const handleResetEntireDeck = () => {
    if (!window.confirm("ต้องการคืนค่าเริ่มต้นของการ์ดทั้งหมดหรือไม่? (การ์ดที่สร้างเองและแก้ไขจะถูกลบทั้งหมด)")) return;
    setCustomCards([]);
    setCardOverrides({});
    setDrawnCard(DEFAULT_TWIST_CARDS_DECK[0]);
    sound.playPop();
  };

  const heroStyles = getRarityStyles(drawnCard.rarity);
  const HeroIconComp = drawnCard.icon || Sparkles;

  return (
    <div
      className={`relative flex flex-col min-h-[640px] max-h-[88vh] overflow-y-auto bg-gradient-to-b from-[#090C19] via-[#0E1328] to-[#05070E] text-white font-thai select-none rounded-3xl transition-transform ${
        screenRumble ? "animate-wiggle" : ""
      }`}
    >
      {/* ─── Holographic CSS Style Rules ─── */}
      <style jsx>{`
        @keyframes holoSweep {
          0% {
            transform: translateX(-150%) rotate(25deg);
          }
          100% {
            transform: translateX(250%) rotate(25deg);
          }
        }
        .holo-sweep {
          animation: holoSweep 3.5s ease-in-out infinite;
        }
        @keyframes celestialSpin {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }
        .celestial-spin {
          animation: celestialSpin 22s linear infinite;
        }
      `}</style>

      {/* ─── Ambient Glow Effects ─── */}
      <div className="pointer-events-none absolute top-0 left-1/4 h-[350px] w-96 rounded-full bg-purple-500/15 blur-3xl" />
      <div className="pointer-events-none absolute top-0 right-1/4 h-[350px] w-96 rounded-full bg-amber-500/15 blur-3xl" />

      {/* ─── 1. TOP HEADER & HUD ─── */}
      <header className="relative z-20 flex flex-wrap items-center justify-between px-6 py-3.5 border-b border-white/10 bg-black/60 backdrop-blur-xl gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 via-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/30">
            <Sparkles className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-fuchsia-400 to-purple-500 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-950 tracking-wider">
                CLASSROOM TWIST CARDS 3D
              </span>
              <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-black text-purple-300 border border-purple-400/30">
                {activeDeck.length} ใบในสำรับ
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-black text-white tracking-tight mt-0.5">
              🃏 โต๊ะประลองการ์ดพลิกเกม 3D Holographic
            </h1>
          </div>
        </div>

        {/* Header Navigation Actions */}
        <div className="flex items-center gap-2">
          {/* Tab Switcher */}
          <div className="flex items-center gap-1 bg-black/50 p-1 rounded-2xl border border-white/10">
            <button
              type="button"
              onClick={() => {
                setActiveTab("arena");
                sound.playPop();
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                activeTab === "arena"
                  ? "bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              🎴 โต๊ะเล่นการ์ด
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("codex");
                sound.playPop();
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "codex"
                  ? "bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span>📖 คลังการ์ด</span>
              <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-bold">
                {activeDeck.length}
              </span>
            </button>
          </div>

          {/* Quick Create Card Button */}
          <button
            type="button"
            onClick={handleOpenCreateCard}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 shadow-md hover:brightness-110 transition active:scale-95 cursor-pointer"
            title="สร้างการ์ดพลังพิเศษใหม่"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>เพิ่มการ์ดใหม่</span>
          </button>

          {/* Mute button */}
          <button
            type="button"
            onClick={() => {
              setIsMuted((prev) => !prev);
              sound.playPop();
            }}
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition active:scale-95 cursor-pointer"
            title={isMuted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-purple-300" />}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/30 transition active:scale-95 cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      </header>

      {/* Floating Action Toast */}
      {appliedEffectToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-500 px-6 py-3 text-xs sm:text-sm font-black text-white shadow-2xl animate-pop-bounce flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 fill-white" />
          <span>{appliedEffectToast}</span>
        </div>
      )}

      {/* ─── 2. VIEW 1: INTERACTIVE 3D CARD BATTLE ARENA ─── */}
      {activeTab === "arena" && (
        <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto w-full flex-1 flex flex-col justify-between">
          {/* Active Student Selector Ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-500/30 bg-purple-950/40 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                <span>👤 นักเรียนผู้ใช้การ์ดในรอบนี้:</span>
              </span>

              {activeStudent ? (
                <div className="flex items-center gap-2.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
                  <img
                    src={getStudentAvatarUrl(activeStudent)}
                    alt={activeStudent.name || ""}
                    className="h-7 w-7 rounded-lg object-contain bg-slate-900/50"
                    onError={(e) => {
                      e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                    }}
                  />
                  <span className="text-xs font-black text-white">
                    [เลขที่ {activeStudent.number}] {activeStudent.name}
                  </span>
                  {STARS_ENABLED && (
                  <span className="text-[10px] font-black text-amber-300 flex items-center gap-0.5">
                    ★ {activeStudent.points} แต้ม
                  </span>
                  )}
                </div>
              ) : (
                <span className="text-xs text-slate-400">ยังไม่ได้เลือกนักเรียน</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRandomizeStudent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 hover:brightness-110 px-3.5 py-1.5 text-xs font-black text-white shadow-md active:scale-95 transition cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>🎲 สุ่มนักเรียนใหม่</span>
              </button>

              <select
                value={activeStudent?.id || ""}
                onChange={(e) => {
                  const found = effectiveStudents.find((s) => s.id === e.target.value);
                  if (found) setActiveStudent(found);
                }}
                className="bg-slate-900 border border-white/20 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white outline-none cursor-pointer"
              >
                {effectiveStudents.map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                    #{s.number} {s.name}{STARS_ENABLED ? ` (★${s.points})` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ─── 3D ARENA PLAY TABLE (DECK STACK ON LEFT, HERO DRAWN CARD IN CENTER) ─── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-2">
            {/* Left: 3D MYSTERY DECK STACK */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center p-6 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md space-y-4 text-center">
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black uppercase tracking-wider text-purple-300">
                  กองการ์ดสำรับพลังพิเศษ
                </span>
                <span className="text-[10px] font-mono text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-full border border-amber-400/30">
                  {activeDeck.length} ใบ
                </span>
              </div>

              {/* Visual 3D Stack */}
              <div
                onClick={() => handleDrawCard()}
                className="relative cursor-pointer group my-2 transition-transform hover:scale-105 active:scale-95"
              >
                {/* 3 Stack Shadow Layers */}
                <div className="absolute top-3 left-3 w-44 h-64 rounded-2xl bg-indigo-950/80 border border-purple-500/40 shadow-lg transform rotate-6" />
                <div className="absolute top-1.5 left-1.5 w-44 h-64 rounded-2xl bg-purple-950/90 border border-purple-500/60 shadow-lg transform rotate-3" />

                {/* Top Deck Card Back */}
                <div className="relative w-44 h-64 rounded-2xl bg-gradient-to-br from-fuchsia-600 via-purple-700 to-indigo-900 border-2 border-purple-300 p-3 shadow-2xl flex flex-col items-center justify-between text-white overflow-hidden">
                  <div className="w-full flex justify-between items-center text-[10px] font-black opacity-80">
                    <span>TWIST</span>
                    <span>CARDS</span>
                  </div>

                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 text-3xl shadow-inner group-hover:rotate-12 transition-transform">
                    🔮
                  </div>

                  <div className="text-center">
                    <p className="text-[11px] font-black tracking-wider uppercase text-amber-300">
                      แตะเพื่อจั่วการ์ด
                    </p>
                    <p className="text-[9px] text-purple-200">สุ่มพลังพิเศษ 1 ใบ</p>
                  </div>
                </div>
              </div>

              {/* Draw Button */}
              <button
                type="button"
                onClick={() => handleDrawCard()}
                disabled={isDrawing}
                className="w-full rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 active:scale-95 transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {isDrawing ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>กำลังจั่วการ์ด 3D...</span>
                  </>
                ) : (
                  <>
                    <Dice5 className="w-4 h-4" />
                    <span>🎲 สุ่มจั่วการ์ดใหม่ทันที!</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenCreateCard}
                className="text-xs text-purple-300 hover:text-white flex items-center gap-1 font-bold transition hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>สร้างการ์ดพลังพิเศษของคุณครูเอง</span>
              </button>
            </div>

            {/* Center/Right: HERO DRAWN CARD WITH SPECTACULAR 3D HOLOGRAPHIC ANIMATION */}
            <div className="lg:col-span-8 flex flex-col items-center justify-center relative min-h-[460px]">
              {/* ─── DRAWING ANIMATION STATE ─── */}
              {isDrawing && (
                <div className="flex flex-col items-center justify-center py-12 space-y-6">
                  <motion.div
                    animate={{
                      rotateY: [0, 180, 360, 540],
                      scale: [0.88, 1.15, 1.05],
                      y: [-12, 12, -12],
                    }}
                    transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                    className="relative w-56 h-80 rounded-[2.2rem] bg-gradient-to-br from-fuchsia-600 via-purple-700 to-indigo-950 border-4 border-amber-300 p-5 shadow-[0_0_60px_rgba(217,70,239,0.8)] flex flex-col items-center justify-between text-white"
                  >
                    <div className="w-full flex justify-between items-center text-xs font-black tracking-widest text-amber-300">
                      <span>TWIST</span>
                      <span>CARDS</span>
                    </div>
                    <div className="grid h-24 w-24 place-items-center rounded-3xl bg-white/25 backdrop-blur-md border border-white/40 text-5xl shadow-2xl animate-spin">
                      🔮
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-black text-amber-300 animate-pulse tracking-wider">
                        กำลังเปิดเผยพลังพิเศษ...
                      </p>
                    </div>
                  </motion.div>
                  <div className="flex items-center gap-2 text-xs font-black text-purple-300">
                    <Sparkles className="w-4 h-4 animate-spin text-amber-300" />
                    <span>รวบรวมพลังเวทมนตร์แห่งห้องเรียน...</span>
                  </div>
                </div>
              )}

              {/* ─── REVEALED CARD (HOLOGRAPHIC 3D SPECTACLE) ─── */}
              {!isDrawing && drawnCard && (
                <div className="relative w-full max-w-lg space-y-4">
                  {/* Rotating Celestial Aura Glow behind card */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none -z-10">
                    <div
                      className={`w-[480px] h-[480px] rounded-full bg-gradient-to-tr ${heroStyles.auraClass} blur-3xl opacity-80 animate-pulse`}
                    />
                    <div
                      className="w-[420px] h-[420px] rounded-full celestial-spin opacity-40 blur-2xl"
                      style={{
                        background: `conic-gradient(from 0deg, transparent 0deg, ${drawnCard.glowColor} 90deg, transparent 180deg, ${drawnCard.glowColor} 270deg, transparent 360deg)`,
                      }}
                    />
                  </div>

                  {/* The 3D Interactive Card */}
                  <motion.div
                    key={`${drawnCard.id}-${drawnCard.code}`}
                    initial={{ scale: 0.65, rotateY: 180, opacity: 0, y: 40 }}
                    animate={{ scale: 1, rotateY: 0, opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 280, damping: 22 }}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeave}
                    style={{
                      transformStyle: "preserve-3d",
                      transform: `perspective(1000px) rotateX(${cardMousePos.y}deg) rotateY(${cardMousePos.x}deg)`,
                      boxShadow: `0 0 40px ${drawnCard.glowColor}`,
                    }}
                    className={`relative rounded-[2.2rem] border-4 ${drawnCard.borderColor} bg-gradient-to-b ${drawnCard.bgGradient} p-6 sm:p-7 shadow-2xl backdrop-blur-xl transition-all overflow-hidden`}
                  >
                    {/* Holographic Iridescent Foil Overlay */}
                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2.2rem]">
                      <div className="holo-sweep absolute -inset-full w-[250%] h-[250%] bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-60" />
                    </div>

                    {/* Top Rarity Badge & Action Buttons */}
                    <div className="relative z-10 flex items-center justify-between border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full bg-gradient-to-r ${drawnCard.foilGradient} px-3 py-1 text-[11px] font-black text-slate-950 uppercase shadow-xs flex items-center gap-1`}
                        >
                          <span>{drawnCard.rarityLabel}</span>
                        </span>
                        {drawnCard.isCustom && (
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-black text-amber-300 border border-amber-400/30">
                            ครูสร้างเอง
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-400">{drawnCard.code}</span>
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditCard(drawnCard, e)}
                          className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 transition active:scale-95 cursor-pointer"
                          title="แก้ไขการ์ดใบนี้"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="relative z-10 py-5 flex flex-col items-center text-center space-y-3">
                      {/* Icon Circle with Foil Sheen */}
                      <div className="relative">
                        <div
                          className="absolute inset-0 rounded-3xl blur-xl opacity-70 animate-pulse"
                          style={{ backgroundColor: drawnCard.glowColor }}
                        />
                        <div
                          className={`relative grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br ${drawnCard.foilGradient} text-slate-950 shadow-xl border-2 border-white/40 text-4xl`}
                        >
                          <HeroIconComp className="h-10 w-10 stroke-[2.3]" />
                        </div>
                      </div>

                      <div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1">
                          {drawnCard.title}
                        </h2>
                        <p className="text-xs font-bold text-amber-300 uppercase tracking-widest mt-0.5">
                          {drawnCard.subtitle}
                        </p>
                      </div>

                      {/* Card Description Box */}
                      <div className="w-full rounded-2xl bg-black/50 border border-white/15 p-4 text-xs sm:text-sm font-bold text-white/95 leading-relaxed shadow-inner">
                        {drawnCard.desc}
                      </div>

                      {/* Action Hint */}
                      <p className="text-[11px] font-bold text-purple-300 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                        <span>วิธีใช้: {drawnCard.actionHint}</span>
                      </p>
                    </div>

                    {/* ─── LIVE ACTION MECHANIC MODULE (DYNAMIC PER CARD) ─── */}
                    <div className="relative z-10 mt-2 pt-4 border-t border-white/10 space-y-3">
                      {/* Double XP Action */}
                      {drawnCard.actionType === "double_xp" && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-500/20 p-3 rounded-2xl border border-amber-400/30">
                          <div>
                            <p className="text-xs font-black text-amber-300">✨ กดเพื่อมอบแต้มดับเบิ้ล x2</p>
                            <p className="text-[10px] text-slate-300">รับแต้ม +2 ทันทีเมื่อตอบถูก</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyReward(2, "โบนัสตอบถูกการ์ดคะแนนคูณสอง x2")}
                            className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition active:scale-95 cursor-pointer"
                          >
                            ⭐ มอบ +2 แต้ม (Double XP)
                          </button>
                        </div>
                      )}

                      {/* Custom Stars Action */}
                      {drawnCard.actionType === "custom_stars" && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-500/20 p-3 rounded-2xl border border-amber-400/30">
                          <div>
                            <p className="text-xs font-black text-amber-300">
                              ⭐ มอบรางวัลพิเศษ (+{drawnCard.rewardStars || 2} แต้ม)
                            </p>
                            <p className="text-[10px] text-slate-300">{drawnCard.actionHint}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyReward(drawnCard.rewardStars || 2, `ภารกิจการ์ด ${drawnCard.title}`)
                            }
                            className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition active:scale-95 cursor-pointer"
                          >
                            ⭐ มอบ +{drawnCard.rewardStars || 2} แต้ม
                          </button>
                        </div>
                      )}

                      {/* Live Countdown Timer Module */}
                      {(drawnCard.actionType === "timer_15" ||
                        drawnCard.actionType === "timer_30" ||
                        drawnCard.actionType === "timer_60") && (
                        <div className="flex items-center justify-between gap-3 bg-purple-500/20 p-3 rounded-2xl border border-purple-400/30">
                          <div className="flex items-center gap-3">
                            <span className="text-3xl font-black font-mono tabular-nums text-yellow-300">
                              {actionTimer !== null
                                ? `${actionTimer}s`
                                : drawnCard.actionType === "timer_15"
                                ? "15s"
                                : drawnCard.actionType === "timer_30"
                                ? "30s"
                                : "60s"}
                            </span>
                            <div>
                              <p className="text-xs font-black text-white">เวลานับถอยหลังช่วยคิด</p>
                              <p className="text-[10px] text-purple-200">
                                {actionTimer === 0 ? "หมดเวลาแล้ว!" : "กดปุ่มเพื่อเริ่มจับเวลา"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (isTimerRunning) {
                                  setIsTimerRunning(false);
                                } else {
                                  if (actionTimer === null || actionTimer <= 0) {
                                    const defaultSecs =
                                      drawnCard.actionType === "timer_15"
                                        ? 15
                                        : drawnCard.actionType === "timer_30"
                                        ? 30
                                        : 60;
                                    setActionTimer(defaultSecs);
                                  }
                                  setIsTimerRunning(true);
                                  sound.playPop();
                                }
                              }}
                              className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3.5 py-2 text-xs font-black text-white shadow-xs transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                            >
                              {isTimerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                              <span>{isTimerRunning ? "หยุด" : "เริ่มจับเวลา"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const defaultSecs =
                                  drawnCard.actionType === "timer_15"
                                    ? 15
                                    : drawnCard.actionType === "timer_30"
                                    ? 30
                                    : 60;
                                setActionTimer(defaultSecs);
                                setIsTimerRunning(false);
                                sound.playPop();
                              }}
                              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 transition"
                              title="รีเซ็ตเวลา"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Partner Action */}
                      {drawnCard.actionType === "partner" && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-fuchsia-500/20 p-3 rounded-2xl border border-fuchsia-400/30">
                          <div>
                            <p className="text-xs font-black text-fuchsia-300">🤝 สุ่มคู่หูมาช่วยคิด 1 คน</p>
                            {partnerStudent ? (
                              <div className="flex items-center gap-2 mt-1">
                                <img
                                  src={getStudentAvatarUrl(partnerStudent)}
                                  alt={partnerStudent.name || ""}
                                  className="h-6 w-6 rounded-md object-contain bg-slate-900/50"
                                  onError={(e) => {
                                    e.currentTarget.src = "/icons/3d-clay/lion-trans.png";
                                  }}
                                />
                                <p className="text-[11px] font-bold text-white">
                                  คู่หูผู้ช่วย: [เลขที่ {partnerStudent.number}] {partnerStudent.name}
                                </p>
                              </div>
                            ) : (
                              <p className="text-[10px] text-slate-300">แตะเพื่อสุ่มเพื่อนในห้อง 1 คนมาช่วยตอบ</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const pool = effectiveStudents.filter((s) => s.id !== activeStudent?.id);
                              if (pool.length > 0) {
                                const pick = pool[Math.floor(Math.random() * pool.length)];
                                setPartnerStudent(pick);
                                playSoundEffect("win");
                                launchConfetti();
                              }
                            }}
                            className="rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:brightness-110 px-4 py-2 text-xs font-black text-white shadow-md transition active:scale-95 cursor-pointer"
                          >
                            👥 สุ่มเพื่อนคู่หู!
                          </button>
                        </div>
                      )}

                      {/* Classroom Poll Action */}
                      {drawnCard.actionType === "poll" && (
                        <div className="space-y-2 bg-sky-500/20 p-3 rounded-2xl border border-sky-400/30">
                          <p className="text-xs font-black text-sky-300">🗳️ นับคะแนนโหวตจากเพื่อนทั้งห้อง</p>
                          <div className="grid grid-cols-4 gap-2">
                            {(["ก", "ข", "ค", "ง"] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setPollVotes((prev) => ({ ...prev, [opt]: (prev[opt] || 0) + 1 }));
                                  sound.playPop();
                                }}
                                className="flex flex-col items-center justify-center p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 transition active:scale-95 cursor-pointer"
                              >
                                <span className="text-sm font-black text-amber-300">{opt}</span>
                                <span className="text-xs font-mono font-bold text-white">
                                  {pollVotes[opt] || 0}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Gang Bonus Action */}
                      {drawnCard.actionType === "gang_bonus" && (
                        <div className="flex items-center justify-between gap-3 bg-emerald-500/20 p-3 rounded-2xl border border-emerald-400/30">
                          <div>
                            <p className="text-xs font-black text-emerald-300">🎉 โบนัสยกแก๊งแถวเดียวกัน</p>
                            <p className="text-[10px] text-slate-300">มอบ +1 แต้มให้นักเรียนและเพื่อนร่วมแถวทุกคน</p>
                          </div>
                          <button
                            type="button"
                            onClick={handleApplyGangReward}
                            className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition active:scale-95 cursor-pointer"
                          >
                            🎁 แจกแต้มทั้งแถว (+1 แต้ม)
                          </button>
                        </div>
                      )}

                      {/* Lucky Dice Multiplier Action */}
                      {drawnCard.actionType === "dice_bonus" && (
                        <div className="flex items-center justify-between gap-3 bg-amber-500/20 p-3 rounded-2xl border border-amber-400/30">
                          <div className="flex items-center gap-3">
                            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-400 text-slate-950 font-black text-2xl shadow-md font-mono">
                              {diceScore !== null ? diceScore : "🎲"}
                            </div>
                            <div>
                              <p className="text-xs font-black text-amber-300">
                                {diceScore !== null ? `ได้แต้มคูณ ${diceScore} เท่า!` : "ทอยลูกเต๋านำโชค"}
                              </p>
                              <p className="text-[10px] text-slate-300">สุ่มแต้มคูณ 1 ถึง 6 แต้ม</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleRollDice}
                              disabled={isRollingDice}
                              className="rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-black text-slate-950 shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                            >
                              {isRollingDice ? "กำลังทอย..." : "🎲 ทอยเต๋า"}
                            </button>
                            {diceScore !== null && (
                              <button
                                type="button"
                                onClick={() => handleApplyReward(diceScore, `โบนัสลูกเต๋าทวีคูณ x${diceScore}`)}
                                className="rounded-xl bg-gradient-to-r from-yellow-400 to-orange-500 px-3 py-2 text-xs font-black text-slate-950 shadow-xs transition active:scale-95 cursor-pointer"
                              >
                                มอบ +{diceScore} แต้ม!
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Standard Success Reward Button */}
                      {(drawnCard.actionType === "shield" ||
                        drawnCard.actionType === "challenge_teacher" ||
                        drawnCard.actionType === "reroll") && (
                        <div className="flex items-center justify-between gap-3 bg-white/10 p-3 rounded-2xl border border-white/20">
                          <div>
                            <p className="text-xs font-black text-white">✨ กดเมื่อนักเรียนทำภารกิจสำเร็จ</p>
                            <p className="text-[10px] text-slate-300">บันทึกแต้มความดีเข้าสมุดสะสมแต้ม</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyReward(1, `ภารกิจการ์ด ${drawnCard.title}`)}
                            className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition active:scale-95 cursor-pointer"
                          >
                            ⭐ มอบ +1 แต้มความดี
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── 3. VIEW 2: FULL CARD CODEX & COLLECTION WITH ADD/EDIT ─── */}
      {activeTab === "codex" && (
        <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto w-full flex-1">
          {/* Header & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-base sm:text-xl font-black text-white flex items-center gap-2">
                <span>📖 คลังการ์ดพลังพิเศษทั้งหมด ({activeDeck.length} ใบ)</span>
              </h2>
              <p className="text-xs text-purple-200/80 mt-0.5">
                แตะการ์ดใบใดก็ได้เพื่อนำไปเล่นบนโต๊ะประลอง หรือสร้างการ์ดพลังพิเศษชุดใหม่ของคุณครูเอง
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenCreateCard}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md hover:brightness-110 transition active:scale-95 cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>เพิ่มการ์ดใหม่</span>
              </button>

              {(customCards.length > 0 || Object.keys(cardOverrides).length > 0) && (
                <button
                  type="button"
                  onClick={handleResetEntireDeck}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-bold text-slate-300 transition"
                  title="คืนค่าการ์ดเริ่มต้นทั้งหมด"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>คืนค่าเริ่มต้น</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-400">กรองตามระดับ:</span>
            {(
              [
                { key: "all", label: `ทั้งหมด (${activeDeck.length})` },
                { key: "legendary", label: `👑 ตำนาน (${activeDeck.filter((c) => c.rarity === "legendary").length})` },
                { key: "epic", label: `💜 มหากาพย์ (${activeDeck.filter((c) => c.rarity === "epic").length})` },
                { key: "rare", label: `💙 หายาก (${activeDeck.filter((c) => c.rarity === "rare").length})` },
                { key: "special", label: `💚 พิเศษ (${activeDeck.filter((c) => c.rarity === "special").length})` },
                { key: "custom", label: `✨ ปรับแต่งเอง (${activeDeck.filter((c) => c.isCustom || c.isEdited).length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setCodexFilter(f.key)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  codexFilter === f.key
                    ? "bg-purple-500 text-white shadow-md font-black"
                    : "bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredDeck.map((card) => {
              const IconComp = card.icon || Sparkles;
              return (
                <div
                  key={`${card.id}-${card.code}`}
                  className={`group relative flex flex-col justify-between rounded-3xl border-2 ${card.borderColor} bg-gradient-to-b ${card.bgGradient} p-4 shadow-lg hover:shadow-2xl transition-all hover:-translate-y-1.5 overflow-hidden`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full bg-gradient-to-r ${card.foilGradient} px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow-xs`}
                        >
                          {card.rarityLabel}
                        </span>
                        {card.isCustom && (
                          <span className="rounded-full bg-amber-400/20 px-1.5 py-0.2 text-[9px] font-black text-amber-300 border border-amber-400/30">
                            ครูสร้างเอง
                          </span>
                        )}
                        {card.isEdited && !card.isCustom && (
                          <span className="rounded-full bg-sky-400/20 px-1.5 py-0.2 text-[9px] font-black text-sky-300 border border-sky-400/30">
                            แก้ไขแล้ว
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditCard(card, e)}
                          className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 transition"
                          title="แก้ไขการ์ดใบนี้"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {(card.isCustom || card.isEdited) && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteOrResetCard(card, e)}
                            className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 transition"
                            title={card.isCustom ? "ลบการ์ดนี้" : "คืนค่าเริ่มต้นของการ์ดนี้"}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Card Icon & Title */}
                    <div className="flex items-center gap-3 my-3">
                      <div
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${card.foilGradient} text-slate-950 shadow-md group-hover:scale-110 transition-transform`}
                      >
                        <IconComp className="h-6 w-6 stroke-[2.3]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-white truncate leading-snug">{card.title}</h3>
                        <p className="text-[10px] font-bold text-amber-300 truncate">{card.subtitle}</p>
                      </div>
                    </div>

                    {/* Desc */}
                    <p className="text-[11px] font-medium text-slate-200 line-clamp-3 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="mt-4 pt-2.5 border-t border-white/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        handleDrawCard(card);
                        setActiveTab("arena");
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-black text-purple-300 group-hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      <span>🎴 นำไปเล่นบนโต๊ะ</span>
                      <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
                    </button>
                    <span className="text-[10px] font-mono text-slate-400">{card.code}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── 4. MODAL: ADD / EDIT CARD DIALOG ─── */}
      {showCardModal && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="relative w-full max-w-lg rounded-3xl border-2 border-amber-400 bg-gradient-to-b from-[#180E24] via-[#10081C] to-[#08040E] p-6 text-white shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-black text-amber-200">
                  {editingCard ? `✏️ แก้ไขการ์ดพลังพิเศษ (${editingCard.code})` : "✨ สร้างการ์ดพลังพิเศษใหม่"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCardModal(false);
                  setFormError(null);
                }}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-500/20 border border-rose-500/40 px-3.5 py-2 text-xs font-bold text-rose-300">
                ⚠️ {formError}
              </div>
            )}

            {/* Field 1: Title (Thai) */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-200 uppercase">
                ชื่อการ์ดภาษาไทย <span className="text-rose-400">*</span>:
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="เช่น ใบ้คำด้วยท่าทาง, เต้น 1 ท่าแลก 3 แต้ม, ตอบเป็นภาษาอังกฤษ..."
                className="w-full rounded-xl bg-black/60 border border-purple-500/40 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-bold"
              />
            </div>

            {/* Field 2: Subtitle (English) */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-200 uppercase">ชื่อภาษาอังกฤษ (Subtitle):</label>
              <input
                type="text"
                value={formSubtitle}
                onChange={(e) => setFormSubtitle(e.target.value)}
                placeholder="เช่น Charades Challenge, Dance Master, English Star..."
                className="w-full rounded-xl bg-black/60 border border-purple-500/40 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-medium"
              />
            </div>

            {/* Field 3: Rarity Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-200 uppercase">ระดับความแรร์ (Rarity):</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: "legendary", label: "👑 ตำนาน", color: "border-amber-400 text-amber-300" },
                    { key: "epic", label: "💜 มหากาพย์", color: "border-purple-400 text-purple-300" },
                    { key: "rare", label: "💙 หายาก", color: "border-sky-400 text-sky-300" },
                    { key: "special", label: "💚 พิเศษ", color: "border-emerald-400 text-emerald-300" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setFormRarity(r.key)}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-black transition cursor-pointer text-center ${
                      formRarity === r.key
                        ? `bg-white/20 ${r.color} shadow-md scale-105 border-2`
                        : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Field 4: Icon Picker */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-200 uppercase">เลือกไอคอนการ์ด:</label>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 p-2 rounded-2xl bg-black/50 border border-white/10 max-h-28 overflow-y-auto">
                {AVAILABLE_ICONS.map((item) => {
                  const Icon = item.icon;
                  const isSelected = formIconName === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setFormIconName(item.name)}
                      className={`grid h-8 w-8 place-items-center rounded-xl transition cursor-pointer ${
                        isSelected
                          ? "bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 scale-110 shadow-md font-black"
                          : "bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
                      }`}
                      title={item.label}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Field 5: Description */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-200 uppercase">
                คำอธิบายกติกา / พลังพิเศษ <span className="text-rose-400">*</span>:
              </label>
              <textarea
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                rows={3}
                placeholder="อธิบายรายละเอียดสิ่งที่นักเรียนต้องทำ หรือพลังพิเศษที่นักเรียนได้รับในคาบนี้..."
                className="w-full rounded-xl bg-black/60 border border-purple-500/40 p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-medium resize-none"
              />
            </div>

            {/* Field 6: Action Hint */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-200 uppercase">วิธีใช้สั้นๆ (Action Hint):</label>
              <input
                type="text"
                value={formActionHint}
                onChange={(e) => setFormActionHint(e.target.value)}
                placeholder="เช่น ตอบถูกรับแต้มคูณ 2, ใบ้ท่าทาง 30 วิ..."
                className="w-full rounded-xl bg-black/60 border border-purple-500/40 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-medium"
              />
            </div>

            {/* Field 7: Action Type */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-200 uppercase">ประเภทปุ่มแอ็กชันบนการ์ด:</label>
              <select
                value={formActionType}
                onChange={(e) => setFormActionType(e.target.value)}
                className="w-full rounded-xl bg-black/60 border border-purple-500/40 px-3.5 py-2.5 text-xs text-white outline-none cursor-pointer font-bold"
              >
                <option value="custom_stars" className="bg-slate-900 text-white">
                  ⭐ มอบแต้มความดี (กำหนดจำนวนแต้มเอง)
                </option>
                <option value="timer_30" className="bg-slate-900 text-white">
                  ⏱️ นาฬิกาจับเวลา 30 วินาที
                </option>
                <option value="timer_15" className="bg-slate-900 text-white">
                  ⏱️ นาฬิกาจับเวลา 15 วินาที
                </option>
                <option value="timer_60" className="bg-slate-900 text-white">
                  ⏱️ นาฬิกาจับเวลา 60 วินาที (1 นาที)
                </option>
                <option value="partner" className="bg-slate-900 text-white">
                  👥 สุ่มเพื่อนคู่หู (Think-Pair)
                </option>
                <option value="poll" className="bg-slate-900 text-white">
                  🗳️ โหวตช่วยเหลือทั้งห้อง (Classroom Poll)
                </option>
                <option value="gang_bonus" className="bg-slate-900 text-white">
                  🎉 โบนัสเพื่อนร่วมแถวยกแก๊ง
                </option>
                <option value="dice_bonus" className="bg-slate-900 text-white">
                  🎲 ทอยลูกเต๋าทวีคูณ (1-6 เท่า)
                </option>
                <option value="double_xp" className="bg-slate-900 text-white">
                  ⚡ คะแนนคูณสอง (Double XP)
                </option>
                <option value="shield" className="bg-slate-900 text-white">
                  🛡️ เกราะป้องกันตอบผิด / ท้าทายครู
                </option>
              </select>
            </div>

            {/* Reward Stars Setting if custom_stars */}
            {formActionType === "custom_stars" && (
              <div className="flex items-center justify-between gap-3 bg-amber-500/10 p-3 rounded-2xl border border-amber-400/30">
                <span className="text-xs font-bold text-amber-300">จำนวนแต้มที่มอบเมื่อทำสำเร็จ:</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 5].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFormRewardStars(st)}
                      className={`px-3 py-1 rounded-xl text-xs font-black transition cursor-pointer ${
                        formRewardStars === st
                          ? "bg-amber-400 text-slate-950 scale-105 shadow-sm"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      +{st} แต้ม
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setShowCardModal(false);
                  setFormError(null);
                }}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleSaveCard}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 text-xs font-black shadow-lg hover:brightness-110 transition active:scale-95 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingCard ? "บันทึกการแก้ไขการ์ด" : "สร้างและบันทึกลงสำรับ"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
