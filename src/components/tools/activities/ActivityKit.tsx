"use client";

import React, { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { Volume2, VolumeX, X, Play, Minus, Plus, LucideIcon } from "lucide-react";

export type ActivityAccent =
  | "pink"
  | "orange"
  | "violet"
  | "indigo"
  | "rose"
  | "emerald"
  | "sky"
  | "circus"
  | "amber"
  | "slate"
  | "mystic"
  | "lab";

export type ActivityTone = "light" | "dark";

export interface AccentConfig {
  grad: string;
  solid: string;
  text: string;
  active: string;
  glow: string;
  border: string;
}

export const ACCENTS: Record<ActivityAccent, AccentConfig> = {
  pink: {
    grad: "from-pink-500 to-rose-500",
    solid: "bg-pink-500",
    text: "text-pink-600",
    active: "border-pink-400 bg-pink-50 text-pink-700 shadow-md shadow-pink-500/10",
    glow: "shadow-pink-500/30",
    border: "border-pink-300",
  },
  orange: {
    grad: "from-orange-500 to-red-500",
    solid: "bg-orange-500",
    text: "text-orange-600",
    active: "border-orange-400 bg-orange-50 text-orange-700 shadow-md shadow-orange-500/10",
    glow: "shadow-orange-500/30",
    border: "border-orange-300",
  },
  violet: {
    grad: "from-violet-600 to-fuchsia-500",
    solid: "bg-violet-600",
    text: "text-violet-600",
    active: "border-violet-400 bg-violet-50 text-violet-700 shadow-md shadow-violet-500/10",
    glow: "shadow-violet-500/30",
    border: "border-violet-300",
  },
  indigo: {
    grad: "from-purple-600 to-indigo-500",
    solid: "bg-indigo-500",
    text: "text-indigo-600",
    active: "border-indigo-400 bg-indigo-50 text-indigo-700 shadow-md shadow-indigo-500/10",
    glow: "shadow-indigo-500/30",
    border: "border-indigo-300",
  },
  rose: {
    grad: "from-pink-500 to-rose-400",
    solid: "bg-rose-500",
    text: "text-rose-600",
    active: "border-rose-400 bg-rose-50 text-rose-700 shadow-md shadow-rose-500/10",
    glow: "shadow-rose-500/30",
    border: "border-rose-300",
  },
  emerald: {
    grad: "from-emerald-500 to-teal-500",
    solid: "bg-emerald-500",
    text: "text-emerald-600",
    active: "border-emerald-400 bg-emerald-50 text-emerald-700 shadow-md shadow-emerald-500/10",
    glow: "shadow-emerald-500/30",
    border: "border-emerald-300",
  },
  sky: {
    grad: "from-sky-500 to-blue-500",
    solid: "bg-sky-500",
    text: "text-sky-600",
    active: "border-sky-400 bg-sky-50 text-sky-700 shadow-md shadow-sky-500/10",
    glow: "shadow-sky-500/30",
    border: "border-sky-300",
  },
  circus: {
    grad: "from-amber-400 via-orange-500 to-red-500",
    solid: "bg-amber-500",
    text: "text-amber-400",
    active: "border-amber-400/80 bg-amber-500/20 text-amber-200 shadow-md shadow-amber-500/20",
    glow: "shadow-amber-500/40",
    border: "border-amber-400/50",
  },
  amber: {
    grad: "from-amber-400 to-orange-500",
    solid: "bg-amber-500",
    text: "text-amber-600",
    active: "border-amber-400 bg-amber-50 text-amber-700 shadow-md shadow-amber-500/10",
    glow: "shadow-amber-500/30",
    border: "border-amber-300",
  },
  slate: {
    grad: "from-slate-600 to-slate-800",
    solid: "bg-slate-700",
    text: "text-slate-700",
    active: "border-slate-400 bg-slate-50 text-slate-800 shadow-md",
    glow: "shadow-slate-500/30",
    border: "border-slate-300",
  },
  mystic: {
    grad: "from-fuchsia-500 to-purple-500",
    solid: "bg-fuchsia-500",
    text: "text-fuchsia-300",
    active: "border-fuchsia-400/70 bg-fuchsia-500/15 text-white shadow-md shadow-fuchsia-500/20",
    glow: "shadow-fuchsia-500/40",
    border: "border-fuchsia-400/50",
  },
  lab: {
    grad: "from-emerald-500 to-teal-500",
    solid: "bg-emerald-500",
    text: "text-emerald-300",
    active: "border-emerald-400/70 bg-emerald-500/15 text-white shadow-md shadow-emerald-500/20",
    glow: "shadow-emerald-500/40",
    border: "border-emerald-400/50",
  },
};

export const NEUTRALS = {
  light: {
    card: "bg-white/95 border-amber-200/80 text-slate-800 shadow-soft-xl backdrop-blur-md rounded-[2.5rem]",
    section: "bg-amber-50/40 border-amber-100 rounded-3xl",
    muted: "text-slate-500",
    faint: "text-slate-400",
    option: "border-slate-200/90 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/40 rounded-2xl shadow-2xs transition",
    stepperBtn: "bg-white border-slate-200/90 text-slate-700 hover:bg-amber-50 rounded-xl shadow-2xs transition",
    corner: "bg-white/95 border-amber-200/80 text-slate-700 hover:bg-amber-50 hover:border-amber-300 shadow-soft-xs transition backdrop-blur-sm",
  },
  dark: {
    card: "bg-slate-950/80 border-white/10 text-white shadow-[0_24px_80px_rgba(0,0,0,0.5)] backdrop-blur-xl rounded-[2.5rem]",
    section: "bg-white/[0.04] border-white/10 rounded-3xl",
    muted: "text-white/60",
    faint: "text-white/40",
    option: "border-white/10 bg-white/[0.04] text-white/80 hover:border-white/25 rounded-2xl",
    stepperBtn: "bg-white/10 border-white/15 text-white hover:bg-white/20 rounded-xl",
    corner: "bg-white/10 border-white/20 text-white hover:bg-white/20 backdrop-blur-md",
  },
};

interface ActivityContextType {
  accent: AccentConfig;
  neutral: typeof NEUTRALS.light;
}

const ActivityContext = createContext<ActivityContextType>({
  accent: ACCENTS.indigo,
  neutral: NEUTRALS.light,
});

export function useActivityKit() {
  return useContext(ActivityContext);
}

import { setGlobalMuted } from "./activityAudio";

export function useActivityMuted(toolKey: string, defaultMuted = false) {
  const storageKey = `activity_muted:${toolKey}`;
  const [muted, setMutedState] = useState<boolean>(() => {
    if (typeof window === "undefined") return defaultMuted;
    try {
      const saved = localStorage.getItem(storageKey);
      const isM = saved === null ? defaultMuted : saved === "1";
      setGlobalMuted(isM);
      return isM;
    } catch {
      return defaultMuted;
    }
  });

  const setMuted = useCallback(
    (action: boolean | ((prev: boolean) => boolean)) => {
      setMutedState((prev) => {
        const next = typeof action === "function" ? action(prev) : action;
        try {
          localStorage.setItem(storageKey, next ? "1" : "0");
        } catch {}
        setGlobalMuted(next);
        return next;
      });
    },
    [storageKey]
  );

  const toggleMute = useCallback(() => setMuted((prev) => !prev), [setMuted]);
  return { muted, setMuted, toggleMute };
}

export interface ActivityHeaderProps {
  tone?: ActivityTone;
  accent: ActivityAccent;
  icon: LucideIcon;
  title: string;
  muted?: boolean;
  onToggleMute?: () => void;
  onClose?: () => void;
  closeDisabled?: boolean;
  toolbar?: ReactNode;
  endActions?: ReactNode;
}

/** ธีมอาร์เคด (tone light): ขอบหมึก + เงาแข็ง ชุดเดียวกับ components/arcade */
const ARCADE_PILL = "rounded-2xl border-2 border-[#2B2A33] bg-white text-[#2B2A33] shadow-[0_3px_0_#2B2A33]";
const ARCADE_ROUND = "rounded-xl border-2 border-[#2B2A33] bg-white text-[#2B2A33] shadow-[0_3px_0_#2B2A33] hover:bg-[#FFF8E6] active:translate-y-[2px] active:shadow-[0_1px_0_#2B2A33]";

export function ActivityHeader({
  tone = "light",
  accent,
  icon: Icon,
  title,
  muted,
  onToggleMute,
  onClose,
  closeDisabled,
  toolbar,
  endActions,
}: ActivityHeaderProps) {
  const neutral = NEUTRALS[tone];
  const accentCfg = ACCENTS[accent];

  return (
    <>
      <div className="absolute top-4 left-4 sm:top-5 sm:left-5 z-[70] flex items-center gap-2 max-w-[calc(100%-8.5rem)] sm:max-w-[calc(100%-10rem)]">
        <div
          className={`flex h-11 sm:h-12 min-w-0 items-center gap-2 py-1 pl-1 pr-4 font-thai ${tone === "light" ? ARCADE_PILL : `rounded-full border ${neutral.corner}`}`}
        >
          <span
            className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center ${tone === "light" ? "rounded-xl border-2 border-[#2B2A33] bg-[#FFD45A] text-[#2B2A33]" : `rounded-full bg-gradient-to-br text-white ${accentCfg.grad}`}`}
          >
            <Icon className="h-5 w-5" />
          </span>
          <span className={`truncate text-sm sm:text-base tracking-tight ${tone === "light" ? "font-extrabold font-[family-name:var(--font-prompt)]" : "font-black"}`}>{title}</span>
        </div>
        {toolbar && <div className="hidden lg:flex items-center gap-2 ml-2">{toolbar}</div>}
      </div>

      {toolbar && (
        <div className="lg:hidden absolute inset-x-4 top-[4.25rem] sm:top-[4.75rem] z-[70] flex items-center justify-center">
          {toolbar}
        </div>
      )}

      <div className="absolute top-4 right-4 sm:top-5 sm:right-5 z-[70] flex items-center gap-2">
        {endActions}
        {onToggleMute && (
          <button
            type="button"
            onClick={onToggleMute}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center transition-all ${tone === "light" ? ARCADE_ROUND : `rounded-full border hover:scale-105 active:scale-95 ${neutral.corner}`}`}
            aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"}
            title={muted ? "เปิดเสียง" : "ปิดเสียง"}
          >
            {muted ? <VolumeX className="h-5 w-5 opacity-60" /> : <Volume2 className="h-5 w-5" />}
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center transition-all disabled:opacity-40 disabled:pointer-events-none ${tone === "light" ? ARCADE_ROUND : `rounded-full border hover:scale-105 active:scale-95 ${neutral.corner}`}`}
            aria-label="ปิด"
            title="ปิด"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
    </>
  );
}

export function ActivitySetupOverlay({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`absolute inset-0 z-[60] overflow-y-auto overscroll-contain ${className}`}>
      <div className="flex min-h-full items-center justify-center px-4 pb-8 pt-20 sm:px-6">{children}</div>
    </div>
  );
}

export interface ActivitySetupCardProps {
  accent: ActivityAccent;
  tone?: ActivityTone;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  startLabel: string;
  startIcon?: LucideIcon;
  onStart: () => void;
  startDisabled?: boolean;
  footer?: ReactNode;
  className?: string;
}

export function ActivitySetupCard({
  accent,
  tone = "light",
  title = "ตั้งค่าก่อนเริ่ม",
  subtitle,
  children,
  startLabel,
  startIcon: StartIcon = Play,
  onStart,
  startDisabled,
  footer,
  className = "",
}: ActivitySetupCardProps) {
  const accentCfg = ACCENTS[accent];
  const neutralCfg = NEUTRALS[tone];
  const ctxVal = { accent: accentCfg, neutral: neutralCfg };

  return (
    <ActivityContext.Provider value={ctxVal}>
      <div
        className={`relative w-full max-w-2xl rounded-[32px] border p-5 sm:p-8 font-thai ${neutralCfg.card} ${className}`}
      >
        <header className="text-center">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">{title}</h2>
          {subtitle && <p className={`mt-1 text-sm font-semibold ${neutralCfg.muted}`}>{subtitle}</p>}
        </header>

        <div className="mt-6 flex flex-col gap-4">{children}</div>

        <button
          type="button"
          onClick={onStart}
          disabled={startDisabled}
          className={`mt-6 flex h-16 w-full items-center justify-center gap-2.5 rounded-full bg-gradient-to-r text-lg font-black text-white shadow-xl transition-all hover:-translate-y-0.5 hover:shadow-2xl active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 ${accentCfg.grad} ${accentCfg.glow}`}
        >
          <StartIcon className="h-5 w-5 shrink-0 fill-current" />
          {startLabel}
        </button>

        {footer && <div className={`mt-3 text-center text-xs font-medium ${neutralCfg.faint}`}>{footer}</div>}
      </div>
    </ActivityContext.Provider>
  );
}

export interface ActivitySectionProps {
  step?: number | string;
  title: string;
  hint?: string;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function ActivitySection({ step, title, hint, aside, children, className = "" }: ActivitySectionProps) {
  const { accent, neutral } = useActivityKit();
  return (
    <section className={`rounded-3xl border p-4 sm:p-5 ${neutral.section} ${className}`}>
      <div className={`flex items-center gap-2.5 ${children ? "mb-3.5" : ""}`}>
        {step !== undefined && (
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black text-white ${accent.solid}`}
          >
            {step}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-bold leading-tight">{title}</h3>
          {hint && <p className={`mt-0.5 text-xs font-medium ${neutral.faint}`}>{hint}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ActivityBadge({ children }: { children: ReactNode }) {
  const { accent } = useActivityKit();
  return (
    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-black text-white tabular-nums ${accent.solid}`}>
      {children}
    </span>
  );
}

export interface ActivityOptionCardProps {
  active: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  emoji?: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export function ActivityOptionCard({
  active,
  onClick,
  icon: Icon,
  emoji,
  label,
  hint,
  disabled,
}: ActivityOptionCardProps) {
  const { accent, neutral } = useActivityKit();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 text-center transition-all active:scale-95 disabled:opacity-50 ${
        active ? accent.active : neutral.option
      }`}
    >
      {emoji && <span className="text-3xl leading-none">{emoji}</span>}
      {Icon && <Icon className={`h-6 w-6 ${active ? accent.text : neutral.faint}`} />}
      <span className="mt-2 text-sm font-bold">{label}</span>
      {hint && <span className={`mt-0.5 text-[11px] font-medium ${neutral.faint}`}>{hint}</span>}
    </button>
  );
}

export interface ActivityPillGroupProps<T extends string | number> {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (val: T) => void;
  disabled?: boolean;
}

export function ActivityPillGroup<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
}: ActivityPillGroupProps<T>) {
  const { accent, neutral } = useActivityKit();
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            disabled={disabled}
            aria-pressed={isActive}
            className={`min-w-[4.5rem] shrink-0 grow basis-auto whitespace-nowrap rounded-full border-2 px-4 py-2 text-sm font-bold transition-all active:scale-95 disabled:opacity-50 ${
              isActive ? `${accent.solid} border-transparent text-white shadow-md ${accent.glow}` : neutral.option
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export interface ActivityStepperProps {
  value: number;
  onChange: (val: number) => void;
  min: number;
  max?: number;
  suffix?: string;
}

export function ActivityStepper({ value, onChange, min, max, suffix }: ActivityStepperProps) {
  const { neutral } = useActivityKit();
  const btnClass = `flex h-12 w-12 items-center justify-center rounded-full border transition-all active:scale-90 disabled:opacity-30 ${neutral.stepperBtn}`;

  return (
    <div className="flex items-center justify-center gap-6">
      <button
        type="button"
        className={btnClass}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="ลด"
      >
        <Minus className="h-5 w-5" strokeWidth={3} />
      </button>

      <div className="min-w-[5rem] text-center">
        <span className="text-5xl font-black tabular-nums leading-none">{value}</span>
        {suffix && <span className={`ml-1.5 text-sm font-bold ${neutral.muted}`}>{suffix}</span>}
      </div>

      <button
        type="button"
        className={btnClass}
        onClick={() => onChange(max === undefined ? value + 1 : Math.min(max, value + 1))}
        disabled={max !== undefined && value >= max}
        aria-label="เพิ่ม"
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
      </button>
    </div>
  );
}

export interface ActivitySwitchProps {
  title: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function ActivitySwitch({ title, description, checked, onCheckedChange }: ActivitySwitchProps) {
  const { accent, neutral } = useActivityKit();
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-4 rounded-3xl border p-4 sm:px-5 ${neutral.section}`}>
      <span className="min-w-0">
        <span className="block font-bold leading-tight">{title}</span>
        {description && <span className={`mt-0.5 block text-xs font-medium ${neutral.faint}`}>{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onCheckedChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
          checked ? accent.solid : "bg-slate-300"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );
}
