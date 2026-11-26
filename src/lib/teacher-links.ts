// src/lib/teacher-links.ts
// Shared models, presets, theme configurations, and storage helpers for Class+ Teacher Links

export type TeacherThemeId = "midnight" | "cozy" | "emerald" | "sunset" | "sakura" | "ocean";

export interface TeacherLinkItem {
  id: string;
  title: string;
  description: string;
  url: string;
  icon: string;
  badge?: string;
  isHighlighted?: boolean;
}

export interface TeacherLinkSection {
  id: string;
  title: string;
  layout: "list" | "cards";
  links: TeacherLinkItem[];
}

export interface TeacherProfileConfig {
  name: string;
  bio: string;
  school?: string;
  avatarType: "emoji" | "image";
  avatarValue: string;
  theme: TeacherThemeId;
  customSlug: string;
  sections: TeacherLinkSection[];
  updatedAt?: string;
}

export interface TeacherThemeDefinition {
  id: TeacherThemeId;
  name: string;
  description: string;
  previewBg: string;
  containerBg: string;
  cardBg: string;
  accentText: string;
  badgeClass: string;
  avatarRing: string;
}

export const TEACHER_THEMES: Record<TeacherThemeId, TeacherThemeDefinition> = {
  midnight: {
    id: "midnight",
    name: "Midnight Cyber",
    description: "โทนดาร์กนีออน ล้ำสมัย เหมาะกับห้องเรียนไอที",
    previewBg: "from-slate-950 via-indigo-950 to-purple-950",
    containerBg: "bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900",
    cardBg: "bg-slate-900/80 hover:bg-slate-800/90 border border-violet-500/30 hover:border-violet-400 text-white shadow-lg shadow-violet-950/40",
    accentText: "text-violet-400",
    badgeClass: "bg-violet-500/20 text-violet-300 border border-violet-500/40",
    avatarRing: "from-violet-500 via-indigo-500 to-cyan-400",
  },
  cozy: {
    id: "cozy",
    name: "Cozy Wood & Amber",
    description: "โทนไม้และอำพัน อบอุ่น เป็นกันเอง สบายตา",
    previewBg: "from-amber-950 via-stone-900 to-amber-900",
    containerBg: "bg-gradient-to-b from-amber-950 via-stone-900 to-stone-950",
    cardBg: "bg-stone-900/85 hover:bg-stone-800/95 border border-amber-500/30 hover:border-amber-400 text-amber-50 shadow-lg shadow-amber-950/40",
    accentText: "text-amber-400",
    badgeClass: "bg-amber-500/20 text-amber-300 border border-amber-500/40",
    avatarRing: "from-amber-400 via-orange-500 to-yellow-300",
  },
  emerald: {
    id: "emerald",
    name: "Emerald Forest",
    description: "โทนมรกตสดชื่น ธรรมชาติ ให้พลังบวก",
    previewBg: "from-emerald-950 via-teal-950 to-slate-950",
    containerBg: "bg-gradient-to-b from-emerald-950 via-teal-950 to-slate-950",
    cardBg: "bg-emerald-950/80 hover:bg-emerald-900/90 border border-emerald-500/30 hover:border-emerald-400 text-white shadow-lg shadow-emerald-950/40",
    accentText: "text-emerald-400",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40",
    avatarRing: "from-emerald-400 via-teal-400 to-lime-300",
  },
  sunset: {
    id: "sunset",
    name: "Sunset Horizon",
    description: "แสงอาทิตย์อัสดง ชมพู-ส้ม-ม่วง ดึงดูดสายตา",
    previewBg: "from-purple-950 via-rose-950 to-amber-950",
    containerBg: "bg-gradient-to-b from-purple-950 via-rose-950 to-slate-950",
    cardBg: "bg-rose-950/70 hover:bg-rose-900/85 border border-rose-500/30 hover:border-rose-400 text-white shadow-lg shadow-rose-950/40",
    accentText: "text-rose-400",
    badgeClass: "bg-rose-500/20 text-rose-300 border border-rose-500/40",
    avatarRing: "from-rose-500 via-pink-500 to-amber-400",
  },
  sakura: {
    id: "sakura",
    name: "Sakura Blossom",
    description: "ซากุระพาสเทล ละมุน อ่อนโยน สำหรับเด็กเล็ก",
    previewBg: "from-pink-950 via-purple-950 to-slate-950",
    containerBg: "bg-gradient-to-b from-pink-950 via-purple-950 to-slate-950",
    cardBg: "bg-pink-950/70 hover:bg-pink-900/85 border border-pink-400/30 hover:border-pink-300 text-white shadow-lg shadow-pink-950/40",
    accentText: "text-pink-300",
    badgeClass: "bg-pink-500/20 text-pink-300 border border-pink-400/40",
    avatarRing: "from-pink-400 via-rose-400 to-indigo-300",
  },
  ocean: {
    id: "ocean",
    name: "Deep Ocean",
    description: "น้ำเงินมหาสมุทรและไซแอน สุขุม มืออาชีพ",
    previewBg: "from-blue-950 via-cyan-950 to-slate-950",
    containerBg: "bg-gradient-to-b from-blue-950 via-cyan-950 to-slate-950",
    cardBg: "bg-cyan-950/70 hover:bg-cyan-900/85 border border-cyan-500/30 hover:border-cyan-400 text-white shadow-lg shadow-cyan-950/40",
    accentText: "text-cyan-400",
    badgeClass: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40",
    avatarRing: "from-cyan-400 via-blue-500 to-teal-300",
  },
};

