"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { X, Sparkles, ChevronRight, ArrowLeft, Zap, Gamepad2, Layers } from "lucide-react";
import { sound } from "@/lib/sound";
import { QuickAIQuizModal } from "@/components/tools/QuickAIQuizModal";
import { STARS_ENABLED } from "@/lib/features";
import { Dices, Timer, Bomb, Volume2, UserRoundSearch, Trophy, UsersRound, Gift, Shapes, Flag, Swords, type LucideIcon } from "lucide-react";
import { ThemeIcon, type ThemeTone } from "@/components/ui/ThemeIcon";

// ============================================================================
// Types
// ============================================================================
export type ActivityCategory = "in_class" | "live_arena";

export interface SubTool {
  id: string;
  name: string;
  desc: string;
  icon?: string;
  badge?: string;
  badgeColor?: string;
  href?: string;
  toolId?: string; // ถ้ามี จะเรียก onSelectTool เพื่อเปิดแบบ In-place
  isInPlace?: boolean;
}

export interface ActivityTool {
  id: string;
  category: ActivityCategory;
  name: string;
  desc: string;
  icon?: string;
  imgSrc?: string;
  bannerImg?: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  isVip?: boolean;
  href?: string;           // ลิงก์ตรง (ถ้าต้องเปลี่ยนหน้า)
  toolId?: string;         // ID สำหรับ In-place modal
  isInPlace?: boolean;     // เปิดลอยทับในหน้าห้องเรียนทันที ไม่เปลี่ยน URL
  subTools?: SubTool[];    // เครื่องมือย่อยภายในกลุ่ม (ถ้ามี)
  subBadgeText?: string;   // ป้ายบอกจำนวน เช่น "3 สไตล์ในตัว"
  badge?: string;
  badgeColor?: string;
}

// ============================================================================
// 📌 MASTER LIST: เครื่องมือและกิจกรรมห้องเรียน Class+
//    แบ่งหมวดชัดเจน: เครื่องมือด่วนในห้อง (In-Place) vs สังเวียนเกมสด (Dual Screen)
// ============================================================================
// ไอคอนเส้นธีมสีน้ำ (แทนรูปดินปั้น 3D เดิมใน imgSrc)
const TOOL_ICONS: Record<string, LucideIcon> = {
  wheel_group: Dices, timer: Timer, time_bomb: Bomb, noise_meter: Volume2, random_student: UserRoundSearch,
  class_ranking: Trophy, group_maker: UsersRound, gachapon: Gift, live_quiz: Shapes, thunder_racing: Flag, tug_of_war: Swords,
};
const TOOL_TONES: Record<string, ThemeTone> = {
  wheel_group: "butter", timer: "blue", time_bomb: "rose", noise_meter: "peach", random_student: "sage",
  class_ranking: "butter", group_maker: "sage", gachapon: "lilac", live_quiz: "blue", thunder_racing: "peach", tug_of_war: "rose",
};

