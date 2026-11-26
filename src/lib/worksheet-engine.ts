// 📌 หน้าที่: Core Engine สำหรับระบบสร้างใบงาน/ข้อสอบ AI อัตโนมัติ (Worksheet Generator)
// รองรับ: สร้างข้อสอบปรนัย 4 ตัวเลือก ตรงตัวชี้วัดหลักสูตรแกนกลาง พร้อมเฉลย, ระบบสอบออนไลน์, ตรวจอัตโนมัติ

// ═══════════════════════════════════════
// Types & Interfaces
// ═══════════════════════════════════════

export interface WorksheetQuestion {
  questionNumber: number;
  questionText: string;
  choices: [string, string, string, string]; // ก. ข. ค. ง.
  correctAnswer: "ก" | "ข" | "ค" | "ง";
  explanation: string;
  imageUrl?: string; // URL หรือ base64 data URL
  imagePrompt?: string; // คำแนะนำ AI Prompt สำหรับสร้างภาพประกอบ
  suggestsImage?: boolean; // แนะนำให้ใส่รูปประกอบหรือไม่
  svgContent?: string; // รหัสเวกเตอร์ SVG (สำหรับรูปทรงเรขาคณิต, กราฟ, วงจร)
  imageAlign?: "center" | "left" | "right";
}

export type DifficultyLevel = "easy" | "medium" | "hard";

export interface WorksheetData {
  id: string;
  title: string;
  subject: string;
  level: string;
  grade: string;
  standardCode?: string;
  difficulty?: DifficultyLevel;
  hasReferenceMaterial?: boolean;
  referenceFileName?: string;
  questions: WorksheetQuestion[];
  totalQuestions: number;
  pointPerQuestion: number;
  totalPoints: number;
  createdAt: string;
  creatorName?: string;
  timerMinutes?: number; // 0 = no timer
}

export interface QuizAttempt {
  worksheetId: string;
  studentName: string;
  studentId: string;
  roomNo: string;
  answers: Record<number, string>; // questionIndex -> "ก" | "ข" | "ค" | "ง"
  tabSwitches: number;
  flaggedSuspicious: boolean;
  score: number;
  totalQuestions: number;
  submittedAt: string;
  timeTakenSeconds?: number;
}

export interface QuizResult {
  score: number;
  totalQuestions: number;
  totalPoints: number;
  earnedPoints: number;
  percentage: number;
  grade: string;
  details: {
    questionNumber: number;
    questionText: string;
    studentAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
  }[];
  tabSwitches: number;
  flaggedSuspicious: boolean;
}

export interface GeneratorFormInput {
  topic: string;
  mode: "teacher" | "parent";
  subject: string;
  standardCode: string;
  level: "kindergarten" | "primary" | "secondary";
  grade: string;
  questionCount: number;
  pointPerQuestion: number;
  timerMinutes: number;
  customPrompt?: string; // optional extra instruction from prompt catalog
  engine?: "curriculum-bank" | "gemini" | "pollinations"; // รูปแบบ AI / คลังข้อสอบ
  apiKey?: string; // Google Gemini API Key (ถ้ามี)
  difficulty?: DifficultyLevel; // ระดับความยากง่าย: easy | medium | hard
  referenceMaterial?: string; // เนื้อหาอ้างอิงจากชีตสรุป / สไลด์ / หนังสือที่ครูวางหรือสกัดได้
  referenceFileName?: string; // ชื่อไฟล์ชีต/สไลด์ที่อัปโหลด
  referenceFileBase64?: string; // Base64 data (PDF, PNG, JPG)
  referenceFileMime?: string; // mimeType (application/pdf, image/png, etc.)
}

// ═══════════════════════════════════════
// Curriculum Data (8 กลุ่มสาระการเรียนรู้)
// ═══════════════════════════════════════

