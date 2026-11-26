"use client";

import React from "react";
import {
  LayoutDashboard,
  CheckSquare,
  Flag,
  FileText,
  Utensils,
  Sparkles,
  Milk,
  Heart,
  PiggyBank,
  BookOpen,
  Award,
  Target,
  Users,
  Compass,
  Tent,
  Smile,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { sound } from "@/lib/sound";

export type ClassroomCategoryKey =
  | "overview"
  | "attendance"
  | "assembly"
  | "homework"
  | "lunch"
  | "teeth"
  | "milk"
  | "health"
  | "saving"
  | "reading"
  | "character"
  | "competency"
  | "public_service"
  | "guidance"
  | "scout"
  | "club";

export interface NavCategoryItem {
  key: ClassroomCategoryKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  badge?: string;
  homeroomOnly?: boolean;
}

export const CLASSROOM_CATEGORIES: NavCategoryItem[] = [
  { key: "overview", label: "แดชบอร์ด", icon: LayoutDashboard, color: "text-amber-500" },
  { key: "attendance", label: "เช็คชื่อ", icon: CheckSquare, color: "text-emerald-500", badge: "หลัก" },
  { key: "assembly", label: "เช็คชื่อเข้าแถว", icon: Flag, color: "text-indigo-500", badge: "เช้า", homeroomOnly: true },
  { key: "homework", label: "เช็คงาน", icon: FileText, color: "text-blue-500" },
  { key: "lunch", label: "อาหารกลางวัน", icon: Utensils, color: "text-orange-500" },
  { key: "teeth", label: "แปรงฟัน", icon: Sparkles, color: "text-teal-500" },
  { key: "milk", label: "ดื่มนม", icon: Milk, color: "text-sky-500" },
  { key: "health", label: "สุขภาพ", icon: Heart, color: "text-rose-500" },
  { key: "saving", label: "ออมเงิน", icon: PiggyBank, color: "text-yellow-600" },
  { key: "reading", label: "อ่านคิดเขียน", icon: BookOpen, color: "text-indigo-500" },
  { key: "character", label: "คุณลักษณะ", icon: Award, color: "text-purple-500" },
  { key: "competency", label: "สมรรถนะ", icon: Target, color: "text-emerald-600" },
  { key: "public_service", label: "สาธารณประโยชน์", icon: Users, color: "text-teal-600" },
  { key: "guidance", label: "แนะแนว", icon: Compass, color: "text-cyan-600" },
  { key: "scout", label: "ลูกเสือ", icon: Tent, color: "text-amber-700" },
  { key: "club", label: "ชุมนุม", icon: Smile, color: "text-pink-500" },
];

interface ClassroomSidebarNavProps {
  activeCategory: ClassroomCategoryKey;
  onSelectCategory: (cat: ClassroomCategoryKey) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isHomeroom?: boolean;
}

export function ClassroomSidebarNav({
  activeCategory,
  onSelectCategory,
  isCollapsed,
  onToggleCollapse,
  isHomeroom = true,
}: ClassroomSidebarNavProps) {
  const visibleCategories = CLASSROOM_CATEGORIES.filter((item) => {
    if (item.homeroomOnly && isHomeroom === false) return false;
    return true;
  });

  return (
    <aside
      className={`shrink-0 transition-all duration-200 select-none print:hidden ${
        isCollapsed ? "w-16" : "w-52"
      }`}
    >
      <div className="rounded-[1.8rem] border-[2.5px] border-[#18181B] bg-[#FFFDF7] p-3 shadow-[4px_4px_0px_#18181B]">
        {/* Header: Label & Collapse Button */}
        <div className="mb-2 flex items-center justify-between border-b-2 border-dashed border-[#18181B]/20 px-1 pb-2">
          {!isCollapsed && (
            <span className="text-xs font-black tracking-wider text-[#18181B] uppercase">
              เมนูบันทึก
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              onToggleCollapse();
            }}
            className="grid h-7 w-7 place-items-center rounded-xl border-[1.5px] border-[#18181B] bg-white text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B] hover:bg-[#FFE600] active:translate-x-[1px] active:translate-y-[1px] transition-all"
            title={isCollapsed ? "ขยายเมนู" : "ย่อเมนู"}
          >
            {isCollapsed ? (
              <ChevronsRight className="h-4 w-4 stroke-[2.5]" />
            ) : (
              <ChevronsLeft className="h-4 w-4 stroke-[2.5]" />
            )}
          </button>
        </div>

        {/* 15+ Category Items */}
        <nav className="space-y-1.5">
          {visibleCategories.map((item) => {
            const isActive = activeCategory === item.key;
            const IconComponent = item.icon;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  sound.playPop();
                  onSelectCategory(item.key);
                }}
                className={`group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-all ${
                  isActive
                    ? "bg-[#FFE600] text-[#18181B] border-[2px] border-[#18181B] shadow-[2.5px_2.5px_0px_#18181B] font-black"
                    : "text-[#18181B]/80 border-[2px] border-transparent hover:border-[#18181B]/30 hover:bg-[#FCEB95]/40 hover:text-[#18181B]"
                } ${isCollapsed ? "justify-center px-0" : ""}`}
                title={item.label}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg transition-transform ${
                    isActive
                      ? "text-[#18181B]"
                      : `${item.color} group-hover:scale-110`
                  }`}
                >
                  <IconComponent className="h-4 w-4 stroke-[2.2]" />
                </span>

                {!isCollapsed && (
                  <span className="truncate text-left flex-1 font-bold">{item.label}</span>
                )}

                {!isCollapsed && item.badge && !isActive && (
                  <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#68CE9E] px-1.5 py-0.5 text-[9px] font-black text-[#18181B] shadow-[1px_1px_0px_#18181B]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