export interface BuiltInClassTool {
  id: string;
  title: string;
  description: string;
  url: string;
  icon: string;
  badge?: string;
  category: "classroom" | "exam" | "game" | "documents";
}

export const CLASS_TOOLS_CATALOG: BuiltInClassTool[] = [
  {
    id: "live-quiz",
    title: "Live Quiz Arena (เกมสด)",
    description: "นักเรียนกรอก PIN เข้าร่วมแข่งขันตอบคำถามบนจอโปรเจกเตอร์",
    url: "/join",
    icon: "🎮",
    badge: "เกมแข่งขัน",
    category: "game",
  },
  {
    id: "answer-sheet",
    title: "กระดาษคำตอบ A4 & OMR",
    description: "ดาวน์โหลดและพิมพ์กระดาษคำตอบพร้อม QR Code ประจำชุด",
    url: "/dashboard/tools/answer-sheet",
    icon: "📄",
    badge: "พิมพ์ข้อสอบ",
    category: "exam",
  },
  {
    id: "exam-grading",
    title: "สแกนตรวจข้อสอบอัตโนมัติ (OMR)",
    description: "ตรวจกระดาษคำตอบผ่านกล้อง/รูปภาพ ทราบผลและบันทึกคะแนนทันที",
    url: "/dashboard/tools/exam-grading",
    icon: "📷",
    badge: "สแกนเฉลย",
    category: "exam",
  },
  {
    id: "student-letter",
    title: "เขียนใบลาป่วย / ลากิจ ออนไลน์",
    description: "สร้างใบลาและคำขออนุญาตถูกต้องตามมาตรฐานสถานศึกษา",
    url: "/dashboard/tools/student-letter",
    icon: "✉️",
    badge: "เอกสาร",
    category: "documents",
  },
  {
    id: "wheel",
    title: "วงล้อมหัศจรรย์ สุ่มชื่อตอบคำถาม",
    description: "สุ่มเลขที่และสุ่มชื่อสร้างความตื่นเต้นในชั้นเรียน",
    url: "/dashboard/tools/wheel",
    icon: "🎡",
    badge: "เกมสุ่ม",
    category: "game",
  },
  {
    id: "time-bomb",
    title: "เกมระเบิดเวลาประลองปัญญา",
    description: "ทบทวนคำถามเร็ว แข่งขันตอบให้ทันก่อนเวลาระเบิดหมด",
    url: "/dashboard/tools/time-bomb",
    icon: "💣",
    badge: "เกมจับเวลา",
    category: "game",
  },
  {
    id: "classroom",
    title: "เช็กชื่อเข้าเรียน & คะแนนความดี",
    description: "ระบบลงชื่อเข้าเรียนและสะสมแต้มพฤติกรรมเชิงบวก",
    url: "/dashboard/classroom",
    icon: "📅",
    badge: "ห้องเรียน",
    category: "classroom",
  },
  {
    id: "pp5",
    title: "สมุด ปพ.5 & รายงานผลสัมฤทธิ์",
    description: "ดูรายงานผลการเรียน สรุปสถิติคะแนน และเกรดเฉลี่ย",
    url: "/dashboard/gradebook",
    icon: "📊",
    badge: "ผลการเรียน",
    category: "documents",
  },
  {
    id: "flashcard",
    title: "ใบงานและแบบฝึกหัด AI (Smart Worksheet)",
    description: "ทบทวนบทเรียนและทำแบบฝึกหัดออนไลน์พร้อมตรวจผลทันที",
    url: "/dashboard/ai-worksheet",
    icon: "🧠",
    badge: "ทบทวน",
    category: "classroom",
  },
  {
    id: "student-portal",
    title: "พอร์ทัลนักเรียน (Student Portal)",
    description: "จุดรวมการส่งงาน ดูคะแนนสะสม และกิจกรรมของนักเรียน",
    url: "/student",
    icon: "🎒",
    badge: "นักเรียน",
    category: "classroom",
  },
];