export const CURRICULUM_SUBJECTS: Record<string, { name: string; standards: Record<string, string> }> = {
  TH: {
    name: "ภาษาไทย",
    standards: {
      "TH11": "ท 1.1 การอ่าน",
      "TH21": "ท 2.1 การเขียน",
      "TH31": "ท 3.1 การฟัง การดู และการพูด",
      "TH41": "ท 4.1 หลักการใช้ภาษาไทย",
      "TH51": "ท 5.1 วรรณคดีและวรรณกรรม",
    },
  },
  MA: {
    name: "คณิตศาสตร์",
    standards: {
      "MA11": "ค 1.1 จำนวนและพีชคณิต (จำนวน)",
      "MA12": "ค 1.2 จำนวนและพีชคณิต (ระบบจำนวน)",
      "MA21": "ค 2.1 การวัดและเรขาคณิต (พื้นฐาน)",
      "MA31": "ค 3.1 สถิติและความน่าจะเป็น",
    },
  },
  SC: {
    name: "วิทยาศาสตร์และเทคโนโลยี",
    standards: {
      "SC11": "ว 1.1 วิทยาศาสตร์ชีวภาพ (ระบบนิเวศ)",
      "SC12": "ว 1.2 วิทยาศาสตร์ชีวภาพ (สิ่งมีชีวิต)",
      "SC21": "ว 2.1 วิทยาศาสตร์กายภาพ (สสาร)",
      "SC31": "ว 3.1 วิทยาศาสตร์โลกและอวกาศ",
      "SC41": "ว 4.1 เทคโนโลยี (การออกแบบ)",
      "SC42": "ว 4.2 เทคโนโลยี (วิทยาการคำนวณ)",
    },
  },
  SO: {
    name: "สังคมศึกษา ศาสนา และวัฒนธรรม",
    standards: {
      "SO11": "ส 1.1 ศาสนา ศีลธรรม จริยธรรม",
      "SO21": "ส 2.1 หน้าที่พลเมือง",
      "SO31": "ส 3.1 เศรษฐศาสตร์",
      "SO41": "ส 4.1 ประวัติศาสตร์",
      "SO51": "ส 5.1 ภูมิศาสตร์",
    },
  },
  HP: {
    name: "สุขศึกษาและพลศึกษา",
    standards: {
      "HP11": "พ 1.1 การเจริญเติบโตและพัฒนาการ",
      "HP21": "พ 2.1 ชีวิตและครอบครัว",
      "HP31": "พ 3.1 การเคลื่อนไหวและการกีฬา",
      "HP41": "พ 4.1 การสร้างเสริมสุขภาพ",
      "HP51": "พ 5.1 ความปลอดภัยในชีวิต",
    },
  },
  AR: {
    name: "ศิลปะ",
    standards: {
      "AR11": "ศ 1.1 ทัศนศิลป์ (สร้างสรรค์)",
      "AR21": "ศ 2.1 ดนตรี (สร้างสรรค์)",
      "AR31": "ศ 3.1 นาฏศิลป์ (สร้างสรรค์)",
    },
  },
  OT: {
    name: "การงานอาชีพ",
    standards: {
      "OT11": "ง 1.1 การดำรงชีวิตและครอบครัว",
      "OT21": "ง 2.1 การอาชีพ",
    },
  },
  FL: {
    name: "ภาษาต่างประเทศ",
    standards: {
      "FL11": "ต 1.1 ภาษาเพื่อการสื่อสาร (รับสาร)",
      "FL12": "ต 1.2 ภาษาเพื่อการสื่อสาร (แลกเปลี่ยน)",
      "FL13": "ต 1.3 ภาษาเพื่อการสื่อสาร (นำเสนอ)",
      "FL21": "ต 2.1 ภาษาและวัฒนธรรม",
      "FL41": "ต 4.1 ภาษากับชุมชนและโลก",
    },
  },
};

export const LEVEL_OPTIONS = [
  { value: "kindergarten", label: "อนุบาล" },
  { value: "primary", label: "ประถมศึกษา" },
  { value: "secondary", label: "มัธยมศึกษา" },
] as const;

export const GRADE_OPTIONS = [
  { value: "1", label: "ปีที่ 1" },
  { value: "2", label: "ปีที่ 2" },
  { value: "3", label: "ปีที่ 3" },
  { value: "4", label: "ปีที่ 4" },
  { value: "5", label: "ปีที่ 5" },
  { value: "6", label: "ปีที่ 6" },
] as const;

export const DIFFICULTY_OPTIONS = [
  {
    value: "easy" as const,
    label: "ง่าย (ระดับพื้นฐาน)",
    shortLabel: "ง่าย",
    desc: "เน้นความจำ-ความเข้าใจ (Bloom's 1-2) โจทย์ตรงไปตรงมา คิดเลขขั้นตอนเดียว",
    color: "emerald",
    icon: "🌱",
  },
  {
    value: "medium" as const,
    label: "ปานกลาง (ระดับมาตรฐาน)",
    shortLabel: "ปานกลาง",
    desc: "เน้นความเข้าใจ-การประยุกต์ใช้ (Bloom's 2-3) โจทย์สถานการณ์ 1-2 ขั้นตอน",
    color: "amber",
    icon: "⚖️",
  },
  {
    value: "hard" as const,
    label: "ท้าทาย (ระดับวิเคราะห์)",
    shortLabel: "ท้าทาย",
    desc: "เน้นการวิเคราะห์-สังเคราะห์-แก้ปัญหา (Bloom's 4-5) ซับซ้อน เชื่อมโยงหลายส่วน",
    color: "rose",
    icon: "🔥",
  },
] as const;

export function getDifficultyLabel(value?: string): string {
  return DIFFICULTY_OPTIONS.find((d) => d.value === value)?.label ?? "ปานกลาง (ระดับมาตรฐาน)";
}

