// 📌 หน้าที่: คลังข้อมูลและเอนจินสำหรับ "KruPrompt Studio สร้างใบงานและชุดกิจกรรมอัจฉริยะ"
// รองรับ: เตรียมอนุบาล, อ.1-อ.3, ป.1-ป.6, ม.1-ม.6 ครบทุกกิจกรรม (คัดลายมือเส้นประ, คณิตคิดภาพ, โยงเส้นจับคู่, เติมคำคลังคำ, เชาวน์ปัญญาซูโดกุ, ปรนัย 4 ตัวเลือก)
// พร้อมระบบปรับแต่งกรอบใบงาน, มาสคอต 3D, โหมดขาวดำประหยัดหมึก, พิมพ์รายชื่อนักเรียนทั้งห้อง (Batch Print), หน้าปกชุดฝึก + เกียรติบัตรคนเก่ง

import { type WorksheetData, type WorksheetQuestion, generateWorksheetId } from "./worksheet-engine";

export type ActivityType =
  | "multiple-choice" // ปรนัย 4 ตัวเลือก
  | "tracing"         // คัดลายมือและลากเส้นตามรอยประ (ก-ฮ, A-Z, 0-9, คำศัพท์)
  | "visual-math"     // คณิตคิดสนุกด้วยภาพ (นับภาพ, บวกลบภาพ, กรอบสิบช่อง, นาฬิกา, เงิน)
  | "matching"        // โยงเส้นจับคู่ภาพกับคำศัพท์/ความหมาย
  | "word-bank"       // เติมคำในช่องว่างจากคลังคำ (Word Bank & Phonics)
  | "brain-coloring"  // เชาวน์ปัญญา ซูโดกุรูปภาพ 4x4 & ระบายสีตามโจทย์
  | "creative";       // ใบงานสร้างสรรค์เน้นภาพ (ระบายสี, วาดอีกครึ่ง, วาดตามโจทย์, เล่าเรื่องจากภาพ, I Spy, จินตนาการ)

/**
 * กิจกรรมสร้างสรรค์เน้นภาพ (อนุบาล – ป.6)
 * - coloring-page : ภาพลายเส้นขนาดใหญ่ให้ระบายสี
 * - finish-half   : วาดภาพอีกครึ่งให้สมมาตร (Symmetry)
 * - draw-prompt   : กรอบวาดภาพตามโจทย์ พร้อมภาพการ์ตูนนำทาง
 * - story-panels  : การ์ตูนช่องเล่าเรื่อง (ต้นเรื่อง → ต่อมา → ตอนจบ)
 * - ispy-count    : I Spy หาภาพและนับจำนวน
 * - imagine-write : วาดภาพ + เขียนบรรยายตามจินตนาการ
 */
export type CreativeSubtype =
  | "coloring-page"
  | "finish-half"
  | "draw-prompt"
  | "story-panels"
  | "ispy-count"
  | "imagine-write";

export interface CreativeActivityItem {
  subtype: CreativeSubtype;
  instruction: string;
  clipart?: string;          // key ใน CLIPART_LIBRARY หรือ COLORING_PAGES
  clipartList?: string[];    // ใช้กับ I Spy / ภาพนำทางหลายภาพ
  counts?: number[];         // จำนวนภาพแต่ละชนิดใน I Spy (= เฉลย)
  prompts?: string[];        // หัวข้อกรอบวาด / คำบรรยายช่องการ์ตูน / คำใบ้ระบายสี
  writingLines?: number;     // จำนวนบรรทัดเขียน
  seed?: number;             // seed สำหรับจัดวางภาพ I Spy
  answer?: string;           // แนวคำตอบ / เกณฑ์สำหรับครู
}

export interface TracingItem {
  char: string;
  word: string;
  pronunciation?: string;
  emoji: string;
  practiceCount: number;
}

export interface VisualMathItem {
  subtype: "count" | "add-pic" | "ten-frame" | "number-bond" | "clock" | "money";
  prompt: string;
  emojiA: string;
  countA: number;
  emojiB?: string;
  countB?: number;
  operator?: "+" | "-";
  clockHour?: number;
  clockMinute?: number;
  coinList?: number[]; // e.g. [10, 5, 2, 1]
  answer: string;
  unit: string;
}

export interface MatchingPair {
  leftIcon: string;
  leftText: string;
  rightText: string;
  rightHint?: string;
}

export interface WordBankItem {
  sentenceBefore: string;
  blankAnswer: string;
  sentenceAfter: string;
  hintEmoji: string;
}

export interface BrainPuzzleItem {
  subtype: "sudoku-4x4" | "pattern" | "color-count";
  instruction: string;
  grid?: string[][]; // 4x4 with "?" for missing
  sequence?: string[]; // e.g. ["🍎", "🍌", "🍎", "🍌", "?"]
  colorTargetCount?: number;
  colorEmoji?: string;
  answer: string;
}

export interface StudioWorksheetTemplate {
  id: string;
  title: string;
  subtitle: string;
  level: "kindergarten" | "primary" | "secondary";
  grade: string; // "1".."6"
  gradeBadge: string; // e.g. "อ.1", "ป.1", "ป.4"
  subject: string; // "TH", "MA", "SC", "FL", "SO", "HP", "AR"
  standardCode: string; // e.g. "ค 1.1 ป.1/1", "ปฐมวัย มฐ.10"
  activityType: ActivityType;
  badgeColor: string;
  icon: string;
  tags: string[];
  // Activity-specific payloads for rich visual rendering
  tracingItems?: TracingItem[];
  visualMathItems?: VisualMathItem[];
  matchingPairs?: MatchingPair[];
  wordBankList?: string[];
  wordBankItems?: WordBankItem[];
  brainPuzzles?: BrainPuzzleItem[];
  creativeItems?: CreativeActivityItem[];
  // Fallback/Standard questions so every template also works with online quiz & auto-grading
  questions: WorksheetQuestion[];
}

export interface StudioCustomizationConfig {
  borderStyle: "none" | "eduora-minimal" | "clay-pastel" | "safari" | "space" | "nature" | "crayon" | "stars" | "minimal-grid";
  mascotId: string;
  colorMode: "color" | "bw";
  schoolLogoUrl?: string;       // โลโก้โรงเรียน (อัปโหลดรูปภาพ PNG/JPG/SVG หรือเลือกตราโรงเรียนสำเร็จรูป)
  schoolName: string;           // ชื่อโรงเรียน / สถาบัน
  teacherName: string;          // ชื่อคุณครูผู้สอน
  customTitle?: string;         // แก้ไขชื่อหัวข้อใบงานได้เอง
  customHeaderSubtext?: string; // ข้อความเพิ่มเติมหัวกระดาษ (เช่น รายวิชา / รหัสวิชา / ภาคเรียน / ปีการศึกษา)
  customInstruction: string;    // คำชี้แจงหัวกระดาษ
  customExtraNote?: string;     // กล่องข้อความ / คำถามเสริม / ช่องผู้ปกครองลงนามเพิ่มเติมท้ายใบงาน
  encouragementNote: string;    // ข้อความให้กำลังใจท้ายกระดาษด้านซ้าย
  customFooterRight?: string;   // ข้อความมุมขวาล่างของกระดาษ
  showStandardBadge: boolean;
  showScoreBox: boolean;
  includeCoverPage: boolean;
  includeCertificate: boolean;
  includeAnswerKey: boolean;
  fontScale: "normal" | "large";
}

export const DEFAULT_STUDIO_CONFIG: StudioCustomizationConfig = {
  borderStyle: "eduora-minimal",
  mascotId: "student-1",
  colorMode: "color",
  schoolLogoUrl: "/images/brand/classplus-style6-teacher-badge.png",
  schoolName: "",
  teacherName: "",
  customTitle: "",
  customHeaderSubtext: "",
  customInstruction: "ให้นักเรียนตั้งใจทำใบกิจกรรมให้ครบทุกข้อ และตรวจทานความเรียบร้อยก่อนส่ง",
  customExtraNote: "",
  encouragementNote: "เก่งมากเลยคนเก่ง! ฝึกฝนบ่อยๆ จะยิ่งฉลาดและคล่องแคล่วขึ้นนะ 🌟",
  customFooterRight: "หน้า 1/1",
  showStandardBadge: true,
  showScoreBox: true,
  includeCoverPage: false,
  includeCertificate: false,
  includeAnswerKey: false,
  fontScale: "normal",
};

export const STUDIO_SCHOOL_LOGOS = [
  { id: "classplus-mark", name: "Class+ โลโก้หลัก", url: "/images/brand/classplus-style6-teacher-badge.png" },
  { id: "classplus-crayon", name: "Class+ สีเทียน", url: "/images/brand/classplus-style6-warm-crayon.png" },
  { id: "classplus-crest", name: "ตราโล่ Class+", url: "/images/brand/classplus-logo-3-academic-crest.png" },
  { id: "school-clay", name: "ตราโรงเรียน 3D", url: "/icons/3d-clay/school-trans.png" },
  { id: "grad-cap", name: "หมวกวิชาการ", url: "/icons/3d-clay/grad-cap-trans.png" },
  { id: "trophy", name: "ถ้วยเกียรติยศ", url: "/icons/3d-clay/trophy-trans.png" },
  { id: "book", name: "ตำราวิชาการ", url: "/icons/3d-clay/book-trans.png" },
  { id: "none", name: "ไม่แสดงโลโก้", url: "" },
] as const;

export const ACTIVITY_TYPE_META: {
  id: ActivityType;
  label: string;
  shortLabel: string;
  desc: string;
  icon: string;
  color: string;
}[] = [
  {
    id: "creative",
    label: "ใบงานสร้างสรรค์เน้นภาพ (Creative Art)",
    shortLabel: "สร้างสรรค์ & วาดภาพ",
    desc: "ระบายสีภาพการ์ตูน วาดอีกครึ่งให้สมมาตร วาดตามโจทย์ การ์ตูนเล่าเรื่อง I Spy และเขียนตามจินตนาการ",
    icon: "🎨",
    color: "rose",
  },
  {
    id: "multiple-choice",
    label: "ปรนัย 4 ตัวเลือก & วิเคราะห์ภาพ",
    shortLabel: "ปรนัย 4 ตัวเลือก",
    desc: "ข้อสอบมาตรฐานพร้อมแผนภาพ เฉลยละเอียด และส่งลิงก์สอบออนไลน์ได้",
    icon: "📝",
    color: "amber",
  },
  {
    id: "tracing",
    label: "คัดลายมือ & ลากเส้นตามรอยประ",
    shortLabel: "คัดลายมือเส้นประ",
    desc: "ฝึกเขียนพยัญชนะ ก-ฮ, A-Z, ตัวเลข 0-9, ๐-๙ และคำศัพท์ตามรอยเส้นประ",
    icon: "✍️",
    color: "pink",
  },
  {
    id: "visual-math",
    label: "คณิตคิดสนุกด้วยภาพ (Visual Math)",
    shortLabel: "คณิตคิดด้วยภาพ",
    desc: "นับจำนวนรูปภาพ บวก-ลบด้วยไอคอน กรอบสิบช่อง (Ten-Frame) บ้านตัวเลข และนาฬิกา",
    icon: "🔢",
    color: "emerald",
  },
  {
    id: "matching",
    label: "โยงเส้นจับคู่ภาพกับคำศัพท์",
    shortLabel: "โยงเส้นจับคู่",
    desc: "ลากเส้นเชื่อมโยงรูปภาพ คำศัพท์ ความหมาย หรือจำแนกประเภทสิ่งต่างๆ",
    icon: "🔗",
    color: "sky",
  },
  {
    id: "word-bank",
    label: "เติมคำจากคลังคำ & ฝึกอ่าน Phonics",
    shortLabel: "เติมคำคลังคำ",
    desc: "เลือกคำศัพท์จากกล่องคลังคำ (Word Bank) มาเติมลงในช่องว่างให้ถูกต้อง",
    icon: "🔤",
    color: "violet",
  },
  {
    id: "brain-coloring",
    label: "เชาวน์ปัญญา ซูโดกุภาพ & ระบายสี",
    shortLabel: "เชาวน์ & ระบายสี",
    desc: "ซูโดกุรูปภาพ 4x4 อนุกรมความสัมพันธ์ และระบายสีตามจำนวนที่กำหนด",
    icon: "🧩",
    color: "orange",
  },
];

