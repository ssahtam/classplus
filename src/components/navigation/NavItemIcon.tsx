// 📌 หน้าที่: ไอคอนของรายการเมนูจาก registry — ใช้ร่วมกันใน Sidebar / MobileBottomNav / แคตตาล็อก
// ไอคอนเส้นบาง (lucide, stroke 1.8, สีตามตัวหนังสือ) ตามแบบ Today/Catalog ที่ผู้ใช้อนุมัติ
// แทนไอคอนดินปั้น 3D เดิม · ต่อรายการเลือกไอคอนตาม id ถ้าไม่มีใช้ไอคอนของกลุ่ม
"use client";

import { createElement } from "react";
import {
  Home,
  LayoutGrid,
  Gamepad2,
  Files,
  Users,
  CalendarCheck,
  Link2,
  Flag,
  Swords,
  Shapes,
  Dices,
  Timer,
  Trophy,
  UsersRound,
  Volume2,
  BookOpen,
  FileQuestion,
  ScanLine,
  Library,
  ClipboardList,
  BookMarked,
  ClipboardCheck,
  BarChart3,
  CalendarDays,
  Scale,
  Mail,
  ListOrdered,
  FlaskConical,
  Calculator,
  Ruler,
  UserRound,
  BadgeCheck,
  Building2,
  CreditCard,
  KeyRound,
  Presentation,
  GraduationCap,
  FileText,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import type { NavGroupId, NavItem } from "@/lib/navigation/registry";
import { ThemeIcon, type ThemeTone } from "@/components/ui/ThemeIcon";

const GROUP_ICONS: Record<NavGroupId, LucideIcon> = {
  today: Home,
  classroom: Users,
  teach: Presentation,
  plan: BookOpen,
  grading: GraduationCap,
  documents: FileText,
  account: UserRound,
  admin: ShieldCheck,
};

/** สีน้ำประจำกลุ่ม (ใช้กับแผ่นไอคอนในแคตตาล็อก) */
export const GROUP_TONES: Record<NavGroupId, ThemeTone> = {
  today: "blue",
  classroom: "sage",
  teach: "butter",
  plan: "lilac",
  grading: "peach",
  documents: "blue",
  account: "paper",
  admin: "rose",
};

const ITEM_ICONS: Record<string, LucideIcon> = {
  today: Home,
  "catalog-all": LayoutGrid,
  "catalog-games": Gamepad2,
  "catalog-documents": Files,
  classroom: Users,
  "classroom-daily": CalendarCheck,
  "teacher-links": Link2,
  racing: Flag,
  "tug-of-war": Swords,
  "live-quiz": Shapes,
  "randomizer-suite": Dices,
  "timer-suite": Timer,
  "scoreboard-suite": Trophy,
  "group-maker": UsersRound,
  "noise-meter": Volume2,
  "lesson-plan": BookOpen,
  worksheet: FileQuestion,
  "answer-sheet": ScanLine,
  "lesson-plan-prompt": Library,
  assignments: ClipboardList,
  gradebook: BookMarked,
  "exam-grading": ClipboardCheck,
  "item-analysis": BarChart3,
  reports: CalendarDays,
  "student-letter": Mail,
  "page-number": ListOrdered,
  edurtap: FlaskConical,
  "ioc-calculator": Calculator,
  "bmi-calculator": Ruler,
  profile: BadgeCheck,
  plans: CreditCard,
  "school-admin": Building2,
  "admin-payments": CreditCard,
  "admin-codes": KeyRound,
  "admin-research": BarChart3,
  timetable: CalendarDays,
  workload: Scale,
};

export function navIconFor(item: Pick<NavItem, "id" | "group">): LucideIcon {
  return ITEM_ICONS[item.id] ?? GROUP_ICONS[item.group];
}

/** ไอคอนเส้นล้วน (แถบข้าง / เมนูล่าง) — สีตามตัวหนังสือ */
export function NavItemIcon({
  item,
  muted = false,
  className = "h-4 w-4",
}: {
  item: NavItem;
  muted?: boolean;
  className?: string;
}) {
  return createElement(navIconFor(item), { className: `${className} ${muted ? "opacity-50" : ""}`, strokeWidth: 1.8, "aria-hidden": true });
}

/** แผ่นไอคอนสีน้ำตามกลุ่ม (การ์ดแคตตาล็อก) */
export function NavItemTile({ item, muted = false, size = "md" }: { item: NavItem; muted?: boolean; size?: "sm" | "md" | "lg" }) {
  return <ThemeIcon icon={navIconFor(item)} tone={GROUP_TONES[item.group]} size={size} muted={muted} />;
}