export function getGradesForLevel(level: string) {
  if (level === "kindergarten") {
    return [
      { value: "1", label: "อนุบาล 1 (อ.1)" },
      { value: "2", label: "อนุบาล 2 (อ.2)" },
      { value: "3", label: "อนุบาล 3 (อ.3)" },
    ];
  }
  if (level === "secondary") {
    return [
      { value: "1", label: "มัธยมศึกษาปีที่ 1 (ม.1)" },
      { value: "2", label: "มัธยมศึกษาปีที่ 2 (ม.2)" },
      { value: "3", label: "มัธยมศึกษาปีที่ 3 (ม.3)" },
      { value: "4", label: "มัธยมศึกษาปีที่ 4 (ม.4)" },
      { value: "5", label: "มัธยมศึกษาปีที่ 5 (ม.5)" },
      { value: "6", label: "มัธยมศึกษาปีที่ 6 (ม.6)" },
    ];
  }
  return [
    { value: "1", label: "ประถมศึกษาปีที่ 1 (ป.1)" },
    { value: "2", label: "ประถมศึกษาปีที่ 2 (ป.2)" },
    { value: "3", label: "ประถมศึกษาปีที่ 3 (ป.3)" },
    { value: "4", label: "ประถมศึกษาปีที่ 4 (ป.4)" },
    { value: "5", label: "ประถมศึกษาปีที่ 5 (ป.5)" },
    { value: "6", label: "ประถมศึกษาปีที่ 6 (ป.6)" },
  ];
}

export function formatGradeDisplay(level: string, grade: string): string {
  if (level === "kindergarten") return `อ.${grade}`;
  if (level === "secondary") return `ม.${grade}`;
  return `ป.${grade}`;
}

// ═══════════════════════════════════════
// Utility Helpers
// ═══════════════════════════════════════

const CHOICE_LABELS = ["ก", "ข", "ค", "ง"] as const;