export const STUDIO_BORDERS: {
  id: StudioCustomizationConfig["borderStyle"];
  label: string;
  previewEmoji: string;
  cssBorder: string;
  cornerDecor: string;
}[] = [
  {
    id: "eduora-minimal",
    label: "มินิมอลโมเดิร์น (สไตล์ Eduora)",
    previewEmoji: "✨",
    cssBorder: "2px solid #334155",
    cornerDecor: "● ───",
  },
  {
    id: "clay-pastel",
    label: "พาสเทล 3D สดใส",
    previewEmoji: "🎨",
    cssBorder: "4px solid #f59e0b",
    cornerDecor: "✨ 🌟 ✨",
  },
  {
    id: "safari",
    label: "สวนสัตว์หรรษา",
    previewEmoji: "🦁",
    cssBorder: "4px dashed #10b981",
    cornerDecor: "🦁 🐘 🦒 🐼",
  },
  {
    id: "space",
    label: "อวกาศผจญภัย",
    previewEmoji: "🚀",
    cssBorder: "4px double #6366f1",
    cornerDecor: "🚀 🪐 ⭐ 🛸",
  },
  {
    id: "nature",
    label: "ธรรมชาติร่มรื่น",
    previewEmoji: "🌿",
    cssBorder: "3px solid #059669",
    cornerDecor: "🌿 🌸 🦋 🍀",
  },
  {
    id: "crayon",
    label: "ดินสอสีอนุบาล",
    previewEmoji: "🖍️",
    cssBorder: "4px dotted #ec4899",
    cornerDecor: "🖍️ 🎨 ✏️ 🌈",
  },
  {
    id: "stars",
    label: "ดาวคนเก่ง",
    previewEmoji: "⭐",
    cssBorder: "3px solid #eab308",
    cornerDecor: "⭐ 🏆 🌟 🎖️",
  },
  {
    id: "minimal-grid",
    label: "มินิมอลวิชาการ",
    previewEmoji: "📐",
    cssBorder: "2px solid #334155",
    cornerDecor: "",
  },
  {
    id: "none",
    label: "ไม่มีกรอบ (มาตรฐาน)",
    previewEmoji: "📄",
    cssBorder: "none",
    cornerDecor: "",
  },
];

export const STUDIO_MASCOTS = [
  { id: "student-1", name: "น้องต้นกล้า", img: "/avatars/student-1.png" },
  { id: "student-3", name: "น้องปั้นจั่น", img: "/avatars/student-3.png" },
  { id: "student-5", name: "น้องใบบัว", img: "/avatars/student-5.png" },
  { id: "student-6", name: "น้องพริกแกง", img: "/avatars/student-6.png" },
  { id: "student-7", name: "น้องสายไหม", img: "/avatars/student-7.png" },
  { id: "student-8", name: "น้องข้าวหอม", img: "/avatars/student-8.png" },
  { id: "none", name: "ไม่แสดงมาสคอต", img: "" },
] as const;

// ═══════════════════════════════════════════════════════════════════
// คลังใบงานสำเร็จรูปพร้อมพิมพ์ (ครอบคลุม อนุบาล 1-3, ป.1-ป.6, ม.1-ม.3)
// ═══════════════════════════════════════════════════════════════════

