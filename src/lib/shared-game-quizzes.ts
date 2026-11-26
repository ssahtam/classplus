import { QuizSet, QuizQuestion as PuffyQuestion, DEFAULT_QUIZ_SETS } from "@/lib/puffyquiz/quizSets";

export const UNIFIED_QUIZ_STORAGE_KEY = "puffy_custom_quiz_sets_v1";
export const DELETED_SETS_STORAGE_KEY = "puffy_deleted_quiz_set_ids_v1";

/**
 * ดึงรายการ ID ชุดข้อสอบที่ผู้ใช้กดยืนยันลบออกไปแล้ว (รวมถึงชุดตัวอย่าง)
 */
export function getDeletedQuizSetIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_SETS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * ดึงชุดข้อสอบทั้งหมดที่ครูสร้างไว้ (รวมทั้งที่ AI เจนให้ 5 วิ และที่พิมพ์เอง)
 */
export function getUnifiedCustomQuizSets(): QuizSet[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(UNIFIED_QUIZ_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * บันทึกหรืออัปเดตชุดข้อสอบลงคลังกลาง
 */
export function saveUnifiedQuizSet(newSet: QuizSet): void {
  if (typeof window === "undefined") return;
  try {
    // นำออกจากรายการที่ถูกลบ (หากเคยถูกลบไว้)
    const deleted = getDeletedQuizSetIds();
    if (deleted.includes(newSet.id)) {
      const nextDeleted = deleted.filter((d) => d !== newSet.id);
      localStorage.setItem(DELETED_SETS_STORAGE_KEY, JSON.stringify(nextDeleted));
    }

    const current = getUnifiedCustomQuizSets();
    const existingIdx = current.findIndex((s) => s.id === newSet.id);
    let updated: QuizSet[];
    if (existingIdx >= 0) {
      updated = [...current];
      updated[existingIdx] = newSet;
    } else {
      updated = [newSet, ...current];
    }
    localStorage.setItem(UNIFIED_QUIZ_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    /* ignore storage quota */
  }
}

/**
 * ลบชุดข้อสอบออกจากคลังกลาง (รองรับทั้งชุดที่สร้างเองและชุดเริ่มต้น)
 */
export function deleteUnifiedQuizSet(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = getUnifiedCustomQuizSets();
    const updated = current.filter((s) => s.id !== id);
    localStorage.setItem(UNIFIED_QUIZ_STORAGE_KEY, JSON.stringify(updated));

    const deleted = getDeletedQuizSetIds();
    if (!deleted.includes(id)) {
      localStorage.setItem(DELETED_SETS_STORAGE_KEY, JSON.stringify([...deleted, id]));
    }
  } catch {
    /* ignore storage error */
  }
}

/**
 * คืนค่าชุดข้อสอบเริ่มต้นทั้งหมด
 */
export function restoreDefaultQuizSets(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(DELETED_SETS_STORAGE_KEY);
  } catch {}
}

/**
 * สร้างชุดคำถามว่างใหม่พร้อมคำถามเริ่มต้น 1 ข้อ เพื่อให้ครูเพิ่มโจทย์ล่วงหน้าได้
 */
export function createEmptyQuizSet(title = "ชุดคำถามใหม่ของฉัน", category = "ทั่วไป"): QuizSet {
  const newId = `quiz_custom_${Date.now()}`;
  return {
    id: newId,
    title,
    category,
    description: "ชุดคำถามที่คุณครูสร้างขึ้นเองสำหรับใช้สอนและเล่นเกมในห้องเรียน",
    avatarId: Math.floor(Math.random() * 8) + 1,
    questions: [
      {
        id: `q_${Date.now()}_1`,
        question: "พิมพ์โจทย์คำถามข้อที่ 1 ที่นี่...",
        options: ["ตัวเลือกที่ 1 (เฉลย)", "ตัวเลือกที่ 2", "ตัวเลือกที่ 3", "ตัวเลือกที่ 4"],
        correctIndex: 0,
        timeLimitSec: 15,
        explanation: "คำอธิบายเฉลยเพิ่มเติม",
      },
    ],
  };
}

/**
 * ดึงชุดข้อสอบทั้งหมด ทั้งที่สร้างเองและชุดตัวอย่างมาตรฐาน (ตัดชุดที่ครูลบออกไปแล้ว)
 */
export function getAllMergedQuizSets(): QuizSet[] {
  const custom = getUnifiedCustomQuizSets();
  const deleted = getDeletedQuizSetIds();
  const activeDefaults = DEFAULT_QUIZ_SETS.filter((d) => !deleted.includes(d.id));
  const activeCustom = custom.filter((c) => !deleted.includes(c.id));
  return [...activeCustom, ...activeDefaults];
}

/**
 * แปลง QuizSet (Live Quiz/AI) ให้เป็นคำถามสำหรับเกมแข่งรถ Thunder Racing
 */
export function convertQuizSetToRacingQuestions(quizSet: QuizSet): Array<{
  id: string;
  subject: "math" | "thai" | "science";
  subjectLabel: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}> {
  return quizSet.questions.map((q) => ({
    id: q.id,
    subject: "math", // default
    subjectLabel: quizSet.title,
    prompt: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
  }));
}

/**
 * แปลง QuizSet (Live Quiz/AI) ให้เป็น QuestionPack สำหรับเกมชักเย่อ
 */
export function convertQuizSetToTugPack(quizSet: QuizSet): {
  id: string;
  title: string;
  subtitle: string;
  accentColor: string;
  questions: Array<{
    id: string;
    question: string;
    choices: [string, string, string, string];
    correctIndex: number;
    explanation?: string;
  }>;
} {
  return {
    id: quizSet.id,
    title: quizSet.title,
    subtitle: quizSet.category || "ชุดข้อสอบสร้างเอง",
    accentColor: "#F59E0B",
    questions: quizSet.questions.map((q) => ({
      id: q.id,
      question: q.question,
      choices: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })),
  };
}