export function generateWorksheetId(): string {
  return `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getLevelLabel(value: string): string {
  return LEVEL_OPTIONS.find((l) => l.value === value)?.label ?? value;
}

export function getSubjectName(code: string): string {
  return CURRICULUM_SUBJECTS[code]?.name ?? code;
}

export function gradeFromPercent(pct: number): string {
  if (pct >= 80) return "ดีเยี่ยม 🌟";
  if (pct >= 70) return "ดีมาก 🎉";
  if (pct >= 60) return "ดี 👍";
  if (pct >= 50) return "ผ่าน ✅";
  return "ต้องปรับปรุง 📖";
}

// ═══════════════════════════════════════
// LocalStorage Persistence
// ═══════════════════════════════════════

const WORKSHEETS_KEY = "teacherhub_worksheets_v1";

export function saveWorksheet(ws: WorksheetData): void {
  try {
    const all = getAllWorksheets();
    const idx = all.findIndex((w) => w.id === ws.id);
    if (idx >= 0) all[idx] = ws;
    else all.unshift(ws);
    localStorage.setItem(WORKSHEETS_KEY, JSON.stringify(all));
  } catch { /* quota or SSR */ }
}

export function getAllWorksheets(): WorksheetData[] {
  try {
    const raw = localStorage.getItem(WORKSHEETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getWorksheet(id: string): WorksheetData | null {
  return getAllWorksheets().find((w) => w.id === id) ?? null;
}

export function deleteWorksheet(id: string): void {
  try {
    const all = getAllWorksheets().filter((w) => w.id !== id);
    localStorage.setItem(WORKSHEETS_KEY, JSON.stringify(all));
  } catch { /* ignore */ }
}

// ═══════════════════════════════════════
// Quiz Attempt Persistence
// ═══════════════════════════════════════

const ATTEMPTS_KEY = "teacherhub_quiz_attempts_v1";

export function saveAttempt(attempt: QuizAttempt): void {
  try {
    const all = getAllAttempts();
    all.unshift(attempt);
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(all));
  } catch { /* ignore */ }
}

export function getAllAttempts(): QuizAttempt[] {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getAttemptsForWorksheet(worksheetId: string): QuizAttempt[] {
  return getAllAttempts().filter((a) => a.worksheetId === worksheetId);
}

// ═══════════════════════════════════════
// Auto-Grading Engine
// ═══════════════════════════════════════

export function gradeQuiz(ws: WorksheetData, answers: Record<number, string>): QuizResult {
  let score = 0;
  const details = ws.questions.map((q, idx) => {
    const studentAnswer = answers[idx] ?? "-";
    const isCorrect = studentAnswer === q.correctAnswer;
    if (isCorrect) score++;
    return {
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      studentAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const earnedPoints = score * ws.pointPerQuestion;
  const percentage = ws.totalQuestions > 0 ? Math.round((score / ws.totalQuestions) * 100) : 0;

  return {
    score,
    totalQuestions: ws.totalQuestions,
    totalPoints: ws.totalPoints,
    earnedPoints,
    percentage,
    grade: gradeFromPercent(percentage),
    details,
    tabSwitches: 0,
    flaggedSuspicious: false,
  };
}

// ═══════════════════════════════════════
// Helper ทำความสะอาดตัวเลือก (ตัด ก. ข. ค. ง. นำหน้าออก ป้องกัน ก. ก.)
// ═══════════════════════════════════════

export function cleanChoiceText(text: string): string {
  if (!text || typeof text !== "string") return "";
  let res = text.trim();
  const pattern = /^(\([ก-งA-Da-d1-4]\)|\[[ก-งA-Da-d1-4]\]|[ก-งA-Da-d1-4][\.\)\:\-\]])\s*/;
  while (pattern.test(res)) {
    res = res.replace(pattern, "").trim();
  }
  return res;
}

// ═══════════════════════════════════════
// Pedagogical Quality Gate (ตรวจสอบคุณภาพทางวิชาการและดักจับการหลอน)
// ═══════════════════════════════════════

export interface QualityValidationResult {
  isValid: boolean;
  reason?: string;
  defects: string[];
}

export function validateWorksheetQuestions(
  questions: WorksheetQuestion[],
  _subject?: string
): QualityValidationResult {
  const defects: string[] = [];
  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    return { isValid: false, reason: "ไม่มีคำถามในชุดข้อสอบ", defects: ["NO_QUESTIONS"] };
  }

  const HALLUCINATED_THAI_TERMS = [
    "แม่กอ", "แม่กส", "แม่กร", "แม่กข", "ตัวแปรสะกด", "คิด์", "คิดิ", "เคิด",
    "ตัวสะกดกฎหมาย", "ตัวสะกด ข์", "ตัวสะกดเชี่ยวชาญ", "ขออ่าจากพ", "แจกพัด",
    "เพอช", "สลักอักษร", "คำแปลกปลอม", "ในกลุ่มสาระ", "ข้อความที่ไม่เกี่ยวข้อง",
    "ไม่มีกฎเกณฑ์หรือแบบแผน", "ข้อมูลสมมติที่ใช้เพื่อความบันเทิง",
    "ไม่มีองค์ประกอบที่สามารถจำแนก", "แตกต่างจากสิ่งที่พบเห็นในชีวิตจริง"
  ];

  let badQuestionsCount = 0;

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    if (!Array.isArray(q.choices) || q.choices.length !== 4) {
      defects.push(`ข้อ ${idx + 1}: จำนวนตัวเลือกไม่เท่ากับ 4`);
      badQuestionsCount++;
      continue;
    }

    const uniqueChoices = new Set(q.choices.map((c) => String(c || "").trim()));
    if (uniqueChoices.size < 4) {
      defects.push(`ข้อ ${idx + 1}: มีตัวเลือกซ้ำกัน`);
      badQuestionsCount++;
      continue;
    }

    const hasSingleLetterChoices = q.choices.some((c) => {
      const trimmed = String(c || "").trim();
      return ["ก", "ข", "ค", "ง", "A", "B", "C", "D", "a", "b", "c", "d"].includes(trimmed);
    });
    if (hasSingleLetterChoices) {
      defects.push(`ข้อ ${idx + 1}: ตัวเลือกเป็นตัวอักษรโดด ก/ข/ค/ง แทนที่จะเป็นเนื้อหา`);
      badQuestionsCount++;
      continue;
    }

    const hasPlaceholder = q.choices.some((c) => {
      const trimmed = String(c || "").trim();
      return trimmed.includes("ตัวเลือกอื่น") || trimmed.includes("ตัวเลือกที่");
    });
    if (hasPlaceholder) {
      defects.push(`ข้อ ${idx + 1}: มีตัวเลือก placeholder`);
      badQuestionsCount++;
      continue;
    }

    const allText = `${q.questionText} ${q.choices.join(" ")} ${q.explanation || ""}`;
    let foundBadTerm = false;
    for (const term of HALLUCINATED_THAI_TERMS) {
      if (allText.includes(term)) {
        defects.push(`ข้อ ${idx + 1}: พบคำศัพท์หลอนทางไวยากรณ์ "${term}"`);
        foundBadTerm = true;
        break;
      }
    }
    if (foundBadTerm) {
      badQuestionsCount++;
      continue;
    }
  }

  const failureRate = badQuestionsCount / questions.length;
  if (badQuestionsCount > 0 && failureRate >= 0.2) {
    return {
      isValid: false,
      reason: `พบข้อบกพร่องทางวิชาการ ${badQuestionsCount} ข้อ (${Math.round(failureRate * 100)}%)`,
      defects,
    };
  }

  return { isValid: true, defects };
}

// ═══════════════════════════════════════
// AI Prompt Builder for Exam Generation
// ═══════════════════════════════════════

export function buildWorksheetSystemPrompt(): string {
  return `คุณคือศึกษานิเทศก์และผู้เชี่ยวชาญระดับชาติ ด้านการออกข้อสอบวัดผลสัมฤทธิ์ทางการเรียน ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง 2560) ระดับชาติ