const ALL_CLASSROOM_ACTIVITIES: ActivityTool[] = [
  // ──────────── ⚡ เครื่องมือด่วนในห้อง (In-Place Classroom Tools) ────────────
  {
    id: "wheel_group",
    category: "in_class",
    name: "วงล้อเสี่ยงโชค 3-in-1",
    desc: "รวมวงล้อ 3 สไตล์: คลาสสิก 5-in-1, 3D ฟิสิกส์, สีเทียน 90s",
    icon: "🎡",
    imgSrc: "/icons/3d-clay/wheel-trans.png",
    bgColor: "bg-amber-50/80 hover:bg-amber-100/90",
    textColor: "text-amber-900",
    borderColor: "border-amber-200/90",
    subBadgeText: "3 สไตล์",
    subTools: [
      {
        id: "wheel_classic",
        toolId: "wheel",
        isInPlace: true,
        name: "วงล้อคลาสสิก (5-in-1 สุ่มด่วน)",
        desc: "สุ่มชื่อนักเรียน, คำศัพท์, สล็อต, ตัวอักษร, การ์ดสี (เปิดในห้องทันที)",
        icon: "🎡",
        badge: "เปิดในห้องทันที",
        badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      },
    ],
  },
  {
    id: "timer",
    category: "in_class",
    toolId: "timer",
    isInPlace: true,
    name: "จับเวลากิจกรรม & พักเบรก",
    desc: "แถบจับเวลาลอยมุมจอ พร้อมเสียงเตือน ไม่บังผังที่นั่ง",
    icon: "⏱️",
    imgSrc: "/icons/3d-clay/timer-trans.png",
    bgColor: "bg-cyan-50/80 hover:bg-cyan-100/90",
    textColor: "text-cyan-900",
    borderColor: "border-cyan-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-cyan-100 text-cyan-800 border-cyan-200",
  },
  {
    id: "time_bomb",
    category: "in_class",
    toolId: "time_bomb",
    isInPlace: true,
    name: "เกมกู้ระเบิดเวลา (Hot Potato)",
    desc: "เกมส่งต่อระเบิดลุ้นระทึก ส่งคำถามให้เพื่อนก่อนหมดเวลา",
    icon: "💣",
    bgColor: "bg-rose-50/80 hover:bg-rose-100/90",
    textColor: "text-rose-900",
    borderColor: "border-rose-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    id: "noise_meter",
    category: "in_class",
    toolId: "noise_meter",
    isInPlace: true,
    name: "เครื่องวัดเสียงห้องเรียน",
    desc: "ตรวจจับคลื่นไมโครโฟน คุมระดับเดซิเบลและเสียงดัง",
    icon: "🔊",
    imgSrc: "/icons/3d-clay/noise-meter-trans.png",
    bgColor: "bg-emerald-50/80 hover:bg-emerald-100/90",
    textColor: "text-emerald-900",
    borderColor: "border-emerald-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    id: "random_student",
    category: "in_class",
    toolId: "random_student",
    isInPlace: true,
    name: "สุ่มผู้โชคดีตอบคำถาม",
    desc: "ไฮไลต์สุ่มโต๊ะนักเรียนบนผังที่นั่งหน้ากระดานทันที",
    icon: "🎓",
    imgSrc: "/icons/3d-clay/grad-cap-trans.png",
    bgColor: "bg-teal-50/80 hover:bg-teal-100/90",
    textColor: "text-teal-900",
    borderColor: "border-teal-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-teal-100 text-teal-800 border-teal-200",
  },
  {
    id: "class_ranking",
    category: "in_class",
    toolId: "class_ranking",
    isInPlace: true,
    name: "จัดอันดับ & โพเดียมคนเก่ง",
    desc: "เวทีเกียรติยศอันดับ 1-3 ตามจำนวนดาวความดีของห้อง",
    icon: "🏆",
    imgSrc: "/icons/3d-clay/trophy-trans.png",
    bgColor: "bg-yellow-50/80 hover:bg-yellow-100/90",
    textColor: "text-yellow-900",
    borderColor: "border-yellow-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  {
    id: "group_maker",
    category: "in_class",
    toolId: "group_maker",
    isInPlace: true,
    name: "โหมดแบ่งกลุ่ม & สุ่มทีม",
    desc: "สลับหน้าจอเป็นมุมมองจัดทีม 2-6 กลุ่มบนผังที่นั่ง",
    icon: "👥",
    imgSrc: "/icons/3d-clay/school-trans.png",
    bgColor: "bg-blue-50/80 hover:bg-blue-100/90",
    textColor: "text-blue-900",
    borderColor: "border-blue-200/90",
    badge: "เปิดในห้องทันที",
    badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
  },
  {
    id: "gachapon",
    category: "in_class",
    name: "ตู้กาชาปอง & หีบสมบัติ",
    desc: "ควิซปลดล็อก แคปซูล & หีบสมบัติ แรร์ SSR สิทธิพิเศษ",
    icon: "🎁",
    imgSrc: "/icons/3d-clay/gift-trans.png",
    bgColor: "bg-pink-50/80 hover:bg-pink-100/90",
    textColor: "text-pink-900",
    borderColor: "border-pink-200/90",
    href: "/dashboard/tools/wheel?mode=gacha",
    badge: "ควิซปลดล็อก",
    badgeColor: "bg-pink-100 text-pink-800 border-pink-200",
  },

  // ──────────── 🎮 สังเวียนเกมสดแยกจอเด็กสแกน QR (Live Arena) ────────────
  {
    id: "live_quiz",
    category: "live_arena",
    name: "Class+ Live Arena",
    desc: "ควิซสด 4 สีเรขาคณิต ตอบผ่านมือถือ แยกจอโปรเจกเตอร์ครู โพเดียมสด",
    icon: "🎮",
    bannerImg: "/cards/card_bg_live_quiz.png",
    bgColor: "bg-purple-50/80 hover:bg-purple-100/90",
    textColor: "text-purple-900",
    borderColor: "border-purple-300",
    href: "/dashboard/live-quiz",
    badge: "⚡ แยก 2 จอครู-นักเรียน",
    badgeColor: "bg-purple-600 text-white border-purple-700",
  },
  {
    id: "thunder_racing",
    category: "live_arena",
    name: "ฮีโร่สายฟ้า ซิ่งทะลุคลาส",
    desc: "เกมแข่งรถตอบคำถาม 2D ซิ่ง 3 เลนวิชา ดวลความเร็ว ไนโตรสายรุ้ง เรียลไทม์",
    icon: "🏎️",
    bannerImg: "/cards/card_bg_thunder_racing.png",
    bgColor: "bg-indigo-50/80 hover:bg-indigo-100/90",
    textColor: "text-indigo-900",
    borderColor: "border-indigo-300",
    href: "/dashboard/tools/racing",
    badge: "⚡ แยก 2 จอครู-นักเรียน",
    badgeColor: "bg-indigo-600 text-white border-indigo-700",
  },
  {
    id: "tug_of_war",
    category: "live_arena",
    name: "ชักเย่อ 2 ทีม (Tug-of-War)",
    desc: "ตอบคำถามประลอง 2 ทีม แดง/น้ำเงิน ฟิสิกส์ดึงเชือก",
    icon: "🪢",
    bannerImg: "/cards/card_bg_tug_of_war.png",
    bgColor: "bg-rose-50/80 hover:bg-rose-100/90",
    textColor: "text-rose-900",
    borderColor: "border-rose-300",
    href: "/dashboard/tools/tug-of-war",
    badge: "⚡ แยก 2 จอครู-นักเรียน",
    badgeColor: "bg-rose-600 text-white border-rose-700",
  },
];

