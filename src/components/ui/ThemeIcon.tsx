// 📌 หน้าที่: ไอคอนชุดเดียวของทั้งเว็บ (ธีมกระดาษสีน้ำ) — เส้นบาง lucide สีหมึก บนแผ่นสีน้ำอ่อนตามกลุ่มงาน
// แทนไอคอนดินปั้น 3D เดิม (/icons/3d-clay/*) ให้เข้ากับแบบที่ผู้ใช้อนุมัติ (Today/Catalog: เส้น 1.8)
import type { LucideIcon } from "lucide-react";

export type ThemeTone = "blue" | "sage" | "butter" | "peach" | "lilac" | "rose" | "paper";

const TONES: Record<ThemeTone, { bg: string; fg: string }> = {
  blue: { bg: "#E4E9FB", fg: "#3D5AD6" },
  sage: { bg: "#E5F2EA", fg: "#276F4B" },
  butter: { bg: "#FBF0D9", fg: "#8A5810" },
  peach: { bg: "#F9E6DC", fg: "#A84E2A" },
  lilac: { bg: "#EEE8F8", fg: "#5B45A8" },
  rose: { bg: "#FBE5E8", fg: "#BE3048" },
  paper: { bg: "#F1EBE1", fg: "#57525F" },
};

const SIZES = {
  sm: { box: "h-8 w-8 rounded-[10px]", icon: "h-[18px] w-[18px]" },
  md: { box: "h-10 w-10 rounded-xl", icon: "h-5 w-5" },
  lg: { box: "h-14 w-14 rounded-2xl", icon: "h-7 w-7" },
};

/** แผ่นไอคอนมีพื้นสีน้ำ (การ์ด/หัวหน้า) */
export function ThemeIcon({
  icon: Icon,
  tone = "paper",
  size = "md",
  muted = false,
  className = "",
}: {
  icon: LucideIcon;
  tone?: ThemeTone;
  size?: keyof typeof SIZES;
  muted?: boolean;
  className?: string;
}) {
  const t = TONES[tone];
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center ${s.box} ${muted ? "opacity-50 grayscale" : ""} ${className}`}
      style={{ background: t.bg, color: t.fg }}
    >
      <Icon className={s.icon} strokeWidth={1.8} />
    </span>
  );
}

export function toneColors(tone: ThemeTone) {
  return TONES[tone];
}