export const STUDIO_WORKSHEET_TEMPLATES: StudioWorksheetTemplate[] = [
  // ═══════════════════════════════════════════════════════════════════
  // 🎨 หมวดใบงานสร้างสรรค์เน้นภาพ (อนุบาล – ป.6)
  // ═══════════════════════════════════════════════════════════════════

  // ─── C1. อนุบาล: ระบายสีผีเสื้อ + วาดดอกไม้ให้ผีเสื้อ ───
  {
    id: "tpl-kg-creative-butterfly",
    title: "ใบงานศิลปะสร้างสรรค์: ระบายสีผีเสื้อแสนสวย",
    subtitle: "ฝึกกล้ามเนื้อมัดเล็ก การใช้สี และจินตนาการผ่านภาพการ์ตูน",
    level: "kindergarten",
    grade: "1",
    gradeBadge: "อ.1 - อ.2",
    subject: "AR",
    standardCode: "หลักสูตรปฐมวัย มฐ.2, มฐ.9",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🦋",
    tags: ["ระบายสี", "กล้ามเนื้อมัดเล็ก", "ศิลปะ", "จินตนาการ"],
    creativeItems: [
      {
        subtype: "coloring-page",
        instruction: "ระบายสีผีเสื้อแสนสวยให้มีสีสันสดใส ใช้สีอย่างน้อย 3 สี และวาดดอกไม้รอบๆ เพิ่มตามจินตนาการ",
        clipart: "butterfly",
        prompts: ["ปีกบน = สีที่หนูชอบ", "ปีกล่าง = สีสดใส", "ลำตัว = สีเข้ม", "วาดดอกไม้รอบๆ เพิ่มเติม"],
        answer: "ประเมิน: ใช้สี ≥ 3 สี / ระบายอยู่ในเส้น / ความตั้งใจและความคิดสร้างสรรค์",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ผีเสื้อชอบกินอะไร?",
        choices: ["น้ำหวานจากดอกไม้", "ปลา", "ข้าว", "ขนมปัง"],
        correctAnswer: "ก",
        explanation: "ผีเสื้อดูดกินน้ำหวานจากดอกไม้ 🌸",
      },
      {
        questionNumber: 2,
        questionText: "ผีเสื้อมีปีกกี่ข้าง?",
        choices: ["1 ข้าง", "2 ข้าง (ซ้าย-ขวา)", "5 ข้าง", "ไม่มีปีก"],
        correctAnswer: "ข",
        explanation: "ผีเสื้อมีปีก 2 ข้าง ซ้ายและขวา เหมือนกันทั้งสองด้าน (สมมาตร)",
      },
    ],
  },

  // ─── C2. อนุบาล: I Spy หาสัตว์และนับจำนวน ───
  {
    id: "tpl-kg-creative-ispy",
    title: "ใบงาน I Spy: ตาไวหาสัตว์ นับแล้วเขียนตัวเลข",
    subtitle: "ฝึกการสังเกต การนับจำนวน 1–10 และการจำแนกภาพ",
    level: "kindergarten",
    grade: "2",
    gradeBadge: "อ.2 - อ.3",
    subject: "MA",
    standardCode: "หลักสูตรปฐมวัย มฐ.10 (การนับ)",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🔍",
    tags: ["I Spy", "การสังเกต", "นับจำนวน", "สัตว์"],
    creativeItems: [
      {
        subtype: "ispy-count",
        instruction: "มองหาและนับสัตว์แต่ละชนิดที่ซ่อนอยู่ในภาพ เขียนตัวเลขลงในช่องด้านล่าง แล้วระบายสีสัตว์ที่ชอบที่สุด",
        clipartList: ["dog", "cat", "rabbit", "fish"],
        counts: [4, 3, 5, 2],
        seed: 11,
        answer: "สุนัข 4 ตัว · แมว 3 ตัว · กระต่าย 5 ตัว · ปลา 2 ตัว",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "สัตว์ชนิดใดอาศัยอยู่ในน้ำ?",
        choices: ["สุนัข", "แมว", "ปลา", "กระต่าย"],
        correctAnswer: "ค",
        explanation: "ปลาอาศัยอยู่ในน้ำ 🐟",
      },
      {
        questionNumber: 2,
        questionText: "มีกระต่าย 5 ตัว และแมว 3 ตัว สัตว์ชนิดใดมีจำนวนมากกว่า?",
        choices: ["แมว", "กระต่าย", "เท่ากัน", "ไม่มีข้อถูก"],
        correctAnswer: "ข",
        explanation: "5 มากกว่า 3 ดังนั้นกระต่ายมีจำนวนมากกว่า",
      },
    ],
  },

  // ─── C3. ป.1 - ป.2: วาดภาพอีกครึ่งให้สมมาตร ───
  {
    id: "tpl-p1-creative-symmetry",
    title: "ใบงานคณิตศิลป์: วาดภาพอีกครึ่งให้สมมาตร (Symmetry)",
    subtitle: "เชื่อมคณิตศาสตร์กับศิลปะ ฝึกมิติสัมพันธ์ การสังเกต และกล้ามเนื้อมัดเล็ก",
    level: "primary",
    grade: "1",
    gradeBadge: "ป.1 - ป.2",
    subject: "MA",
    standardCode: "ค 2.2 ป.1/1 (รูปเรขาคณิต) / ศ 1.1 ป.1/2",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🪞",
    tags: ["สมมาตร", "คณิตศิลป์", "มิติสัมพันธ์", "วาดภาพ"],
    creativeItems: [
      {
        subtype: "finish-half",
        instruction: "ดูภาพครึ่งซ้ายให้ดี แล้ววาดอีกครึ่งทางขวาให้เหมือนกระจกเงา จากนั้นระบายสีทั้งภาพ",
        clipart: "butterfly",
        answer: "ภาพทั้งสองด้านเหมือนกันแบบกระจกเงา",
      },
      {
        subtype: "finish-half",
        instruction: "วาดจรวดอีกครึ่งให้สมบูรณ์ ใช้เส้นตารางช่วยนับช่อง",
        clipart: "rocket",
        answer: "ภาพจรวดสมมาตรซ้าย-ขวา",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ภาพใดเป็นภาพสมมาตร (ซ้ายและขวาเหมือนกัน)?",
        choices: ["ผีเสื้อ", "ก้อนหินรูปร่างแปลก", "เมฆ", "รอยเปื้อนสี"],
        correctAnswer: "ก",
        explanation: "ปีกผีเสื้อด้านซ้ายและขวาเหมือนกันเหมือนกระจกเงา",
      },
      {
        questionNumber: 2,
        questionText: "เส้นที่แบ่งภาพสมมาตรออกเป็น 2 ส่วนเท่ากัน เรียกว่าอะไร?",
        choices: ["เส้นขอบ", "เส้นสมมาตร", "เส้นโค้ง", "เส้นประ"],
        correctAnswer: "ข",
        explanation: "เส้นที่แบ่งภาพให้สองข้างเหมือนกันเรียกว่า 'เส้นสมมาตร'",
      },
    ],
  },

  // ─── C4. ป.1: วาดภาพตามโจทย์ 4 กรอบ ───
  {
    id: "tpl-p1-creative-draw-4",
    title: "ใบงานวาดภาพตามโจทย์: โลกของฉันใน 4 กรอบ",
    subtitle: "ฝึกการคิดสร้างสรรค์ การสื่อสารด้วยภาพ และการเขียนชื่อภาพ",
    level: "primary",
    grade: "1",
    gradeBadge: "ป.1",
    subject: "AR",
    standardCode: "ศ 1.1 ป.1/3 (สร้างงานทัศนศิลป์) / ท 4.1 ป.1/1",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🖍️",
    tags: ["วาดภาพ", "สร้างสรรค์", "สื่อสาร", "ศิลปะ ป.1"],
    creativeItems: [
      {
        subtype: "draw-prompt",
        instruction: "วาดภาพตามหัวข้อในแต่ละกรอบ ระบายสีให้สวยงาม แล้วเขียนชื่อภาพใต้กรอบ",
        clipartList: ["apple", "dog", "house", "tree"],
        prompts: ["ผลไม้ที่ฉันชอบ", "สัตว์เลี้ยงในฝัน", "บ้านของฉัน", "สถานที่ที่อยากไป"],
        writingLines: 1,
        answer: "วาดครบ 4 กรอบ ตรงหัวข้อ และเขียนชื่อภาพได้",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ข้อใดเป็นผลไม้?",
        choices: ["แอปเปิล", "สุนัข", "บ้าน", "รถยนต์"],
        correctAnswer: "ก",
        explanation: "แอปเปิลเป็นผลไม้ 🍎",
      },
      {
        questionNumber: 2,
        questionText: "สีที่ได้จากการผสมสีเหลืองกับสีน้ำเงินคือสีอะไร?",
        choices: ["สีแดง", "สีเขียว", "สีม่วง", "สีส้ม"],
        correctAnswer: "ข",
        explanation: "เหลือง + น้ำเงิน = เขียว",
      },
    ],
  },

  // ─── C5. ป.2 - ป.3: การ์ตูนเล่าเรื่องจากภาพ ───
  {
    id: "tpl-p2-creative-story",
    title: "ใบงานการ์ตูนเล่าเรื่อง: กระต่ายน้อยกับแครอทยักษ์",
    subtitle: "ฝึกลำดับเหตุการณ์ (ต้นเรื่อง → ต่อมา → ตอนจบ) วาดภาพและเขียนเล่าเรื่อง",
    level: "primary",
    grade: "2",
    gradeBadge: "ป.2 - ป.3",
    subject: "TH",
    standardCode: "ท 2.1 ป.2/2 (เขียนเรื่องจากภาพ) / ศ 1.1 ป.2/4",
    activityType: "creative",
    badgeColor: "rose",
    icon: "📖",
    tags: ["เล่าเรื่อง", "ลำดับเหตุการณ์", "การเขียน", "การ์ตูนช่อง"],
    creativeItems: [
      {
        subtype: "story-panels",
        instruction: "ดูภาพช่องแรก แล้ววาดเรื่องราวต่อในช่องที่เหลือ พร้อมเขียนบรรยายใต้ภาพช่องละ 1 ประโยค",
        clipart: "rabbit",
        prompts: [
          "ต้นเรื่อง: กระต่ายน้อยเจอแครอทยักษ์ในสวน",
          "ต่อมา: กระต่ายน้อยพยายามดึงแครอทขึ้นมา",
          "แล้ว: ใครมาช่วยกระต่ายน้อย?",
          "ตอนจบ: เรื่องจบลงอย่างไร?",
        ],
        writingLines: 1,
        answer: "เรียงลำดับเหตุการณ์สมเหตุสมผล ภาพสัมพันธ์กับข้อความ",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "การเล่าเรื่องที่ดีควรเรียงลำดับอย่างไร?",
        choices: ["ตอนจบ → ต้นเรื่อง", "ต้นเรื่อง → ต่อมา → ตอนจบ", "เล่าตอนไหนก็ได้", "เล่าแต่ตอนจบ"],
        correctAnswer: "ข",
        explanation: "เรื่องเล่าควรเรียงจากต้นเรื่อง ดำเนินเรื่อง และตอนจบ",
      },
      {
        questionNumber: 2,
        questionText: "กระต่ายชอบกินอะไรมากที่สุด?",
        choices: ["แครอท", "ปลา", "เนื้อ", "ไข่"],
        correctAnswer: "ก",
        explanation: "กระต่ายเป็นสัตว์กินพืช ชอบกินแครอทและผักใบเขียว 🥕",
      },
    ],
  },

  // ─── C6. ป.3: โลกใต้ทะเล ระบายสี + จินตนาการ ───
  {
    id: "tpl-p3-creative-ocean",
    title: "ใบงานวิทย์-ศิลป์: ผจญภัยโลกใต้ทะเล",
    subtitle: "ระบายสีสิ่งมีชีวิตใต้ทะเล และเขียนเรื่องตามจินตนาการ 'ถ้าฉันเป็นปลา'",
    level: "primary",
    grade: "3",
    gradeBadge: "ป.3",
    subject: "SC",
    standardCode: "ว 1.1 ป.3/1 (สิ่งมีชีวิตกับสิ่งแวดล้อม) / ท 2.1 ป.3/3",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🐠",
    tags: ["ใต้ทะเล", "ระบายสี", "เขียนจินตนาการ", "วิทยาศาสตร์"],
    creativeItems: [
      {
        subtype: "coloring-page",
        instruction: "ระบายสีโลกใต้ทะเลให้สดใส แล้ววาดสัตว์ทะเลเพิ่มอีก 2 ชนิดในภาพ",
        clipart: "ocean",
        prompts: ["ทะเล = สีฟ้า", "สาหร่าย = สีเขียว", "ปลา = สีที่ชอบ"],
        answer: "ระบายสีครบ และวาดสัตว์ทะเลเพิ่ม 2 ชนิด",
      },
      {
        subtype: "imagine-write",
        instruction: "ถ้าฉันเป็นปลาตัวหนึ่งในทะเล… วาดตัวเองเป็นปลา แล้วเขียนเล่าว่าจะไปผจญภัยที่ไหน",
        clipart: "fish",
        prompts: ["ถ้าฉันเป็นปลา ฉันจะ…"],
        writingLines: 5,
        answer: "เขียนได้ 3–5 ประโยค สอดคล้องกับภาพ ใช้คำถูกต้อง",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ปลาใช้อวัยวะใดในการหายใจ?",
        choices: ["ปอด", "เหงือก", "ผิวหนัง", "จมูก"],
        correctAnswer: "ข",
        explanation: "ปลาหายใจด้วยเหงือก ซึ่งดึงออกซิเจนจากน้ำ",
      },
      {
        questionNumber: 2,
        questionText: "ข้อใดเป็นการช่วยรักษาทะเล?",
        choices: ["ทิ้งขยะลงทะเล", "ไม่ทิ้งขยะพลาสติกลงทะเล", "จับปลาตัวเล็ก", "ทำลายปะการัง"],
        correctAnswer: "ข",
        explanation: "การไม่ทิ้งขยะพลาสติกช่วยปกป้องสัตว์ทะเล",
      },
    ],
  },

  // ─── C7. ป.4 - ป.5: ภารกิจนักบินอวกาศ (การ์ตูน 4 ช่อง + จินตนาการ) ───
  {
    id: "tpl-p4-creative-space",
    title: "ใบงานภารกิจนักบินอวกาศ: การ์ตูน 4 ช่องผจญภัยดาวดวงใหม่",
    subtitle: "วางโครงเรื่อง (เปิดเรื่อง–ปัญหา–จุดสูงสุด–คลี่คลาย) วาดการ์ตูนพร้อมบทพูด",
    level: "primary",
    grade: "4",
    gradeBadge: "ป.4 - ป.5",
    subject: "TH",
    standardCode: "ท 2.1 ป.4/6 (เขียนเรื่องตามจินตนาการ) / ว 3.1 ป.4/1",
    activityType: "creative",
    badgeColor: "rose",
    icon: "🚀",
    tags: ["การ์ตูน 4 ช่อง", "โครงเรื่อง", "อวกาศ", "เขียนสร้างสรรค์"],
    creativeItems: [
      {
        subtype: "coloring-page",
        instruction: "ระบายสีภาพอวกาศ และตั้งชื่อดาวเคราะห์ดวงใหม่ของเธอ",
        clipart: "space",
        prompts: ["ชื่อดาวของฉัน: ....................", "ดาวมีสีอะไร?"],
        answer: "ระบายสีสร้างสรรค์ ตั้งชื่อดาวได้",
      },
      {
        subtype: "story-panels",
        instruction: "วาดการ์ตูน 4 ช่องเล่าการผจญภัยบนดาวดวงใหม่ ใส่กล่องคำพูดอย่างน้อย 2 ช่อง",
        clipart: "rocket",
        prompts: ["1. เปิดเรื่อง: จรวดลงจอด", "2. ปัญหา: เกิดอะไรขึ้น?", "3. จุดตื่นเต้นที่สุด", "4. คลี่คลาย: กลับโลกอย่างไร?"],
        writingLines: 2,
        answer: "มีโครงเรื่องครบ 4 ส่วน มีบทพูด ภาพสื่อความหมาย",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ดาวเคราะห์ที่อยู่ใกล้ดวงอาทิตย์มากที่สุดคือดาวใด?",
        choices: ["โลก", "ดาวพุธ", "ดาวอังคาร", "ดาวพฤหัสบดี"],
        correctAnswer: "ข",
        explanation: "ดาวพุธอยู่ใกล้ดวงอาทิตย์มากที่สุดในระบบสุริยะ",
      },
      {
        questionNumber: 2,
        questionText: "ส่วนใดของโครงเรื่องที่ตัวละครเจอปัญหาหรืออุปสรรค?",
        choices: ["เปิดเรื่อง", "ปมปัญหา", "ชื่อเรื่อง", "ผู้แต่ง"],
        correctAnswer: "ข",
        explanation: "ปมปัญหาคือช่วงที่ตัวละครเผชิญอุปสรรค ทำให้เรื่องน่าติดตาม",
      },
    ],
  },

  // ─── C8. ป.5 - ป.6: นักประดิษฐ์น้อย ออกแบบสิ่งประดิษฐ์ ───
  {
    id: "tpl-p6-creative-inventor",
    title: "ใบงานนักประดิษฐ์น้อย: ออกแบบสิ่งประดิษฐ์ช่วยโลก",
    subtitle: "คิดเชิงออกแบบ (Design Thinking) ร่างภาพ ระบุส่วนประกอบ และอธิบายการทำงาน",
    level: "primary",
    grade: "6",
    gradeBadge: "ป.5 - ป.6",
    subject: "SC",
    standardCode: "ว 4.1 ป.6/1 (การออกแบบและเทคโนโลยี) / ศ 1.1 ป.6/5",
    activityType: "creative",
    badgeColor: "rose",
    icon: "💡",
    tags: ["Design Thinking", "สิ่งประดิษฐ์", "STEAM", "ป.6"],
    creativeItems: [
      {
        subtype: "draw-prompt",
        instruction: "ร่างภาพสิ่งประดิษฐ์ที่ช่วยแก้ปัญหาในโรงเรียนหรือชุมชน โยงเส้นบอกชื่อส่วนประกอบอย่างน้อย 3 ส่วน",
        clipartList: ["rocket"],
        prompts: ["ภาพร่างสิ่งประดิษฐ์ของฉัน (ระบุส่วนประกอบ)"],
        answer: "ภาพชัดเจน ระบุส่วนประกอบ ≥ 3 ส่วน",
      },
      {
        subtype: "imagine-write",
        instruction: "อธิบายสิ่งประดิษฐ์: ชื่อ / แก้ปัญหาอะไร / ทำงานอย่างไร / ใช้วัสดุอะไร",
        clipart: "tree",
        prompts: ["ชื่อสิ่งประดิษฐ์: ...........................................", "แก้ปัญหา: ..........................................."],
        writingLines: 6,
        answer: "อธิบายครบ 4 ประเด็น เชื่อมโยงปัญหากับวิธีแก้อย่างมีเหตุผล",
      },
      {
        subtype: "finish-half",
        instruction: "สถาปนิกน้อย: วาดบ้านอีกครึ่งให้สมมาตร แล้วต่อเติมให้เป็นบ้านประหยัดพลังงาน",
        clipart: "house",
        answer: "สมมาตรถูกต้อง และมีแนวคิดประหยัดพลังงาน เช่น แผงโซลาร์",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ขั้นตอนแรกของกระบวนการออกแบบเชิงวิศวกรรมคือข้อใด?",
        choices: ["สร้างชิ้นงาน", "ระบุปัญหา", "นำเสนอผลงาน", "ทดสอบชิ้นงาน"],
        correctAnswer: "ข",
        explanation: "ต้องเริ่มจากการระบุปัญหาให้ชัดเจนก่อน แล้วจึงหาแนวทางแก้ไข",
      },
      {
        questionNumber: 2,
        questionText: "ข้อใดเป็นพลังงานหมุนเวียนที่เหมาะกับบ้านประหยัดพลังงาน?",
        choices: ["น้ำมันดีเซล", "ถ่านหิน", "พลังงานแสงอาทิตย์", "ก๊าซหุงต้ม"],
        correctAnswer: "ค",
        explanation: "พลังงานแสงอาทิตย์เป็นพลังงานหมุนเวียน ใช้ได้ไม่หมด",
      },
    ],
  },

  // ─── 1. อนุบาล: คัดลายมือ ก-ฮ ตามรอยประ ───
  {
    id: "tpl-kg-tracing-thai",
    title: "ใบงานคัดลายมือพยัญชนะไทย ก–จ ตามรอยเส้นประ",
    subtitle: "ฝึกกล้ามเนื้อมัดเล็กและจดจำพยัญชนะไทยคู่กับรูปภาพ",
    level: "kindergarten",
    grade: "1",
    gradeBadge: "อ.1 - อ.2",
    subject: "TH",
    standardCode: "หลักสูตรปฐมวัย มฐ.9 / มฐ.2",
    activityType: "tracing",
    badgeColor: "pink",
    icon: "✍️",
    tags: ["อนุบาล", "คัดลายมือ", "เส้นประ", "พยัญชนะไทย"],
    tracingItems: [
      { char: "ก", word: "ก ไก่", pronunciation: "กอ ไก่", emoji: "🐔", practiceCount: 5 },
      { char: "ข", word: "ข ไข่", pronunciation: "ขอ ไข่", emoji: "🥚", practiceCount: 5 },
      { char: "ค", word: "ค ควาย", pronunciation: "คอ ควาย", emoji: "🐃", practiceCount: 5 },
      { char: "ง", word: "ง งู", pronunciation: "งอ งู", emoji: "🐍", practiceCount: 5 },
      { char: "จ", word: "จ จาน", pronunciation: "จอ จาน", emoji: "🍽️", practiceCount: 5 },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "พยัญชนะตัวใดคู่กับภาพ 'ไก่' 🐔?",
        choices: ["ก ไก่", "ข ไข่", "ค ควาย", "ง งู"],
        correctAnswer: "ก",
        explanation: "ก ไก่ เป็นพยัญชนะตัวแรกของไทย คู่กับภาพไก่",
      },
      {
        questionNumber: 2,
        questionText: "พยัญชนะตัวใดคู่กับภาพ 'ไข่' 🥚?",
        choices: ["ค ควาย", "ข ไข่", "จ จาน", "ง งู"],
        correctAnswer: "ข",
        explanation: "ข ไข่ คู่กับภาพไข่",
      },
      {
        questionNumber: 3,
        questionText: "พยัญชนะ 'จ' คู่กับภาพใด?",
        choices: ["จาน 🍽️", "งู 🐍", "ไก่ 🐔", "ควาย 🐃"],
        correctAnswer: "ก",
        explanation: "จ จาน คู่กับภาพจาน",
      },
    ],
  },

  // ─── 2. อนุบาล: คัดตัวเลขอารบิก 1-5 และเลขไทย ๑-๕ ───
  {
    id: "tpl-kg-tracing-numbers",
    title: "ใบงานฝึกคัดตัวเลข 1–5 และ ๑–๕ พร้อมนับจำนวนภาพ",
    subtitle: "ฝึกเขียนตัวเลขอารบิกและเลขไทยตามรอยประ พร้อมนับจำนวนผลไม้",
    level: "kindergarten",
    grade: "2",
    gradeBadge: "อ.2 - อ.3",
    subject: "MA",
    standardCode: "หลักสูตรปฐมวัย มฐ.10 (จำนวน 1-10)",
    activityType: "tracing",
    badgeColor: "emerald",
    icon: "🔢",
    tags: ["อนุบาล", "ตัวเลข 1-5", "เลขไทย", "นับจำนวน"],
    tracingItems: [
      { char: "1 ๑", word: "หนึ่ง (One)", pronunciation: "หนึ่ง", emoji: "🍎", practiceCount: 4 },
      { char: "2 ๒", word: "สอง (Two)", pronunciation: "สอง", emoji: "🍓🍓", practiceCount: 4 },
      { char: "3 ๓", word: "สาม (Three)", pronunciation: "สาม", emoji: "🍊🍊🍊", practiceCount: 4 },
      { char: "4 ๔", word: "สี่ (Four)", pronunciation: "สี่", emoji: "🍍🍍🍍🍍", practiceCount: 4 },
      { char: "5 ๕", word: "ห้า (Five)", pronunciation: "ห้า", emoji: "🍉🍉🍉🍉🍉", practiceCount: 4 },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ในภาพมีสตรอว์เบอร์รี 🍓🍓 กี่ผล?",
        choices: ["1 ผล", "2 ผล", "3 ผล", "4 ผล"],
        correctAnswer: "ข",
        explanation: "นับสตรอว์เบอร์รีได้ 1, 2 รวมเป็น 2 ผล",
      },
      {
        questionNumber: 2,
        questionText: "เลขไทย '๕' มีค่าเท่ากับเลขอารบิกข้อใด?",
        choices: ["3", "4", "5", "2"],
        correctAnswer: "ค",
        explanation: "เลขไทย ๕ แทนจำนวน 5 (ห้า)",
      },
    ],
  },

  // ─── 3. อนุบาล & ป.1: คัดลายมือ Phonics A-E ───
  {
    id: "tpl-en-tracing-phonics",
    title: "ใบงานคัดตัวอักษร A–E และฝึกออกเสียง Phonics",
    subtitle: "ฝึกเขียนตัวพิมพ์ใหญ่-พิมพ์เล็ก Aa–Ee พร้อมคำศัพท์พื้นฐานและเสียงอ่าน",
    level: "primary",
    grade: "1",
    gradeBadge: "อ.3 - ป.1",
    subject: "FL",
    standardCode: "ต 1.1 ป.1/1, ต 1.1 ป.1/2",
    activityType: "tracing",
    badgeColor: "sky",
    icon: "🔤",
    tags: ["Phonics", "ภาษาอังกฤษ", "A-Z", "คัดลายมือ"],
    tracingItems: [
      { char: "Aa", word: "Apple (แอปเปิล)", pronunciation: "แอะ - แอปเพิล", emoji: "🍎", practiceCount: 4 },
      { char: "Bb", word: "Bear (หมี)", pronunciation: "เบอะ - แบร์", emoji: "🧸", practiceCount: 4 },
      { char: "Cc", word: "Cat (แมว)", pronunciation: "เคอะ - แคท", emoji: "🐱", practiceCount: 4 },
      { char: "Dd", word: "Dog (สุนัข)", pronunciation: "เดอะ - ด็อก", emoji: "🐶", practiceCount: 4 },
      { char: "Ee", word: "Elephant (ช้าง)", pronunciation: "เอะ - เอลลิเฟินท์", emoji: "🐘", practiceCount: 4 },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "คำว่า 'Cat' 🐱 ขึ้นต้นด้วยตัวอักษรใด?",
        choices: ["A", "B", "C", "D"],
        correctAnswer: "ค",
        explanation: "Cat (แมว) สะกดว่า C-A-T ขึ้นต้นด้วยตัว C",
      },
      {
        questionNumber: 2,
        questionText: "ตัวอักษรพิมพ์เล็กของ 'B' คือข้อใด?",
        choices: ["d", "b", "p", "a"],
        correctAnswer: "ข",
        explanation: "Bb คือตัวพิมพ์ใหญ่ B และตัวพิมพ์เล็ก b",
      },
    ],
  },

  // ─── 4. ป.1: คณิตคิดสนุกด้วยภาพ (บวกเลขจากรูปภาพ & กรอบสิบช่อง) ───
  {
    id: "tpl-p1-visual-math",
    title: "ใบงานคณิตคิดสนุก: การบวกจำนวนด้วยภาพและกรอบสิบช่อง (Ten-Frame)",
    subtitle: "นับจำนวนรูปภาพ เติมผลบวกในช่องว่าง และเรียนรู้การรวมจำนวนไม่เกิน 10",
    level: "primary",
    grade: "1",
    gradeBadge: "ป.1",
    subject: "MA",
    standardCode: "ค 1.1 ป.1/4, ค 1.1 ป.1/5",
    activityType: "visual-math",
    badgeColor: "emerald",
    icon: "🧮",
    tags: ["คณิตคิดด้วยภาพ", "Ten-Frame", "การบวก ป.1", "นับภาพ"],
    visualMathItems: [
      {
        subtype: "add-pic",
        prompt: "นับจำนวนแอปเปิลรวมกันแล้วเติมคำตอบในช่องสี่เหลี่ยม",
        emojiA: "🍎",
        countA: 4,
        emojiB: "🍏",
        countB: 3,
        operator: "+",
        answer: "7",
        unit: "ผล",
      },
      {
        subtype: "add-pic",
        prompt: "มีลูกเจี๊ยบอยู่ 5 ตัว เดินมาเพิ่มอีก 3 ตัว รวมมีลูกเจี๊ยบกี่ตัว?",
        emojiA: "🐥",
        countA: 5,
        emojiB: "🐣",
        countB: 3,
        operator: "+",
        answer: "8",
        unit: "ตัว",
      },
      {
        subtype: "ten-frame",
        prompt: "จากกรอบสิบช่อง (Ten-Frame) มีดาวสีทองกี่ดวง และต้องเติมอีกกี่ดวงจึงจะครบ 10?",
        emojiA: "⭐",
        countA: 6,
        answer: "4",
        unit: "ดวง (6 + 4 = 10)",
      },
      {
        subtype: "number-bond",
        prompt: "บ้านตัวเลข (Number Bond): จำนวน 9 แยกออกเป็น 5 กับจำนวนใด?",
        emojiA: "🎈",
        countA: 9,
        countB: 5,
        answer: "4",
        unit: "",
      },
      {
        subtype: "clock",
        prompt: "อ่านเวลานาฬิกา: เข็มสั้นชี้เลข 8 เข็มยาวชี้เลข 12 เป็นเวลากี่นาฬิกา?",
        emojiA: "🕗",
        countA: 8,
        clockHour: 8,
        clockMinute: 0,
        answer: "8",
        unit: "นาฬิกา",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "มีแอปเปิลสีแดง 4 ผล 🍎🍎🍎🍎 รวมกับสีเขียว 3 ผล 🍏🍏🍏 ได้ทั้งหมดกี่ผล?",
        choices: ["6 ผล", "7 ผล", "8 ผล", "9 ผล"],
        correctAnswer: "ข",
        explanation: "4 + 3 = 7 ผล",
      },
      {
        questionNumber: 2,
        questionText: "ในกรอบสิบช่อง (Ten-Frame) มีดาวอยู่แล้ว 6 ดวง ต้องเติมอีกกี่ดวงจึงจะเต็ม 10 ช่องพอดี?",
        choices: ["2 ดวง", "3 ดวง", "4 ดวง", "5 ดวง"],
        correctAnswer: "ค",
        explanation: "10 - 6 = 4 ดวง เพราะ 6 + 4 = 10",
      },
      {
        questionNumber: 3,
        questionText: "บ้านตัวเลข: จำนวน 9 แยกออกเป็น 5 กับจำนวนใด?",
        choices: ["3", "4", "5", "6"],
        correctAnswer: "ข",
        explanation: "5 + 4 = 9 ดังนั้นอีกส่วนคือ 4",
      },
    ],
  },

  // ─── 5. อนุบาล & ป.1: โยงเส้นจับคู่คำศัพท์กับภาพ ───
  {
    id: "tpl-p1-matching-animals",
    title: "ใบงานโยงเส้นจับคู่ภาพสัตว์น่ารักกับคำศัพท์ภาษาอังกฤษ–ไทย",
    subtitle: "สังเกตภาพสัตว์ทางซ้ายมือ แล้วลากเส้นโยงไปยังคำศัพท์และความหมายที่ถูกต้อง",
    level: "primary",
    grade: "1",
    gradeBadge: "อ.3 - ป.1",
    subject: "FL",
    standardCode: "ต 1.1 ป.1/2, ว 1.2 ป.1/1",
    activityType: "matching",
    badgeColor: "sky",
    icon: "🔗",
    tags: ["โยงเส้นจับคู่", "คำศัพท์สัตว์", "ภาษาอังกฤษ", "ป.1"],
    matchingPairs: [
      { leftIcon: "🦁", leftText: "สิงโตเจ้าป่า", rightText: "Lion (ไล-ออน)", rightHint: "สัตว์กินเนื้อ มีแผงคอ" },
      { leftIcon: "🐘", leftText: "ช้างตัวใหญ่", rightText: "Elephant (เอล-ลิ-เฟินท์)", rightHint: "มีงวงยาวและงา" },
      { leftIcon: "🐰", leftText: "กระต่ายหูยาว", rightText: "Rabbit (แรบ-บิท)", rightHint: "ชอบกินแครอท" },
      { leftIcon: "🐬", leftText: "โลมาแสนรู้", rightText: "Dolphin (ดอล-ฟิน)", rightHint: "อาศัยอยู่ในทะเล" },
      { leftIcon: "🐝", leftText: "ผึ้งน้อยขยัน", rightText: "Bee (บี)", rightHint: "ทำน้ำผึ้งหวาน" },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ภาพ 'ช้าง' 🐘 ตรงกับคำศัพท์ภาษาอังกฤษข้อใด?",
        choices: ["Lion", "Elephant", "Rabbit", "Dolphin"],
        correctAnswer: "ข",
        explanation: "Elephant แปลว่า ช้าง",
      },
      {
        questionNumber: 2,
        questionText: "คำว่า 'Rabbit' 🐰 หมายถึงสัตว์ชนิดใด?",
        choices: ["สิงโต", "กระต่าย", "โลมา", "ผึ้ง"],
        correctAnswer: "ข",
        explanation: "Rabbit แปลว่า กระต่าย",
      },
      {
        questionNumber: 3,
        questionText: "สัตว์ชนิดใดอาศัยอยู่ในทะเลทั้งหมด?",
        choices: ["Dolphin 🐬", "Lion 🦁", "Rabbit 🐰", "Bee 🐝"],
        correctAnswer: "ก",
        explanation: "Dolphin (โลมา) อาศัยอยู่ในทะเล",
      },
    ],
  },

  // ─── 6. ป.2 - ป.3: เติมคำในช่องว่างจากคลังคำ (มาตราตัวสะกดภาษาไทย) ───
  {
    id: "tpl-p2-word-bank-thai",
    title: "ใบงานเลือกคำจากคลังคำเติมในช่องว่าง: มาตราตัวสะกดหรรษา",
    subtitle: "เลือกคำที่กำหนดให้ในกล่องคลังคำ (Word Bank) มาเติมลงในประโยคให้สมบูรณ์",
    level: "primary",
    grade: "2",
    gradeBadge: "ป.2 - ป.3",
    subject: "TH",
    standardCode: "ท 4.1 ป.2/2, ท 1.1 ป.2/1",
    activityType: "word-bank",
    badgeColor: "violet",
    icon: "🔤",
    tags: ["เติมคำ", "คลังคำ", "มาตราตัวสะกด", "ภาษาไทย ป.2"],
    wordBankList: ["พระอาทิตย์", "กล้วยหอม", "แมลงปอ", "ความสุข", "โรงเรียน", "กระโดด"],
    wordBankItems: [
      {
        sentenceBefore: "1. ในตอนเช้าตรู่ ",
        blankAnswer: "พระอาทิตย์",
        sentenceAfter: " ขึ้นทางทิศตะวันออกส่องแสงสว่างอบอุ่น",
        hintEmoji: "☀️",
      },
      {
        sentenceBefore: "2. คุณแม่ซื้อ ",
        blankAnswer: "กล้วยหอม",
        sentenceAfter: " สุกสีเหลืองทองมาจากตลาดสด",
        hintEmoji: "🍌",
      },
      {
        sentenceBefore: "3. น้องใบบัวเห็น ",
        blankAnswer: "แมลงปอ",
        sentenceAfter: " บินวนอยู่เหนือสระบัวหลังบ้าน",
        hintEmoji: "蜻",
      },
      {
        sentenceBefore: "4. กบตัวน้อยชอบ ",
        blankAnswer: "กระโดด",
        sentenceAfter: " ไปมาบนใบบัวสีเขียวเมื่อฝนตก",
        hintEmoji: "🐸",
      },
      {
        sentenceBefore: "5. เด็กๆ มาเรียนหนังสือและเล่นกับเพื่อนอย่างมี ",
        blankAnswer: "ความสุข",
        sentenceAfter: " ทุกวัน",
        hintEmoji: "😊",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "ข้อใดเติมคำในประโยคได้ถูกต้อง: 'ในตอนเช้าตรู่ __________ ขึ้นทางทิศตะวันออก'?",
        choices: ["พระอาทิตย์", "กล้วยหอม", "แมลงปอ", "กระโดด"],
        correctAnswer: "ก",
        explanation: "พระอาทิตย์ขึ้นทางทิศตะวันออกในตอนเช้า",
      },
      {
        questionNumber: 2,
        questionText: "คำว่า 'ความสุข' มีตัวสะกดอยู่ในมาตราใด?",
        choices: ["แม่กก", "แม่กด", "แม่กบ", "แม่กน"],
        correctAnswer: "ก",
        explanation: "คำว่า 'สุข' ลงท้ายด้วยพยัญชนะ ข ซึ่งออกเสียงเหมือน ก สะกด จึงอยู่ในมาตราแม่กก",
      },
    ],
  },

  // ─── 7. อนุบาล & ประถมต้น: เชาวน์ปัญญา ซูโดกุรูปภาพ 4x4 & อนุกรม ───
  {
    id: "tpl-kg-brain-sudoku",
    title: "ใบงานเชาวน์ปัญญาและมิติสัมพันธ์: ซูโดกุรูปภาพ 4x4 & อนุกรมแสนสนุก",
    subtitle: "ฝึกการสังเกต คิดวิเคราะห์หาความสัมพันธ์ของรูปภาพ และระบายสีตามจำนวน",
    level: "kindergarten",
    grade: "3",
    gradeBadge: "อ.3 - ป.1",
    subject: "MA",
    standardCode: "หลักสูตรปฐมวัย มฐ.10 / ค 1.2 ป.1/1",
    activityType: "brain-coloring",
    badgeColor: "orange",
    icon: "🧩",
    tags: ["เชาวน์ปัญญา", "ซูโดกุรูปภาพ", "อนุกรม", "ระบายสี"],
    brainPuzzles: [
      {
        subtype: "sudoku-4x4",
        instruction: "ซูโดกุรูปผลไม้ 4x4: วาดภาพหรือเติมผลไม้ (🍎, 🍌, 🍇, 🍊) ลงในช่อง ? โดยไม่ให้ซ้ำกันในแถวแนวนอนและแนวตั้ง",
        grid: [
          ["🍎", "🍌", "🍇", "🍊"],
          ["🍇", "🍊", "🍎", "?"],
          ["🍌", "🍎", "🍊", "🍇"],
          ["🍊", "?", "🍌", "🍎"],
        ],
        answer: "แถวที่ 2 ช่องขวาสุด = 🍌, แถวที่ 4 ช่องที่ 2 = 🍇",
      },
      {
        subtype: "pattern",
        instruction: "แบบรูปและความสัมพันธ์ (Pattern): รูปถัดไปในช่อง ? คือรูปใด?",
        sequence: ["🌟", "🌙", "🌟", "🌙", "🌟", "?"],
        answer: "🌙 (พระจันทร์)",
      },
      {
        subtype: "color-count",
        instruction: "ให้นักเรียนระบายสีรูปดาวด้านล่างให้ครบจำนวน 7 ดวง (จากทั้งหมด 10 ดวง)",
        colorTargetCount: 7,
        colorEmoji: "☆",
        answer: "ระบายสีดาว 7 ดวง",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "จากแบบรูป 🌟 🌙 🌟 🌙 🌟 ... รูปถัดไปคือข้อใด?",
        choices: ["🌟 ดาว", "🌙 พระจันทร์", "☀️ พระอาทิตย์", "☁️ ก้อนเมฆ"],
        correctAnswer: "ข",
        explanation: "เป็นแบบรูปสลับกันระหว่าง ดาว กับ พระจันทร์ ดังนั้นถัดจากดาวคือพระจันทร์ 🌙",
      },
      {
        questionNumber: 2,
        questionText: "ในตารางซูโดกุ 4x4 หากในแถวมี 🍎, 🍇, 🍊 อยู่แล้ว รูปที่หายไปจากกลุ่ม (🍎, 🍌, 🍇, 🍊) คือข้อใด?",
        choices: ["🍎 แอปเปิล", "🍌 กล้วย", "🍇 องุ่น", "🍊 ส้ม"],
        correctAnswer: "ข",
        explanation: "ในแถวมีแอปเปิล องุ่น และส้มแล้ว จึงขาด 'กล้วย 🍌'",
      },
    ],
  },

  // ─── 8. ป.4 - ป.6: วิทยาศาสตร์ เรื่องส่วนประกอบของพืชดอกและการสังเคราะห์ด้วยแสง ───
  {
    id: "tpl-p4-science-plants",
    title: "ใบงานวิทยาศาสตร์: โครงสร้างพืชดอกและกระบวนการสังเคราะห์ด้วยแสง",
    subtitle: "วิเคราะห์หน้าที่ของราก ลำต้น ใบ ดอก และปัจจัยในการสร้างอาหารของพืช",
    level: "primary",
    grade: "4",
    gradeBadge: "ป.4",
    subject: "SC",
    standardCode: "ว 1.2 ป.4/1, ว 1.3 ป.4/2",
    activityType: "multiple-choice",
    badgeColor: "emerald",
    icon: "🌱",
    tags: ["วิทยาศาสตร์ ป.4", "พืชดอก", "การสังเคราะห์ด้วยแสง", "ตัวชี้วัด"],
    questions: [
      {
        questionNumber: 1,
        questionText: "ท่อลำเลียงใดในลำต้นของพืชที่ทำหน้าที่ลำเลียงน้ำและแร่ธาตุจากรากขึ้นสู่ใบ?",
        choices: ["ท่อไซเล็ม (Xylem)", "ท่อโฟลเอ็ม (Phloem)", "ปากใบ (Stomata)", "คลอโรพลาสต์ (Chloroplast)"],
        correctAnswer: "ก",
        explanation: "ท่อไซเล็ม (Xylem) ทำหน้าที่ลำเลียงน้ำและแร่ธาตุจากรากขึ้นไปสู่ส่วนต่างๆ ของพืช ส่วนท่อโฟลเอ็มลำเลียงอาหาร",
      },
      {
        questionNumber: 2,
        questionText: "ผลผลิตหลักที่ได้จากกระบวนการสังเคราะห์ด้วยแสงของพืชคือข้อใด?",
        choices: [
          "น้ำตาลกลูโคส และ แก๊สออกซิเจน",
          "แก๊สคาร์บอนไดออกไซด์ และ น้ำ",
          "แป้ง และ แก๊สไนโตรเจน",
          "คลอโรฟิลล์ และ ไอน้ำ",
        ],
        correctAnswer: "ก",
        explanation: "พืชใช้แสง น้ำ และแก๊สคาร์บอนไดออกไซด์ สร้างน้ำตาลกลูโคส (แล้วเปลี่ยนเป็นแป้งสะสมไว้) และคายแก๊สออกซิเจนออกมา",
      },
      {
        questionNumber: 3,
        questionText: "ส่วนประกอบใดของดอกที่ทำหน้าที่สร้างเซลล์สืบพันธุ์เพศเมียและจะเจริญเติบโตไปเป็น 'ผล' หลังการปฏิสนธิ?",
        choices: ["อับละอองเรณู", "กลีบดอก", "รังไข่ (ในเกสรเพศเมีย)", "กลีบเลี้ยง"],
        correctAnswer: "ค",
        explanation: "หลังการปฏิสนธิ รังไข่ (Ovary) จะเจริญไปเป็นผล และออวุล (Ovule) จะเจริญไปเป็นเมล็ด",
      },
      {
        questionNumber: 4,
        questionText: "หากต้องการทดสอบว่าใบพืชมีการสร้างแป้งจากการสังเคราะห์ด้วยแสงหรือไม่ ควรหยดสารละลายใดลงบนใบพืชที่ต้มสกัดสีออกแล้ว?",
        choices: ["สารละลายไอโอดีน", "สารละลายเบเนดิกต์", "สารละลายไบยูเร็ต", "น้ำปูนใส"],
        correctAnswer: "ก",
        explanation: "สารละลายไอโอดีนใช้ทดสอบแป้ง หากมีแป้งจะเปลี่ยนจากสีน้ำตาลเป็นสีน้ำเงินปนม่วงเข้ม",
      },
    ],
  },

  // ─── 9. ป.1 - ป.2: ฝึกอ่านและบอกเวลาจากหน้าปัดนาฬิกา (Eduora Inspired) ───
  {
    id: "tpl-p1-clock-time",
    title: "ใบงานฝึกดูเวลาบนหน้าปัดนาฬิกา: บอกเวลาเป็นนาฬิกาและนาที",
    subtitle: "สังเกตเข็มสั้นและเข็มยาว อ่านเวลาบอกช่วงเวลาเช้าและบ่าย พร้อมฝึกเขียนเวลาระบบ 24 ชั่วโมง",
    level: "primary",
    grade: "2",
    gradeBadge: "ป.1 - ป.2",
    subject: "MA",
    standardCode: "ค 2.1 ป.2/1",
    activityType: "visual-math",
    badgeColor: "amber",
    icon: "⏰",
    tags: ["นาฬิกา", "บอกเวลา", "คณิตศาสตร์", "ป.2"],
    visualMathItems: [
      {
        subtype: "clock",
        prompt: "อ่านเวลานาฬิกาเรือนที่ 1: เข็มสั้นชี้เลข 9 เข็มยาวชี้เลข 12",
        emojiA: "🕘",
        countA: 9,
        clockHour: 9,
        clockMinute: 0,
        answer: "09:00 น.",
        unit: "นาฬิกา",
      },
      {
        subtype: "clock",
        prompt: "อ่านเวลานาฬิกาเรือนที่ 2: เข็มสั้นชี้กึ่งกลางระหว่างเลข 10 กับ 11 เข็มยาวชี้เลข 6",
        emojiA: "🕥",
        countA: 10,
        clockHour: 10,
        clockMinute: 30,
        answer: "10:30 น.",
        unit: "นาฬิกา 30 นาที",
      },
      {
        subtype: "clock",
        prompt: "อ่านเวลานาฬิกาเรือนที่ 3 (เวลาบ่าย): เข็มสั้นชี้เลข 2 เข็มยาวชี้เลข 12",
        emojiA: "🕑",
        countA: 2,
        clockHour: 2,
        clockMinute: 0,
        answer: "14:00 น.",
        unit: "นาฬิกา (บ่ายสองโมง)",
      },
      {
        subtype: "clock",
        prompt: "อ่านเวลานาฬิกาเรือนที่ 4: เข็มสั้นชี้เลข 4 เข็มยาวชี้เลข 6",
        emojiA: "🕟",
        countA: 4,
        clockHour: 4,
        clockMinute: 30,
        answer: "16:30 น.",
        unit: "นาฬิกา 30 นาที",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "หากเข็มสั้นชี้เลข 9 และเข็มยาวชี้เลข 12 ในช่วงเช้า ตรงกับเวลาข้อใด?",
        choices: ["09:00 น.", "12:09 น.", "09:12 น.", "21:00 น."],
        correctAnswer: "ก",
        explanation: "เข็มสั้นบอกชั่วโมง เข็มยาวบอกนาที ชี้เลข 12 คือ 0 นาที ช่วงเช้าคือ 09:00 น.",
      },
      {
        questionNumber: 2,
        questionText: "เมื่อเข็มยาวชี้ที่เลข 6 แสดงว่าเวลาผ่านไปกี่นาที?",
        choices: ["6 นาที", "15 นาที", "30 นาที", "45 นาที"],
        correctAnswer: "ค",
        explanation: "1 ช่องใหญ่บนหน้าปัดนาฬิกาเท่ากับ 5 นาที เมื่อชี้เลข 6 คือ 5 × 6 = 30 นาที",
      },
    ],
  },

  // ─── 10. ป.1 - ป.2: นับมูลค่าเหรียญเงินบาทไทย (Eduora Inspired) ───
  {
    id: "tpl-p1-money-thai",
    title: "ใบงานนับมูลค่าเหรียญเงินบาทไทย: ซื้อของและทอนเงินแสนสนุก",
    subtitle: "ฝึกนับรวมเหรียญ 1 บาท, 2 บาท, 5 บาท และ 10 บาท เปรียบเทียบราคาสินค้าและการทอนเงิน",
    level: "primary",
    grade: "2",
    gradeBadge: "ป.1 - ป.2",
    subject: "MA",
    standardCode: "ค 2.1 ป.2/1",
    activityType: "visual-math",
    badgeColor: "emerald",
    icon: "🪙",
    tags: ["เงินเหรียญ", "เงินบาทไทย", "คณิตศาสตร์", "ซื้อของ"],
    visualMathItems: [
      {
        subtype: "money",
        prompt: "น้องมะลิมีเหรียญ [10 บาท] 1 เหรียญ และ [5 บาท] 2 เหรียญ รวมเป็นเงินกี่บาท?",
        emojiA: "🪙",
        countA: 3,
        coinList: [10, 5, 5],
        answer: "20",
        unit: "บาท",
      },
      {
        subtype: "money",
        prompt: "นับรวมเหรียญ: [10 บาท] 2 เหรียญ, [5 บาท] 1 เหรียญ, [2 บาท] 1 เหรียญ รวมเป็นเงินกี่บาท?",
        emojiA: "🪙",
        countA: 4,
        coinList: [10, 10, 5, 2],
        answer: "27",
        unit: "บาท",
      },
      {
        subtype: "money",
        prompt: "ซื้อสมุดราคา 15 บาท จ่ายธนบัตร 20 บาท จะได้รับเงินทอนกี่บาท?",
        emojiA: "📒",
        countA: 1,
        coinList: [20],
        answer: "5",
        unit: "บาท (20 - 15 = 5 บาท)",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "เหรียญ 10 บาท 1 เหรียญ แลกเป็นเหรียญ 5 บาท ได้กี่เหรียญ?",
        choices: ["1 เหรียญ", "2 เหรียญ", "3 เหรียญ", "4 เหรียญ"],
        correctAnswer: "ข",
        explanation: "10 หารด้วย 5 ได้ 2 เหรียญ",
      },
      {
        questionNumber: 2,
        questionText: "มีเงิน 30 บาท ซื้อไอศกรีม 18 บาท จะเหลือเงินกี่บาท?",
        choices: ["10 บาท", "12 บาท", "14 บาท", "15 บาท"],
        correctAnswer: "ข",
        explanation: "30 - 18 = 12 บาท",
      },
    ],
  },

  // ─── 11. อนุบาล 2-3: โยงเส้นจับคู่ภาพสัตว์กับเงาดำ (Visual Discrimination) ───
  {
    id: "tpl-kg-shadow-match",
    title: "ใบงานเชาวน์ปัญญาปฐมวัย: โยงเส้นจับคู่สัตว์แสนซนกับเงาสีดำ",
    subtitle: "ฝึกมิติสัมพันธ์และการสังเกตรายละเอียดโครงสร้างเงาของสัตว์น่ารัก",
    level: "kindergarten",
    grade: "2",
    gradeBadge: "อ.2 - อ.3",
    subject: "AR",
    standardCode: "หลักสูตรปฐมวัย มฐ.10 (มิติสัมพันธ์)",
    activityType: "matching",
    badgeColor: "purple",
    icon: "👥",
    tags: ["จับคู่เงา", "เชาวน์ปัญญา", "ปฐมวัย", "สังเกต"],
    matchingPairs: [
      { leftIcon: "🦒", leftText: "ยีราฟคอยาว", rightText: "เงายีราฟ (คอยาว สูงสง่า)", rightHint: "มีคอยาวโดดเด่น" },
      { leftIcon: "🐢", leftText: "เต่าตัวกลม", rightText: "เงาเต่า (กระดองกลม ขาสั้น)", rightHint: "มีกระดองหนา" },
      { leftIcon: "🦀", leftText: "ปูก้ามโต", rightText: "เงาปู (ก้ามโต เดินเอียง)", rightHint: "มีก้ามใหญ่ 2 ข้าง" },
      { leftIcon: "🦋", leftText: "ผีเสื้อแสนสวย", rightText: "เงาผีเสื้อ (ปีกกว้างคู่สวย)", rightHint: "มีปีกบางสองข้าง" },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "สัตว์ชนิดใดที่มีลักษณะเงาเป็น 'คอยาวที่สุด'?",
        choices: ["ยีราฟ 🦒", "เต่า 🐢", "ปู 🦀", "ผีเสื้อ 🦋"],
        correctAnswer: "ก",
        explanation: "ยีราฟเป็นสัตว์ที่มีคอยาว เงาจึงสังเกตได้ง่ายจากช่วงคอ",
      },
      {
        questionNumber: 2,
        questionText: "เงาที่มี 'กระดองทรงกลมและมีขาสั้น 4 ขา' คือเงาของสัตว์ใด?",
        choices: ["ปู", "เต่า", "ยีราฟ", "ผีเสื้อ"],
        correctAnswer: "ข",
        explanation: "เต่ามีกระดองคุ้มกันลำตัวเป็นทรงกลม",
      },
    ],
  },

  // ─── 12. ป.2: โจทย์ปัญหาคณิตศาสตร์ บวก-ลบ ไม่เกิน 100 ───
  {
    id: "tpl-p2-math-word-problems",
    title: "ใบงานโจทย์ปัญหาคณิตศาสตร์: บวก-ลบ หรรษาพร้อมวาดภาพประกอบ",
    subtitle: "ฝึกคิดวิเคราะห์ เขียนประโยคสัญลักษณ์ และหาคำตอบจากสถานการณ์จำลอง",
    level: "primary",
    grade: "2",
    gradeBadge: "ป.2",
    subject: "MA",
    standardCode: "ค 1.1 ป.2/8",
    activityType: "visual-math",
    badgeColor: "rose",
    icon: "📐",
    tags: ["โจทย์ปัญหา", "บวกลบ", "คณิตศาสตร์ ป.2", "ประโยคสัญลักษณ์"],
    visualMathItems: [
      {
        subtype: "add-pic",
        prompt: "ในห้องสมุดมีหนังสือนิทาน 45 เล่ม คุณครูบริจาคเพิ่มอีก 25 เล่ม รวมมีหนังสือนิทานกี่เล่ม?",
        emojiA: "📚",
        countA: 4,
        emojiB: "📖",
        countB: 2,
        operator: "+",
        answer: "70",
        unit: "เล่ม (45 + 25 = 70)",
      },
      {
        subtype: "add-pic",
        prompt: "แม่ค้ามีแตงโม 80 ผล ขายไปแล้ว 35 ผล แม่ค้าจะเหลือแตงโมกี่ผล?",
        emojiA: "🍉",
        countA: 5,
        emojiB: "🛍️",
        countB: 2,
        operator: "-",
        answer: "45",
        unit: "ผล (80 - 35 = 45)",
      },
    ],
    questions: [
      {
        questionNumber: 1,
        questionText: "มีหนังสือนิทาน 45 เล่ม ได้รับเพิ่ม 25 เล่ม เขียนประโยคสัญลักษณ์ได้อย่างไร?",
        choices: ["45 + 25 = ▢", "45 - 25 = ▢", "45 × 25 = ▢", "45 ÷ 25 = ▢"],
        correctAnswer: "ก",
        explanation: "ได้รับเพิ่มขึ้น เป็นการบวก ประโยคสัญลักษณ์คือ 45 + 25 = ▢",
      },
      {
        questionNumber: 2,
        questionText: "80 - 35 มีผลลัพธ์เท่ากับเท่าใด?",
        choices: ["40", "45", "50", "55"],
        correctAnswer: "ข",
        explanation: "80 - 35 = 45",
      },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════
// Smart Random (สุ่มรวมหลายตัวชี้วัดและหลายรูปแบบกิจกรรมในคลิกเดียว)
// ═══════════════════════════════════════════════════════════════════

export function buildSmartRandomWorksheet(
  level: "kindergarten" | "primary" | "secondary",
  grade: string,
  subjectFilter?: string
): {
  worksheet: WorksheetData;
  template: StudioWorksheetTemplate;
} {
  // Filter matching templates or fallback to all templates in level
  let pool = STUDIO_WORKSHEET_TEMPLATES.filter((t) => t.level === level);
  if (subjectFilter && pool.some((t) => t.subject === subjectFilter)) {
    pool = pool.filter((t) => t.subject === subjectFilter);
  }
  if (pool.length === 0) {
    pool = STUDIO_WORKSHEET_TEMPLATES;
  }

  // Merge questions and visual items across templates for a rich Smart Review sheet
  const mergedQuestions: WorksheetQuestion[] = [];
  const codes = new Set<string>();
  pool.forEach((tpl) => {
    codes.add(tpl.standardCode);
    tpl.questions.forEach((q) => {
      mergedQuestions.push({
        ...q,
        questionNumber: mergedQuestions.length + 1,
      });
    });
  });

  const primaryTpl = pool[Math.floor(Math.random() * pool.length)];
  const gradeLabel = level === "kindergarten" ? `อ.${grade}` : level === "secondary" ? `ม.${grade}` : `ป.${grade}`;
  const combinedCode = Array.from(codes).slice(0, 3).join(", ");

  const smartTemplate: StudioWorksheetTemplate = {
    ...primaryTpl,
    id: `smart-random-${Date.now()}`,
    title: `ชุดใบงานทบทวนอัจฉริยะ (Smart Random รวมตัวชี้วัด ${gradeLabel})`,
    subtitle: `บูรณาการทักษะและตัวชี้วัดสำคัญ (${combinedCode})`,
    grade,
    gradeBadge: gradeLabel,
    standardCode: combinedCode,
    questions: mergedQuestions.slice(0, 8),
  };

  const ws: WorksheetData = {
    id: generateWorksheetId(),
    title: smartTemplate.title,
    subject: smartTemplate.subject,
    level,
    grade,
    standardCode: smartTemplate.standardCode,
    difficulty: "medium",
    questions: smartTemplate.questions,
    totalQuestions: smartTemplate.questions.length,
    pointPerQuestion: 1,
    totalPoints: smartTemplate.questions.length,
    createdAt: new Date().toISOString(),
    timerMinutes: 0,
  };

  return { worksheet: ws, template: smartTemplate };
}

// ═══════════════════════════════════════════════════════════════════
// ระบบอ่านออกเสียงภาษาไทย / Phonics ภาษาอังกฤษ (Web Speech API TTS)
// ═══════════════════════════════════════════════════════════════════

export function speakWorksheetText(text: string, rate: number = 0.9) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    // Clean emojis or markdown symbols so TTS reads cleanly
    const cleaned = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ").trim();
    if (!cleaned) return;

    const utter = new SpeechSynthesisUtterance(cleaned);
    // Detect if predominantly English or Thai
    const hasThai = /[\u0E00-\u0E7F]/.test(cleaned);
    utter.lang = hasThai ? "th-TH" : "en-US";
    utter.rate = rate;
    utter.pitch = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    /* ignore TTS errors on unsupported devices */
  }
}