export interface TeacherPreset {
  id: string;
  name: string;
  desc: string;
  theme: TeacherThemeId;
  avatarValue: string;
  sections: TeacherLinkSection[];
}

export const TEACHER_PRESETS: TeacherPreset[] = [
  {
    id: "smart-classroom",
    name: "Smart Classroom Hub",
    desc: "ห้องเรียนดิจิทัลครบวงจร เช็กชื่อ เกมสด และส่งการบ้าน",
    theme: "midnight",
    avatarValue: "👩‍🏫",
    sections: [
      {
        id: "s-class",
        title: "📌 กิจกรรมประจำคาบเรียน",
        layout: "list",
        links: [
          {
            id: "l-join",
            title: "เข้าห้องเกมสด Live Quiz Arena",
            description: "ใส่ PIN และชื่อเพื่อแข่งขันตอบคำถามบนจอ",
            url: "/join",
            icon: "🎮",
            badge: "สด",
            isHighlighted: true,
          },
          {
            id: "l-att",
            title: "เช็กชื่อเข้าเรียน & ดูคะแนนความดี",
            description: "ลงชื่อประจำวันและดูสถานะการมาเรียน",
            url: "/dashboard/classroom",
            icon: "📅",
            badge: "ประจำวัน",
          },
          {
            id: "l-portal",
            title: "พอร์ทัลนักเรียน & ส่งการบ้าน",
            description: "ส่งไฟล์งาน การบ้าน และดูฟีดแบ็กจากครู",
            url: "/student",
            icon: "🎒",
          },
        ],
      },
      {
        id: "s-games",
        title: "✨ เกมและกิจกรรมในห้องเรียน",
        layout: "cards",
        links: [
          {
            id: "l-wheel",
            title: "วงล้อมหัศจรรย์ สุ่มตอบคำถาม",
            description: "หมุนสุ่มชื่อชิงคะแนนพิเศษ",
            url: "/dashboard/tools/wheel",
            icon: "🎡",
          },
          {
            id: "l-bomb",
            title: "เกมระเบิดเวลาประลองปัญญา",
            description: "ตอบคำถามให้ไวที่สุดก่อนระเบิด",
            url: "/dashboard/tools/time-bomb",
            icon: "💣",
          },
        ],
      },
    ],
  },
  {
    id: "exam-hub",
    name: "Exam & Assessment Hub",
    desc: "ศูนย์สอบครบวงจร ดาวน์โหลด A4 ตรวจ OMR และเช็กเกรด",
    theme: "ocean",
    avatarValue: "🎓",
    sections: [
      {
        id: "s-exam",
        title: "📝 เอกสารสอบและตรวจผล",
        layout: "list",
        links: [
          {
            id: "l-sheet",
            title: "ดาวน์โหลดกระดาษคำตอบ A4 มาตรฐาน",
            description: "พิมพ์กระดาษคำตอบพร้อมรหัส QR ประจำชุดข้อสอบ",
            url: "/dashboard/tools/answer-sheet",
            icon: "📄",
            badge: "PDF",
            isHighlighted: true,
          },
          {
            id: "l-grade",
            title: "สแกนตรวจข้อสอบอัตโนมัติ (OMR Scanner)",
            description: "ตรวจข้อสอบผ่านกล้องมือถือ รู้คะแนนทันที",
            url: "/dashboard/tools/exam-grading",
            icon: "📷",
            badge: "ตรวจ AI",
          },
        ],
      },
      {
        id: "s-results",
        title: "📊 ผลสัมฤทธิ์และเอกสาร",
        layout: "cards",
        links: [
          {
            id: "l-pp5",
            title: "สมุดบันทึกผลการเรียน ปพ.5",
            description: "เช็กสถิติคะแนนและเกรดเฉลี่ย",
            url: "/dashboard/gradebook",
            icon: "📊",
          },
          {
            id: "l-letter",
            title: "ยื่นใบลาป่วย / ขาดสอบ ออนไลน์",
            description: "ส่งคำขออนุญาตเป็นทางการ",
            url: "/dashboard/tools/student-letter",
            icon: "✉️",
          },
        ],
      },
    ],
  },
  {
    id: "parent-portal",
    name: "Parent & Family Hub",
    desc: "สื่อสารผู้ปกครอง ข่าวสาร ตารางสอน และยื่นใบลา",
    theme: "cozy",
    avatarValue: "🧑‍🏫",
    sections: [
      {
        id: "s-family",
        title: "🏡 บริการสำหรับผู้ปกครอง",
        layout: "list",
        links: [
          {
            id: "l-par-letter",
            title: "เขียนใบลาป่วย / ลากิจ ให้บุตรหลาน",
            description: "สร้างใบลาพร้อมแนบหลักฐานส่งครูออนไลน์",
            url: "/leave",
            icon: "✉️",
            badge: "ส่งใบลา",
            isHighlighted: true,
          },
          {
            id: "l-par-class",
            title: "ติดตามเวลาเรียนและพฤติกรรม",
            description: "ดูการมาเรียนประจำคาบ",
            url: "/dashboard/classroom",
            icon: "⭐",
          },
        ],
      },
      {
        id: "s-contact",
        title: "📞 ช่องทางติดต่อและข้อมูล",
        layout: "list",
        links: [
          {
            id: "l-line",
            title: "LINE กลุ่มผู้ปกครองประจำห้อง",
            description: "รับข่าวสารและภาพกิจกรรมประจำวัน",
            url: "https://line.me",
            icon: "💬",
          },
        ],
      },
    ],
  },
  {
    id: "learning-lib",
    name: "Learning Library & AI",
    desc: "คลังสื่อการสอน บัตรคำศัพท์ AI และทบทวนบทเรียน",
    theme: "emerald",
    avatarValue: "🦉",
    sections: [
      {
        id: "s-media",
        title: "📚 สื่อการสอนและคลังความรู้",
        layout: "list",
        links: [
          {
            id: "l-flash",
            title: "ใบงานและแบบฝึกหัดอัจฉริยะ (AI Worksheet)",
            description: "ฝึกทำแบบฝึกหัดและทบทวนบทเรียนออนไลน์",
            url: "/dashboard/ai-worksheet",
            icon: "🧠",
            badge: "ฝึกสมอง",
            isHighlighted: true,
          },
          {
            id: "l-quiz",
            title: "เกมตอบคำถามประลองความรู้",
            description: "แบบทดสอบทบทวนบทเรียนพร้อมเฉลยละเอียด",
            url: "/join",
            icon: "🎯",
          },
        ],
      },
    ],
  },
];