ภารกิจ: ออกข้อสอบปรนัย 4 ตัวเลือก (ก, ข, ค, ง) ที่มีคุณภาพทางวิชาการสูง ตรงหลักสูตร เหมาะสมกับระดับชั้นของผู้เรียน และเป็นข้อสอบจริง 100%

กฎเหล็กมาตรฐานข้อสอบหลักสูตรแกนกลาง (ต้องปฏิบัติตามอย่างเคร่งครัด):
1. **ห้ามใส่ ก., ข., ค., ง. หรือตัวเลข 1, 2, 3, 4 หน้าข้อความใน choices เด็ดขาด!** ให้ใส่เฉพาะเนื้อหาคำตอบล้วนๆ เช่น ["120 ตารางเซนติเมตร", "46 ตารางเซนติเมตร", "60 ตารางเซนติเมตร", "240 ตารางเซนติเมตร"] เพราะระบบจะแสดง ก. ข. ค. ง. ให้เอง
2. **ห้ามใช้คำศัพท์ที่แปลเพี้ยนหรือข้อความนามธรรมบอทหลอกๆ เด็ดขาด**:
   - ห้ามมีคำว่า "ในกลุ่มสาระ...", "ข้อความที่ไม่เกี่ยวข้อง...", "ไม่มีกฎเกณฑ์หรือแบบแผน", "ข้อมูลสมมติเพื่อความบันเทิง", "ตัวเลือกที่...", "ตัวเลือกอื่น" เด็ดขาด
   - ทุกตัวเลือกต้องเป็นตัวเลือกที่สมเหตุสมผล น่าเชื่อถือ และเกี่ยวข้องกับเนื้อหาวิชานั้นจริง
3. **มาตรฐานเฉพาะกลุ่มสาระ:**
   - **คณิตศาสตร์ (Mathematics):**
     * ต้องเป็นโจทย์ตัวเลข โจทย์คำนวณ หรือโจทย์ปัญหาสถานการณ์จริงที่มีตัวเลขชัดเจน มีสูตร มีวิธีคิด เช่น การหาพื้นที่, เส้นรอบรูป, ปริมาตร, มุม, เศษส่วน, ร้อยละ, สมการ, การบวกลบคูณหารระคน
     * ห้ามออกคำถามเชิงปรัชญาหรือความหมายทั่วไปเด็ดขาด เช่น ห้ามถาม "ข้อใดอธิบายความหมายของเรขาคณิต" แต่ต้องถามว่า "รูปสี่เหลี่ยมผืนผ้ากว้าง 8 ซม. ยาว 15 ซม. มีพื้นที่กี่ ตร.ซม.?"
   - **วิทยาศาสตร์ (Science):**
     * ถามเกี่ยวกับข้อเท็จจริงทางวิทยาศาสตร์ การทดลอง ตัวแปรต้น ตัวแปรตาม ตัวแปรควบคุม ปรากฏการณ์ธรรมชาติ สิ่งมีชีวิต สสารและพลังงาน ระบบสุริยะ
   - **ภาษาไทย (Thai):**
     * มาตราตัวสะกด, ไตรยางศ์, การผันวรรณยุกต์, คำควบกล้ำ, คำสมาส-สนธิ, ชนิดของคำ, สำนวนไทย, การอ่านจับใจความ
   - **ภาษาต่างประเทศ (English):**
     * ตัวเลือกและคำถามต้องใช้ภาษาอังกฤษถูกต้องตามไวยากรณ์ (Grammar) คำศัพท์ (Vocabulary) บทสนทนาในชีวิตประจำวัน (Dialogue)
   - **สังคมศึกษา / สุขศึกษา / ศิลปะ / การงานอาชีพ:**
     * เนื้อหาตรงตามตัวชี้วัดหลักสูตรแกนกลาง มีคุณค่าต่อการเรียนรู้และการนำไปใช้จริง
