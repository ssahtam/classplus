"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

export type ThemeId =
  | "warm-wood"
  | "minimal-light"
  | "pastel-dream";

export type FontId = "ibm" | "kanit" | "sarabun" | "prompt";

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  emoji: string;
  description: string;
  bgClass: string;
  cardClass: string;
  badgeClass: string;
  previewColor: string;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  "warm-wood": {
    id: "warm-wood",
    name: "Cozy Wood",
    emoji: "🪵",
    description: "ห้องเรียนไม้คลาสสิก อบอุ่น แสงแดดส่องยามเช้า",
    bgClass: "bg-[#FAF6EE] text-amber-950",
    cardClass: "bg-white/95 border-amber-200/80 shadow-soft",
    badgeClass: "bg-amber-100 text-amber-900",
    previewColor: "#F5ECD7",
  },
  "minimal-light": {
    id: "minimal-light",
    name: "Clean Minimal",
    emoji: "🤍",
    description: "มินิมอลโมเดิร์น โปร่งสบายตา สไตล์ Apple & Stripe",
    bgClass: "bg-[#F8F9FA] text-slate-800",
    cardClass: "bg-white border-slate-200/80 shadow-soft-sm",
    badgeClass: "bg-slate-100 text-slate-800",
    previewColor: "#F8F9FA",
  },
  "pastel-dream": {
    id: "pastel-dream",
    name: "Pastel Sweet",
    emoji: "🍬",
    description: "พาสเทลสายหวาน ละมุนใจ โทนชมพู ม่วง มิ้นต์",
    bgClass: "bg-[#FDF4F8] text-slate-800",
    cardClass: "bg-white/95 border-pink-200/80 shadow-soft",
    badgeClass: "bg-pink-100 text-pink-900",
    previewColor: "#FCE7F3",
  },
};

export const FONTS: Record<FontId, { id: FontId; name: string; tag: string; description: string; sample: string; className: string }> = {
  ibm: {
    id: "ibm",
    name: "IBM Plex Sans Thai",
    tag: "มินิมอล โมเดิร์น",
    description: "เรียบหรู คมชัด ไม่มีหัว อ่านง่ายระดับสากล",
    sample: "ครูสมศรี • ระบบจัดการห้องเรียนและ AI การสอน",
    className: "font-ibm",
  },
  kanit: {
    id: "kanit",
    name: "Kanit (คณิต)",
    tag: "ยอดนิยม ทันสมัย",
    description: "โมเดิร์นกราฟิก เส้นหนาชัดเจน โดดเด่นสะดุดตา",
    sample: "ครูสมศรี • ระบบจัดการห้องเรียนและ AI การสอน",
    className: "font-kanit",
  },
  sarabun: {
    id: "sarabun",
    name: "Sarabun (สารบัญ)",
    tag: "มาตรฐานราชการ",
    description: "สะอาด เรียบร้อย ทางการ มีหัว สบายตาแบบครูไทย",
    sample: "ครูสมศรี • ระบบจัดการห้องเรียนและ AI การสอน",
    className: "font-sarabun",
  },
  prompt: {
    id: "prompt",
    name: "Prompt (พร้อมท์)",
    tag: "กลมมน เป็นมิตร",
    description: "นุ่มนวล อบอุ่น อ่อนโยน สไตล์พาสเทลน่ารัก",
    sample: "ครูสมศรี • ระบบจัดการห้องเรียนและ AI การสอน",
    className: "font-prompt",
  },
};

const THEME_STORAGE_KEY = "teacher_hub_active_theme_v2";
const FONT_STORAGE_KEY = "teacher_hub_active_font_v2";

interface ThemeContextType {
  currentTheme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  currentFont: FontId;
  setFont: (font: FontId) => void;
  themeConfig: ThemeConfig;
  fontConfig: (typeof FONTS)[FontId];
}

const ThemeContext = createContext<ThemeContextType>({
  currentTheme: "warm-wood",
  setTheme: () => {},
  currentFont: "ibm",
  setFont: () => {},
  themeConfig: THEMES["warm-wood"],
  fontConfig: FONTS["ibm"],
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [currentTheme, setCurrentTheme] = useState<ThemeId>("warm-wood");
  const [currentFont, setCurrentFont] = useState<FontId>("ibm");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId;
      if (savedTheme && THEMES[savedTheme]) {
        setCurrentTheme(savedTheme);
      } else {
        // Fallback: หากเคยเลือก dark-pro หรือ cosmic-space ไว้ ให้รีเซ็ตกลับเป็น warm-wood อัตโนมัติ
        setCurrentTheme("warm-wood");
        localStorage.setItem(THEME_STORAGE_KEY, "warm-wood");
        document.documentElement.setAttribute("data-theme", "warm-wood");
      }
      const savedFont = localStorage.getItem(FONT_STORAGE_KEY) as FontId;
      if (savedFont && FONTS[savedFont]) {
        setCurrentFont(savedFont);
      }
    } catch {
      /* ignore */
    }
    setMounted(true);
  }, []);

  const handleSetTheme = (theme: ThemeId) => {
    setCurrentTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      document.documentElement.setAttribute("data-theme", theme);
    } catch {
      /* ignore */
    }
  };

  const handleSetFont = (font: FontId) => {
    setCurrentFont(font);
    try {
      localStorage.setItem(FONT_STORAGE_KEY, font);
      document.documentElement.setAttribute("data-font", font);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (mounted) {
      document.documentElement.setAttribute("data-theme", currentTheme);
      document.documentElement.setAttribute("data-font", currentFont);
    }
  }, [currentTheme, currentFont, mounted]);

  return (
    <ThemeContext.Provider
      value={{
        currentTheme,
        setTheme: handleSetTheme,
        currentFont,
        setFont: handleSetFont,
        themeConfig: THEMES[currentTheme],
        fontConfig: FONTS[currentFont],
      }}
    >
      <div className={`${FONTS[currentFont].className} transition-colors duration-300`}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