export const AVATAR_OPTIONS = [
  { emoji: "👩‍🏫", label: "คุณครู (หญิง)" },
  { emoji: "👨‍🏫", label: "คุณครู (ชาย)" },
  { emoji: "🧑‍🏫", label: "ครูรุ่นใหม่" },
  { emoji: "🦉", label: "นกฮูกปัญญา" },
  { emoji: "🤖", label: "Cyber Bot" },
  { emoji: "🦊", label: "จิ้งจอกแสนรู้" },
  { emoji: "🐱", label: "Neko สดใส" },
  { emoji: "🐻", label: "Kuma ใจดี" },
  { emoji: "🚀", label: "ยานอวกาศ" },
  { emoji: "🎓", label: "บัณฑิตวิชาการ" },
  { emoji: "🔬", label: "นักวิทย์ทดลอง" },
  { emoji: "🎨", label: "ครูศิลปะ" },
];

export const QUICK_EMOJIS = [
  "🔗", "🎮", "📄", "📷", "✉️", "🎡", "💣", "📅", "📊", "🧠",
  "🎒", "⭐", "🎯", "📚", "💬", "💡", "🏆", "📌", "🔔", "🚀"
];

const STORAGE_KEY = "classplus_teacher_links_v2";

export function getStoredTeacherLinks(): TeacherProfileConfig {
  if (typeof window === "undefined") {
    return getDefaultTeacherConfig();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultTeacherConfig();
    const parsed = JSON.parse(raw);
    if (parsed && parsed.sections && Array.isArray(parsed.sections)) {
      return parsed;
    }
  } catch (err) {
    console.warn("Failed to load teacher links from localStorage", err);
  }
  return getDefaultTeacherConfig();
}