export function stopWorksheetSpeech() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

// ═══════════════════════════════════════════════════════════════════
// Smart Variation Engine (สุ่มชุดใหม่ในคลิกเดียว: ชุด A, B, C, D)
// Eduora-Inspired: สุ่มตัวเลข รูปภาพ คำศัพท์ ตัวอักษร ไม่ซ้ำเดิมทันที
// ═══════════════════════════════════════════════════════════════════

export function generateTemplateVariation(
  template: StudioWorksheetTemplate,
  setLetter: string = "B"
): StudioWorksheetTemplate {
  // Deep clone template
  const tpl = JSON.parse(JSON.stringify(template)) as StudioWorksheetTemplate;
  tpl.id = `${template.id}-var-${setLetter.toLowerCase()}-${Date.now().toString(36)}`;
  const cleanTitle = template.title.replace(/\s*\(ชุด\s+[A-Z]\)/g, "");
  tpl.title = `${cleanTitle} (ชุด ${setLetter})`;

  // 1. Tracing variation
  if (tpl.tracingItems && tpl.tracingItems.length > 0) {
    if (tpl.id.includes("thai")) {
      const alternateSets = [
        [
          { char: "ฉ", word: "ฉ ฉิ่ง", pronunciation: "ฉอ ฉิ่ง", emoji: "🔔", practiceCount: 5 },
          { char: "ช", word: "ช ช้าง", pronunciation: "ชอ ช้าง", emoji: "🐘", practiceCount: 5 },
          { char: "ซ", word: "ซ โซ่", pronunciation: "ซอ โซ่", emoji: "⛓️", practiceCount: 5 },
          { char: "ฌ", word: "ฌ เฌอ", pronunciation: "ชอ เฌอ", emoji: "🌳", practiceCount: 5 },
          { char: "ญ", word: "ญ หญิง", pronunciation: "ยอ หญิง", emoji: "👧", practiceCount: 5 },
        ],
        [
          { char: "ด", word: "ด เด็ก", pronunciation: "ดอ เด็ก", emoji: "🧒", practiceCount: 5 },
          { char: "ต", word: "ต เต่า", pronunciation: "ตอ เต่า", emoji: "🐢", practiceCount: 5 },
          { char: "ถ", word: "ถ ถุง", pronunciation: "ถอ ถุง", emoji: "🛍️", practiceCount: 5 },
          { char: "ท", word: "ท ทหาร", pronunciation: "ทอ ทหาร", emoji: "💂", practiceCount: 5 },
          { char: "น", word: "น หนู", pronunciation: "นอ หนู", emoji: "🐭", practiceCount: 5 },
        ],
      ];
      tpl.tracingItems = alternateSets[Math.floor(Math.random() * alternateSets.length)];
    } else if (tpl.id.includes("phonics")) {
      const phonicsSets = [
        [
          { char: "Ff", word: "Fish (ปลา)", pronunciation: "เอฟ - ฟิช", emoji: "🐟", practiceCount: 4 },
          { char: "Gg", word: "Girl (เด็กผู้หญิง)", pronunciation: "เกอะ - เกิร์ล", emoji: "👧", practiceCount: 4 },
          { char: "Hh", word: "Hat (หมวก)", pronunciation: "เฮอะ - แฮท", emoji: "🎩", practiceCount: 4 },
          { char: "Ii", word: "Ice-cream (ไอศกรีม)", pronunciation: "อิ - ไอซ์ครีม", emoji: "🍦", practiceCount: 4 },
          { char: "Jj", word: "Jam (แยม)", pronunciation: "เจอะ - แยม", emoji: "🍯", practiceCount: 4 },
        ],
        [
          { char: "Kk", word: "Kite (ว่าว)", pronunciation: "เคอะ - ไคท์", emoji: "🪁", practiceCount: 4 },
          { char: "Ll", word: "Lion (สิงโต)", pronunciation: "เลอะ - ไลออน", emoji: "🦁", practiceCount: 4 },
          { char: "Mm", word: "Monkey (ลิง)", pronunciation: "เมอะ - มังกี", emoji: "🐵", practiceCount: 4 },
          { char: "Nn", word: "Nest (รังนก)", pronunciation: "เนอะ - เนสท์", emoji: "🪺", practiceCount: 4 },
          { char: "Oo", word: "Orange (ส้ม)", pronunciation: "เอาะ - ออเรนจ์", emoji: "🍊", practiceCount: 4 },
        ],
      ];
      tpl.tracingItems = phonicsSets[Math.floor(Math.random() * phonicsSets.length)];
    } else if (tpl.id.includes("numbers")) {
      tpl.tracingItems = [
        { char: "6 ๖", word: "หก (Six)", pronunciation: "หก", emoji: "🍇🍇🍇🍇🍇🍇", practiceCount: 4 },
        { char: "7 ๗", word: "เจ็ด (Seven)", pronunciation: "เจ็ด", emoji: "🍒🍒🍒🍒🍒🍒🍒", practiceCount: 4 },
        { char: "8 ๘", word: "แปด (Eight)", pronunciation: "แปด", emoji: "🥑🥑🥑🥑🥑🥑🥑🥑", practiceCount: 4 },
        { char: "9 ๙", word: "เก้า (Nine)", pronunciation: "เก้า", emoji: "🥕🥕🥕🥕🥕🥕🥕🥕🥕", practiceCount: 4 },
        { char: "10 ๑๐", word: "สิบ (Ten)", pronunciation: "สิบ", emoji: "🌟🌟🌟🌟🌟🌟🌟🌟🌟🌟", practiceCount: 4 },
      ];
    }
  }

  // 2. Visual Math variation (สุ่มตัวเลข ภาพ และโจทย์ใหม่)
  if (tpl.visualMathItems && tpl.visualMathItems.length > 0) {
    const fruits = ["🍓", "🍌", "🍎", "🍊", "🍇", "🍉", "🍒", "🥝"];
    const animals = ["🐶", "🐱", "🐰", "🐻", "🐼", "🐥", "🐬", "🦊"];
    const icons = [...fruits, ...animals];

    tpl.visualMathItems = tpl.visualMathItems.map((item) => {
      const eA = icons[Math.floor(Math.random() * icons.length)];
      const eB = icons[Math.floor(Math.random() * icons.length)];

      if (item.subtype === "add-pic") {
        const cA = Math.floor(Math.random() * 5) + 2;
        const cB = Math.floor(Math.random() * 4) + 1;
        return {
          ...item,
          emojiA: eA,
          countA: cA,
          emojiB: eB,
          countB: cB,
          answer: String(cA + cB),
          prompt: `นับจำนวน ${eA} รวมกับ ${eB} แล้วเติมผลบวกในช่องว่าง`,
        };
      }
      if (item.subtype === "ten-frame") {
        const cA = Math.floor(Math.random() * 7) + 2;
        const needed = 10 - cA;
        return {
          ...item,
          emojiA: eA,
          countA: cA,
          answer: String(needed),
          unit: `ดวง (${cA} + ${needed} = 10)`,
          prompt: `จากกรอบสิบช่อง (Ten-Frame) มี ${eA} อยู่ ${cA} อัน ต้องเติมอีกกี่อันจึงจะครบ 10?`,
        };
      }
      if (item.subtype === "clock") {
        const hours = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
        const h = hours[Math.floor(Math.random() * hours.length)];
        const m = [0, 30][Math.floor(Math.random() * 2)];
        const mText = m === 0 ? "00" : "30";
        return {
          ...item,
          clockHour: h,
          clockMinute: m,
          answer: `${h.toString().padStart(2, "0")}:${mText} น.`,
          prompt: `อ่านเวลานาฬิกา: เข็มสั้นชี้ที่เลข ${h} เข็มยาวชี้เลข ${m === 0 ? 12 : 6} เป็นเวลากี่นาฬิกา?`,
        };
      }
      if (item.subtype === "number-bond") {
        const total = Math.floor(Math.random() * 5) + 6; // 6-10
        const partA = Math.floor(Math.random() * (total - 2)) + 1;
        const partB = total - partA;
        return {
          ...item,
          emojiA: eA,
          countA: total,
          countB: partA,
          answer: String(partB),
          prompt: `บ้านตัวเลข (Number Bond): จำนวน ${total} แยกออกเป็น ${partA} กับจำนวนใด?`,
        };
      }
      if (item.subtype === "money") {
        const coinSets = [
          [10, 10, 5, 5],
          [10, 5, 2, 2, 1],
          [10, 10, 10, 5],
          [5, 5, 5, 2],
        ];
        const selected = coinSets[Math.floor(Math.random() * coinSets.length)];
        const sum = selected.reduce((a, b) => a + b, 0);
        return {
          ...item,
          coinList: selected,
          answer: String(sum),
          prompt: `นับรวมเหรียญ: ${selected.map((c) => `[${c} บาท]`).join(", ")} รวมเป็นเงินกี่บาท?`,
        };
      }
      return item;
    });
  }

  // 3. Matching pairs shuffle
  if (tpl.matchingPairs && tpl.matchingPairs.length > 0) {
    const shuffled = [...tpl.matchingPairs].sort(() => Math.random() - 0.5);
    tpl.matchingPairs = shuffled;
  }

  // 4. Brain puzzle variations
  if (tpl.brainPuzzles && tpl.brainPuzzles.length > 0) {
    tpl.brainPuzzles = tpl.brainPuzzles.map((pz) => {
      if (pz.subtype === "pattern") {
        const pPairs = [
          ["🍎", "🍌"],
          ["🚗", "✈️"],
          ["⭐", "❤️"],
          ["🦁", "🐯"],
          ["⚽", "🏀"],
        ];
        const chosen = pPairs[Math.floor(Math.random() * pPairs.length)];
        return {
          ...pz,
          sequence: [chosen[0], chosen[1], chosen[0], chosen[1], chosen[0], "?"],
          answer: `${chosen[1]}`,
        };
      }
      if (pz.subtype === "color-count") {
        const target = Math.floor(Math.random() * 4) + 5;
        return {
          ...pz,
          colorTargetCount: target,
          instruction: `ให้นักเรียนระบายสีรูปดาวด้านล่างให้ครบจำนวน ${target} ดวง (จากทั้งหมด 10 ดวง)`,
          answer: `ระบายสีดาว ${target} ดวง`,
        };
      }
      return pz;
    });
  }

  // 5. Creative visual items variation (สุ่มชุดใหม่สำหรับใบงานสร้างสรรค์เน้นภาพ)
  if (tpl.creativeItems && tpl.creativeItems.length > 0) {
    const coloringPool = ["butterfly", "house", "ocean", "space", "garden", "elephant"];
    const symmetryPool = ["butterfly", "rocket", "house", "tree", "apple"];
    const animalPool = ["dog", "cat", "rabbit", "elephant", "lion", "bear", "fish", "butterfly"];

    tpl.creativeItems = tpl.creativeItems.map((ci) => {
      if (ci.subtype === "ispy-count") {
        const shuffled = [...animalPool].sort(() => Math.random() - 0.5).slice(0, 4);
        const newCounts = shuffled.map(() => Math.floor(Math.random() * 4) + 2);
        const nameMap: Record<string, string> = {
          dog: "สุนัข",
          cat: "แมว",
          rabbit: "กระต่าย",
          elephant: "ช้าง",
          lion: "สิงโต",
          bear: "หมี",
          fish: "ปลา",
          butterfly: "ผีเสื้อ",
        };
        return {
          ...ci,
          clipartList: shuffled,
          counts: newCounts,
          seed: Math.floor(Math.random() * 90) + 10,
          answer: shuffled.map((k, idx) => `${nameMap[k] || k} ${newCounts[idx]}`).join(" · "),
        };
      }
      if (ci.subtype === "coloring-page") {
        const nextPage = coloringPool[Math.floor(Math.random() * coloringPool.length)];
        return {
          ...ci,
          clipart: nextPage,
        };
      }
      if (ci.subtype === "finish-half") {
        const nextSym = symmetryPool[Math.floor(Math.random() * symmetryPool.length)];
        return {
          ...ci,
          clipart: nextSym,
        };
      }
      return ci;
    });
  }

  return tpl;
}