4. **ตัวเลือกทั้ง 4 ข้อต้องแตกต่างกัน 100%** ห้ามมีตัวเลือกซ้ำกัน
5. **กระจายเฉลย:** กระจายคำตอบ ก, ข, ค, ง ให้สมดุลทั่วทั้งชุดข้อสอบ ไม่กระจุกที่ข้อใดข้อหนึ่ง
6. **คำอธิบายเฉลย (Explanation):** ต้องแสดงวิธีคิด ขั้นตอนการคำนวณ หรือเหตุผลทางวิชาการที่ชัดเจน
7. **การรองรับรูปภาพและแผนภาพประกอบ (Images & Vector SVG):**
   - หากโจทย์เป็นเรื่องเรขาคณิต (เช่น รูปสามเหลี่ยม, สี่เหลี่ยม, วงกลม, มุม, ทรงกลม, ปริมาตร) หรือกราฟพิกัด สามารถสร้างโค้ดเวกเตอร์ SVG ที่ถูกต้องและสะอาดใส่ในฟิลด์ "svgContent" ได้ (เช่น &lt;svg viewBox=\"0 0 160 100\" xmlns=\"http://www.w3.org/2000/svg\"&gt;...&lt;/svg&gt;)
   - หากโจทย์เป็นเรื่องวิทยาศาสตร์หรือวิชาอื่นที่ควรมีภาพประกอบ (เช่น โครงสร้างเซลล์, วงจรไฟฟ้า, อวัยวะ, โซ่อาหาร, ทิศทางแสง) ให้ใส่ "suggestsImage": true และใส่ "imagePrompt": "คำอธิบายภาพภาษาอังกฤษสั้นๆ เช่น diagram of a flowering plant anatomy labeled" เพื่อให้คุณครูกดสร้างภาพด้วย AI ได้ในคลิกเดียว

ตอบกลับเป็น JSON Object เท่านั้น ห้ามใส่ markdown block หรือข้อความนอก JSON โครงสร้างตัวอย่าง:
{
  "title": "แบบทดสอบวัดผลการเรียนรู้ เรื่อง เรขาคณิตและการวัด (ป.6)",
  "questions": [
    {
      "questionNumber": 1,
      "questionText": "จากรูปเรขาคณิตต่อไปนี้ พื้นที่ของรูปสามเหลี่ยมมุมฉากมีค่าเท่ากับกี่ตารางเซนติเมตร?",
      "svgContent": "<svg viewBox=\"0 0 160 100\" xmlns=\"http://www.w3.org/2000/svg\" class=\"w-full max-w-[200px] h-auto mx-auto\"><polygon points=\"20,80 140,80 20,20\" fill=\"#e0e7ff\" stroke=\"#4338ca\" stroke-width=\"2\"/><rect x=\"20\" y=\"68\" width=\"12\" height=\"12\" fill=\"none\" stroke=\"#4338ca\" stroke-width=\"1.5\"/><text x=\"75\" y=\"95\" font-size=\"12\" fill=\"#1e1b4b\" text-anchor=\"middle\">12 ซม.</text><text x=\"10\" y=\"55\" font-size=\"12\" fill=\"#1e1b4b\" text-anchor=\"middle\">6 ซม.</text></svg>",
      "choices": ["36 ตารางเซนติเมตร", "72 ตารางเซนติเมตร", "18 ตารางเซนติเมตร", "48 ตารางเซนติเมตร"],
      "correctAnswer": "ก",
      "explanation": "พื้นที่รูปสามเหลี่ยม = 1/2 × ฐาน × สูง = 1/2 × 12 × 6 = 36 ตารางเซนติเมตร"
    },
    {
      "questionNumber": 2,
      "questionText": "รูปสี่เหลี่ยมผืนผ้ามีความกว้าง 8 เซนติเมตร และความยาว 15 เซนติเมตร จะมีพื้นที่กี่ตารางเซนติเมตร?",
      "choices": ["120 ตารางเซนติเมตร", "46 ตารางเซนติเมตร", "60 ตารางเซนติเมตร", "240 ตารางเซนติเมตร"],
      "correctAnswer": "ข",
      "explanation": "สูตรพื้นที่รูปสี่เหลี่ยมผืนผ้า = กว้าง × ยาว = 8 × 15 = 120 ตารางเซนติเมตร"
    },
    {
      "questionNumber": 3,
      "questionText": "วงกลมที่มีรัศมียาว 7 เซนติเมตร จะมีความยาวของเส้นรอบวงประมาณกี่เซนติเมตร? (กำหนดให้ π ≈ 22/7)",
      "choices": ["22 เซนติเมตร", "33 เซนติเมตร", "44 เซนติเมตร", "154 เซนติเมตร"],
      "correctAnswer": "ค",
      "explanation": "สูตรความยาวเส้นรอบวง = 2πr = 2 × (22/7) × 7 = 44 เซนติเมตร"
    },
    {
      "questionNumber": 4,
      "questionText": "กล่องทรงสี่เหลี่ยมมุมฉาก มีขนาดกว้าง 5 เซนติเมตร ยาว 12 เซนติเมตร และสูง 4 เซนติเมตร มีปริมาตรกี่ลูกบาศก์เซนติเมตร?",
      "choices": ["60 ลูกบาศก์เซนติเมตร", "120 ลูกบาศก์เซนติเมตร", "200 ลูกบาศก์เซนติเมตร", "240 ลูกบาศก์เซนติเมตร"],
      "correctAnswer": "ง",
      "explanation": "สูตรปริมาตรทรงสี่เหลี่ยมมุมฉาก = กว้าง × ยาว × สูง = 5 × 12 × 4 = 240 ลูกบาศก์เซนติเมตร"
    }
  ]
}`;
}

export function buildWorksheetUserPrompt(input: GeneratorFormInput): string {
  const subjectName = getSubjectName(input.subject) || input.subject;
  const levelLabel = getLevelLabel(input.level);
  const gradeDisplay = formatGradeDisplay(input.level, input.grade);
  const stdName = input.standardCode
    ? CURRICULUM_SUBJECTS[input.subject]?.standards?.[input.standardCode] ?? input.standardCode
    : "";

  const diff = input.difficulty || "medium";
  let diffInstruction = "";
  if (diff === "easy") {
    diffInstruction = "ระดับความยาก: ง่าย (ระดับพื้นฐาน / Bloom's 1-2: จำ-เข้าใจ) ออกคำถามตรงไปตรงมา การคำนวณ 1 ขั้นตอน ตัวเลขเข้าใจง่าย ตัวลวงไม่ซับซ้อน เหมาะสำหรับวัดผลพื้นฐาน";
  } else if (diff === "hard") {
    diffInstruction = "ระดับความยาก: ท้าทาย (ระดับวิเคราะห์ / Bloom's 4-5: วิเคราะห์-สังเคราะห์-ประเมินค่า) ออกโจทย์ปัญหาประยุกต์เชิงลึก ต้องวิเคราะห์เชื่อมโยงหลายขั้นตอน มีข้อมูลสถานการณ์ซับซ้อน คล้ายข้อสอบแข่งขัน/คัดเลือก";
  } else {
    diffInstruction = "ระดับความยาก: ปานกลาง (มาตรฐานหลักสูตรแกนกลาง / Bloom's 2-3: เข้าใจ-ประยุกต์ใช้) มีโจทย์สถานการณ์และการคิด 1-2 ขั้นตอน ตัวเลือกตัวลวงสมเหตุสมผลตามเกณฑ์มาตรฐาน";
  }

  let cognitiveGuideline = "";
  if (input.level === "kindergarten") {
    cognitiveGuideline = `\nเกณฑ์ความเหมาะสมสำหรับระดับอนุบาล (${gradeDisplay}):
- ผู้เรียนอายุ 3-6 ปี
- โจทย์สั้นกระชับ ชัดเจน ใช้ภาษาพูดธรรมชาติที่เด็กเข้าใจง่าย
- เน้นภาพจำ สีสัน รูปทรง สิ่งมีชีวิต สัตว์ ผลไม้ กิจวัตรประจำวัน หรือการนับจำนวน 1-10
- ห้ามใช้สูตรคณิตศาสตร์หรือศัพท์วิชาการเชิงนามธรรมเด็ดขาด`;
  } else if (input.level === "primary") {
    const gNum = parseInt(input.grade, 10) || 1;
    if (gNum <= 3) {
      cognitiveGuideline = `\nเกณฑ์ความเหมาะสมสำหรับระดับประถมต้น (ป.1 - ป.3):
- ผู้เรียนอายุ 7-9 ปี
- ภาษาไทย: คำศัพท์พื้นฐาน สระเดี่ยว สระประสม ตัวสะกดตรงตามมาตรา
- คณิตศาสตร์: บวกลบไม่เกิน 1,000 หรือคูณหารตัวเลข 1 หลัก โจทย์ปัญหา 1 ขั้นตอนในชีวิตประจำวัน
- ตัวเลือกสั้น ชัดเจน ไม่ใช้ประโยคที่กำกวม`;
    } else {
      cognitiveGuideline = `\nเกณฑ์ความเหมาะสมสำหรับระดับประถมปลาย (ป.4 - ป.6):
- ผู้เรียนอายุ 10-12 ปี
- คณิตศาสตร์: เศษส่วน ทศนิยม ร้อยละ บัญญัติไตรยางศ์ รูปเรขาคณิต 2 มิติ/3 มิติ พื้นที่ เส้นรอบรูป ปริมาตร แผนภูมิ สถิติเบื้องต้น
- วิทยาศาสตร์: ระบบในร่างกาย พลังงาน วงจรไฟฟ้า สิ่งแวดล้อม ตัวแปรต้น ตัวแปรตาม ตัวแปรควบคุม
- ภาษาไทย: ตัวสะกดไม่ตรงมาตรา คำควบกล้ำ ไตรยางศ์ วรรณยุกต์ สำนวนไทย การจับใจความ`;
    }
  } else if (input.level === "secondary") {
    const gNum = parseInt(input.grade, 10) || 1;
    if (gNum <= 3) {
      cognitiveGuideline = `\nเกณฑ์ความเหมาะสมสำหรับระดับมัธยมศึกษาตอนต้น (ม.1 - ม.3):
- ผู้เรียนอายุ 13-15 ปี
- คณิตศาสตร์: พีชคณิต สมการเชิงเส้น อสมการ ทฤษฎีบทพีทาโกรัส พหุนาม พื้นที่ผิว ปริมาตร ความน่าจะเป็น สถิติ
- วิทยาศาสตร์: ตารางธาตุ แรงและการเคลื่อนที่ แสง คลื่น ระบบนิเวศ พันธุศาสตร์ ปฏิกิริยาเคมี
- เน้นการคิดวิเคราะห์และแก้โจทย์ปัญหาเชิงตรรกะ`;
    } else {
      cognitiveGuideline = `\nเกณฑ์ความเหมาะสมสำหรับระดับมัธยมศึกษาตอนปลาย (ม.4 - ม.6):
- ผู้เรียนอายุ 16-18 ปี
- คณิตศาสตร์: แคลคูลัส ฟังก์ชัน ตรีโกณมิติ เวกเตอร์ เมทริกซ์ จำนวนเชิงซ้อน ลำดับและอนุกรม สถิติขั้นสูง
- วิทยาศาสตร์: ฟิสิกส์ เคมี ชีววิทยา ดาราศาสตร์ เชิงลึก
- มาตรฐานข้อสอบเทียบเคียง A-Level / TGAT / TPAT เน้น Higher-Order Thinking Skills`;
    }
  }

  let prompt = `จงออกข้อสอบปรนัย 4 ตัวเลือก (ก, ข, ค, ง) จำนวน ${input.questionCount} ข้อ`;
  prompt += `\n- กลุ่มสาระการเรียนรู้: ${subjectName}`;
  prompt += `\n- ระดับชั้น: ${levelLabel} (${gradeDisplay})`;
  prompt += `\n- ${diffInstruction}`;
  if (stdName) prompt += `\n- รหัสตัวชี้วัดหลักสูตรแกนกลาง: ${stdName}`;
  prompt += `\n- หัวข้อ/เนื้อหาที่ต้องวัดผล: "${input.topic}"`;

  if (cognitiveGuideline) {
    prompt += `\n${cognitiveGuideline}`;
  }

  if (input.customPrompt) {
    prompt += `\n- ข้อกำหนดเฉพาะเพิ่มเติม: "${input.customPrompt}"`;
  }

  if (input.referenceMaterial && input.referenceMaterial.trim()) {
    prompt += `\n\n══════════════════════════════════════════════
📌 แหล่งข้อมูลอ้างอิงหลัก (ชีตสรุป / สไลด์ / บทเรียนที่สอน - GROUND TRUTH 100%):
${input.referenceFileName ? `[ชื่อไฟล์: ${input.referenceFileName}]\n` : ""}"""
${input.referenceMaterial.trim()}
"""
══════════════════════════════════════════════
⚠️ กฎเหล็กการออกข้อสอบจากเอกสารอ้างอิง (STRICT GROUNDING & ZERO HALLUCINATION):
1. **อ้างอิงเอกสารนี้ 100%:** ต้องออกข้อสอบโดยใช้ข้อมูล ข้อเท็จจริง ตัวเลข กฎ นิยาม คำศัพท์ และสูตรจากเอกสารอ้างอิงข้างต้นเป็นหลัก
2. **ห้ามแต่งข้อมูลขัดแย้ง (Zero Hallucination):** ห้ามสร้างคำถามหรือคำตอบที่ขัดแย้งกับชีตสรุปที่ครูให้มาเด็ดขาด
3. **ตรวจสอบได้:** คำตอบและเหตุผลเฉลยทุกข้อ ต้องสามารถชี้แจงอ้างอิงกลับไปยังเอกสารสรุปนี้ได้อย่างชัดเจน`;
  }

  prompt += `\n\nข้อเน้นย้ำคุณภาพ:
1. ห้ามใส่ ก., ข., ค., ง. หน้าข้อความในอาร์เรย์ choices เด็ดขาด
2. ใช้ภาษาไทยธรรมชาติ สำนวนทางการสำหรับครูไทย ห้ามแปลคำศัพท์มั่ว เช่น ห้ามใช้ "ตัวแปรสะกด"
3. ตัวเลือกต้องแตกต่างกันทั้ง 4 ตัวเลือก ห้ามซ้ำ
4. ออกข้อสอบครบตามจำนวน ${input.questionCount} ข้อ พร้อมเฉลยและเหตุผลประกอบ
5. ระดับความยากง่ายต้องสอดคล้องกับระดับชั้น (${gradeDisplay}) และระดับความยาก (${diff}) อย่างเคร่งครัด
6. ตอบกลับเป็น JSON Object เท่านั้น`;

  return prompt;
}