export function saveStoredTeacherLinks(config: TeacherProfileConfig, skipRemoteSync = false): void {
  if (typeof window === "undefined") return;
  try {
    const dataWithTimestamp = {
      ...config,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataWithTimestamp));
    if (!skipRemoteSync) void syncTeacherLinksRemote(dataWithTimestamp);
  } catch (err) {
    console.error("Failed to save teacher links to localStorage", err);
  }
}

/** เผยแพร่หน้าลิงก์ไปยัง server; conflict = ชื่อลิงก์ (slug) เป็นของครูท่านอื่น */
export async function syncTeacherLinksRemote(
  config: TeacherProfileConfig
): Promise<{ ok: boolean; conflict?: boolean; signedOut?: boolean; message?: string }> {
  if (typeof fetch !== "function") return { ok: false };
  try {
    const res = await fetch("/api/teacher-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) return { ok: false, conflict: true, message: data?.message };
    if (res.status === 401) return { ok: false, signedOut: true, message: data?.message };
    return { ok: res.ok && Boolean(data?.ok), message: data?.message };
  } catch {
    return { ok: false };
  }
}

/** หน้าลิงก์สาธารณะ: found=false เมื่อไม่มีหน้านี้จริง (ไม่แสดงโปรไฟล์ตัวอย่างแทน) */
export async function fetchTeacherLinksPage(slug: string): Promise<{ found: boolean; config: TeacherProfileConfig | null }> {
  try {
    const res = await fetch(`/api/teacher-links?slug=${encodeURIComponent(slug || "")}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.found && data?.config) return { found: true, config: data.config as TeacherProfileConfig };
    return { found: false, config: null };
  } catch {
    return { found: false, config: null };
  }
}

export async function fetchTeacherLinksBySlug(slug: string): Promise<TeacherProfileConfig> {
  if (typeof window !== "undefined" && typeof fetch === "function") {
    try {
      const res = await fetch(`/api/teacher-links?slug=${encodeURIComponent(slug || "")}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && data?.config) {
          return data.config as TeacherProfileConfig;
        }
      }
    } catch {
      /* fallback */
    }
  }
  const loaded = getStoredTeacherLinks();
  if (loaded && (!loaded.customSlug || loaded.customSlug === slug || !slug)) {
    return loaded;
  }
  const def = getDefaultTeacherConfig();
  if (slug) def.customSlug = slug;
  return def;
}

export function getDefaultTeacherConfig(): TeacherProfileConfig {
  const p = TEACHER_PRESETS[0];
  return {
    name: "ห้องเรียนครูมะลิ (Class+ Hub)",
    bio: "ยินดีต้อนรับนักเรียนและผู้ปกครอง เช็กชื่อ เข้าห้องเกมสด ส่งการบ้าน และดูผลการเรียนได้ที่นี่ครบในลิงก์เดียว",
    school: "กลุ่มสาระการเรียนรู้ภาษาไทย",
    avatarType: "emoji",
    avatarValue: p.avatarValue,
    theme: p.theme,
    customSlug: "kru-mali-501",
    sections: p.sections,
    updatedAt: new Date().toISOString(),
  };
}