/** ระบบดาวปิด → ซ่อน "จัดอันดับตามดาว" */
export const CLASSROOM_ACTIVITIES: ActivityTool[] = ALL_CLASSROOM_ACTIVITIES.filter((t) => STARS_ENABLED || t.id !== "class_ranking");

// ============================================================================
// Component: SubToolSelector
// ============================================================================
function SubToolSelector({
  parentTool,
  onBack,
  onSelectSubTool,
}: {
  parentTool: ActivityTool;
  onBack: () => void;
  onSelectSubTool: (sub: SubTool) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Back Button & Group Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-black text-slate-700 transition cursor-pointer shadow-2xs active:scale-95"
        >
          <ArrowLeft className="w-4 h-4 text-amber-700" />
          <span>กลับหน้ารวมกิจกรรม</span>
        </button>

        <span className="text-xs font-bold text-slate-400">
          เลือกรูปแบบที่ต้องการเปิดใช้งาน
        </span>
      </div>

      {/* Parent Tool Identity Banner */}
      <div className={`flex items-center gap-4 p-4 rounded-3xl border-2 ${parentTool.borderColor} ${parentTool.bgColor}`}>
        {parentTool.imgSrc ? (
          <ThemeIcon icon={TOOL_ICONS[parentTool.id] ?? Sparkles} tone={TOOL_TONES[parentTool.id] ?? "butter"} size="lg" />
        ) : (
          <span className="text-4xl shrink-0">{parentTool.icon}</span>
        )}
        <div>
          <h3 className={`font-black text-base sm:text-lg ${parentTool.textColor}`}>{parentTool.name}</h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{parentTool.desc}</p>
        </div>
      </div>

      {/* Sub-tools List */}
      <div className="space-y-3">
        {parentTool.subTools!.map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => onSelectSubTool(sub)}
            className="w-full flex items-center justify-between gap-4 rounded-3xl border-2 border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50/40 p-4 sm:p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] cursor-pointer group min-h-[64px]"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-2xl shrink-0 border border-amber-200 group-hover:scale-105 transition-transform">
                {sub.icon || "✨"}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm sm:text-base text-slate-900 group-hover:text-amber-900 transition-colors">
                    {sub.name}
                  </span>
                  {sub.badge && (
                    <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border shadow-2xs ${sub.badgeColor || "bg-amber-100 text-amber-900 border-amber-200"}`}>
                      {sub.badge}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 line-clamp-1">{sub.desc}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-amber-600 group-hover:translate-x-1 transition-transform shrink-0">
              <span>{sub.isInPlace ? "เปิดทันที" : "เข้าใช้งาน"}</span>
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </button>
        ))}
      </div>


    </div>
  );
}

// ============================================================================
// Component: ActivityHubModal
// ============================================================================
interface ActivityHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTool: (toolId: string) => void;
}

export function ActivityHubModal({ isOpen, onClose, onSelectTool }: ActivityHubModalProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActivityCategory>("in_class");
  const [expandedGroup, setExpandedGroup] = useState<ActivityTool | null>(null);
  const [isOpenQuickQuizModal, setIsOpenQuickQuizModal] = useState(false);

  if (!isOpen) return null;

  const handleToolClick = (tool: ActivityTool) => {
    sound.playPop();

    // กรณีเป็นการ์ดที่มีตัวเลือกย่อย (subTools)
    if (tool.subTools && tool.subTools.length > 0) {
      setExpandedGroup(tool);
      return;
    }

    // กรณีเป็นเครื่องมือเปิดลอยในห้อง (In-Place)
    if (tool.isInPlace && tool.toolId) {
      onClose();
      setExpandedGroup(null);
      onSelectTool(tool.toolId);
      return;
    }

    // กรณีเป็นเกมสดที่ต้องนำทางเปลี่ยนหน้า
    if (tool.href) {
      onClose();
      setExpandedGroup(null);
      const targetHref = tool.href.includes("?")
        ? `${tool.href}&from=classroom`
        : `${tool.href}?from=classroom`;
      router.push(targetHref);
    } else if (tool.toolId) {
      onClose();
      setExpandedGroup(null);
      onSelectTool(tool.toolId);
    }
  };

  const handleSubToolSelect = (sub: SubTool) => {
    sound.playPop();
    onClose();
    setExpandedGroup(null);

    // ถ้าเป็น In-place ให้เรียก onSelectTool ทันที ไม่เปลี่ยนหน้า
    if (sub.isInPlace && sub.toolId) {
      onSelectTool(sub.toolId);
      return;
    }

    if (sub.href) {
      const targetHref = sub.href.includes("?")
        ? `${sub.href}&from=classroom`
        : `${sub.href}?from=classroom`;
      router.push(targetHref);
    } else if (sub.toolId) {
      onSelectTool(sub.toolId);
    }
  };

  const handleClose = () => {
    setExpandedGroup(null);
    onClose();
  };

  const visibleTools = CLASSROOM_ACTIVITIES.filter(
    (t) => t.category === activeTab
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 sm:p-6 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border-2 border-slate-100 bg-white p-5 sm:p-7 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-tr from-amber-200 to-amber-100 text-amber-800 shadow-inner">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                ศูนย์รวมกิจกรรมและเกมห้องเรียน
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500 font-medium">
                เครื่องมือสุ่มลุ้นรางวัล & สังเวียนเกมสดกระตุ้นการมีส่วนร่วมในคาบเรียน
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="grid h-10 w-10 place-items-center rounded-2xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2-Category Tab Selector */}
        {!expandedGroup && (
          <div className="mt-4 flex rounded-2xl bg-slate-100/90 p-1.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("in_class");
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[48px] ${
                activeTab === "in_class"
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200/60"
                  : "text-slate-500 hover:text-slate-800 hover:bg-white/50"
              }`}
            >
              <Zap className="h-4 w-4 text-amber-500" />
              <span>⚡ เครื่องมือด่วนในห้อง ({CLASSROOM_ACTIVITIES.filter(t => t.category === "in_class").length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playPop();
                setActiveTab("live_arena");
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer min-h-[48px] ${
                activeTab === "live_arena"
                  ? "bg-white text-purple-900 shadow-sm border border-purple-200/60"
                  : "text-slate-500 hover:text-slate-800 hover:bg-white/50"
              }`}
            >
              <Gamepad2 className="h-4 w-4 text-purple-600" />
              <span>🎮 สังเวียนเกมสด (QR Join) ({CLASSROOM_ACTIVITIES.filter(t => t.category === "live_arena").length})</span>
            </button>
          </div>
        )}

          {/* ⚡ Quick AI Quiz Generator Banner (1-Field, 5s) */}
          {activeTab === "live_arena" && !expandedGroup && (
            <div className="mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-100 via-orange-50 to-amber-50 p-3.5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400 text-amber-950 font-black shadow-sm">
                  <Zap className="h-5 w-5 fill-amber-950 text-amber-950" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
                    <span>ยังไม่มีชุดคำถาม? สร้างโจทย์ควิซด่วนด้วย AI ใน 5 วินาที</span>
                    <span className="rounded-full bg-amber-400 px-2 py-0.2 text-[9px] font-black text-amber-950">1-Field Fast</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 font-medium">
                    พิมพ์แค่ชื่อวิชาหรือบทเรียน เช่น "คณิต ป.4 บวกเศษส่วน" แล้วเริ่มเล่นเกมสดได้ทันที
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpenQuickQuizModal(true)}
                className="w-full sm:w-auto shrink-0 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>⚡ สร้างโจทย์ 5 วิ</span>
              </button>
            </div>
          )}

        {/* Content Area */}
        <div className="mt-5">
          {expandedGroup ? (
            <SubToolSelector
              parentTool={expandedGroup}
              onBack={() => setExpandedGroup(null)}
              onSelectSubTool={handleSubToolSelect}
            />
          ) : (
            <div className={`grid gap-3.5 ${
              activeTab === "live_arena"
                ? "grid-cols-1 sm:grid-cols-3"
                : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
            }`}>
              {visibleTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => handleToolClick(tool)}
                  className={`group relative flex flex-col justify-between rounded-3xl border-2 ${tool.borderColor} ${tool.bgColor} p-4 text-left transition-all duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-95 cursor-pointer min-h-[120px] sm:min-h-[140px]`}
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between w-full mb-2">
                    <ThemeIcon
                      icon={TOOL_ICONS[tool.id] ?? Sparkles}
                      tone={TOOL_TONES[tool.id] ?? "butter"}
                      size="md"
                      className="transition-transform group-hover:scale-110"
                    />

                    {tool.badge && (
                      <span className={`text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full border shadow-2xs ${tool.badgeColor || "bg-amber-100 text-amber-900 border-amber-200"}`}>
                        {tool.badge}
                      </span>
                    )}
                    {tool.subBadgeText && (
                      <span className="text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500 text-white border border-amber-600 shadow-2xs">
                        {tool.subBadgeText}
                      </span>
                    )}
                  </div>

                  {/* Body Info */}
                  <div>
                    <h3 className={`font-black text-sm sm:text-base ${tool.textColor} line-clamp-1`}>
                      {tool.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {tool.desc}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ⚡ Quick AI Quiz Modal */}
        {isOpenQuickQuizModal && (
          <QuickAIQuizModal
            isOpen={isOpenQuickQuizModal}
            onClose={() => setIsOpenQuickQuizModal(false)}
          />
        )}
      </div>
    </div>
  );
}
