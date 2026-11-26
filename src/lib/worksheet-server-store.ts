// 📌 หน้าที่: Server-Side Storage สำหรับจัดเก็บข้อสอบและผลสอบนักเรียน
// รองรับ: การเข้าถึงข้ามอุปกรณ์ (ครูสร้างบนคอมพิวเตอร์ นักเรียนสอบบนมือถือ)
// ปลอดภัย: ซ่อนเฉลยจากนักเรียนจนกว่าจะกดยื่นคำตอบ (Cheat-Proof)

import fs from "fs";
import path from "path";
import { type WorksheetData, type QuizAttempt, type QuizResult, gradeFromPercent, cleanChoiceText } from "./worksheet-engine";

// โฟลเดอร์เก็บข้อมูลเซิร์ฟเวอร์
const DATA_DIR = path.join(process.cwd(), ".data");
const WORKSHEETS_FILE = path.join(DATA_DIR, "worksheets.json");
const ATTEMPTS_FILE = path.join(DATA_DIR, "quiz_attempts.json");

interface GlobalWorksheetMemory {
  worksheets: Map<string, WorksheetData>;
  attempts: QuizAttempt[];
  initialized: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __worksheetServerMemory_v1: GlobalWorksheetMemory | undefined;
}

function getMemory(): GlobalWorksheetMemory {
  if (!globalThis.__worksheetServerMemory_v1) {
    globalThis.__worksheetServerMemory_v1 = {
      worksheets: new Map<string, WorksheetData>(),
      attempts: [],
      initialized: false,
    };
  }
  return globalThis.__worksheetServerMemory_v1;
}

/**
 * กรองโค้ดอันตราย (XSS Sanitization) ออกจาก SVG ก่อนบันทึกหรือแสดงผล
 */
export function sanitizeWorksheetSvg(rawSvg?: string): string | undefined {
  if (!rawSvg || typeof rawSvg !== "string") return undefined;
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|foreignObject)[\s\S]*?>[\s\S]*?<\/\1>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "");
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch { /* ignore */ }
  }
}

function loadFromDisk() {
  const mem = getMemory();
  if (mem.initialized) return;
  ensureDir();

  try {
    if (fs.existsSync(WORKSHEETS_FILE)) {
      const raw = fs.readFileSync(WORKSHEETS_FILE, "utf-8");
      const list: WorksheetData[] = JSON.parse(raw);
      list.forEach((w) => mem.worksheets.set(w.id, w));
    }
  } catch (err) {
    console.error("Failed to load worksheets from disk:", err);
  }

  try {
    if (fs.existsSync(ATTEMPTS_FILE)) {
      const raw = fs.readFileSync(ATTEMPTS_FILE, "utf-8");
      mem.attempts = JSON.parse(raw);
    }
  } catch (err) {
    console.error("Failed to load attempts from disk:", err);
  }

  mem.initialized = true;
}

function saveToDiskWorksheets() {
  const mem = getMemory();
  ensureDir();
  try {
    const list = Array.from(mem.worksheets.values());
    fs.writeFileSync(WORKSHEETS_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write worksheets to disk:", err);
  }
}

function saveToDiskAttempts() {
  const mem = getMemory();
  ensureDir();
  try {
    fs.writeFileSync(ATTEMPTS_FILE, JSON.stringify(mem.attempts, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write attempts to disk:", err);
  }
}

/**
 * บันทึกข้อสอบลงเซิร์ฟเวอร์ (พร้อมทำความสะอาด SVG ป้องกัน Stored XSS)
 */
export function serverSaveWorksheet(ws: WorksheetData): void {
  loadFromDisk();
  const mem = getMemory();
  const sanitized: WorksheetData = {
    ...ws,
    questions: Array.isArray(ws.questions)
      ? ws.questions.map((q) => ({
          ...q,
          svgContent: sanitizeWorksheetSvg(q.svgContent),
        }))
      : [],
  };
  mem.worksheets.set(sanitized.id, sanitized);
  saveToDiskWorksheets();
}

/**
 * ดึงข้อมูลข้อสอบทั้งหมด (สำหรับครู)
 */
export function serverGetAllWorksheets(): WorksheetData[] {
  loadFromDisk();
  const mem = getMemory();
  return Array.from(mem.worksheets.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * ดึงข้อสอบตาม ID (ฉบับเต็ม รวมเฉลย สำหรับครู)
 */
export function serverGetWorksheetFull(id: string): WorksheetData | null {
  loadFromDisk();
  const mem = getMemory();
  return mem.worksheets.get(id) ?? null;
}

/**
 * ดึงข้อสอบสำหรับนักเรียน (Sanitized - ตัด correctAnswer และ explanation ออกเพื่อกันโกง)
 */
export function serverGetWorksheetForStudent(id: string): any | null {
  loadFromDisk();
  const mem = getMemory();
  const ws = mem.worksheets.get(id);
  if (!ws) return null;

  return {
    id: ws.id,
    title: ws.title,
    subject: ws.subject,
    level: ws.level,
    grade: ws.grade,
    standardCode: ws.standardCode,
    totalQuestions: ws.totalQuestions,
    pointPerQuestion: ws.pointPerQuestion,
    totalPoints: ws.totalPoints,
    timerMinutes: ws.timerMinutes ?? 0,
    questions: ws.questions.map((q) => ({
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      choices: q.choices.map((c) => cleanChoiceText(c)),
      svgContent: sanitizeWorksheetSvg(q.svgContent),
      imageUrl: q.imageUrl,
      imageAlign: q.imageAlign,
    })),
  };
}

/**
 * ลบข้อสอบออกจากเซิร์ฟเวอร์
 */
export function serverDeleteWorksheet(id: string): boolean {
  loadFromDisk();
  const mem = getMemory();
  const deleted = mem.worksheets.delete(id);
  if (deleted) {
    saveToDiskWorksheets();
  }
  return deleted;
}

/**
 * ตรวจข้อสอบฝั่งเซิร์ฟเวอร์และบันทึกคะแนน
 */
export function serverGradeAndSaveAttempt(
  worksheetId: string,
  submission: {
    studentName: string;
    studentId: string;
    roomNo: string;
    answers: Record<number, string>;
    tabSwitches: number;
    timeTakenSeconds?: number;
  }
): QuizResult | null {
  loadFromDisk();
  const mem = getMemory();
  const ws = mem.worksheets.get(worksheetId);
  if (!ws) return null;

  let score = 0;
  const details = ws.questions.map((q, idx) => {
    const studentAnswer = submission.answers[idx] ?? "-";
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
  const flaggedSuspicious = submission.tabSwitches >= 3;

  const result: QuizResult = {
    score,
    totalQuestions: ws.totalQuestions,
    totalPoints: ws.totalPoints,
    earnedPoints,
    percentage,
    grade: gradeFromPercent(percentage),
    details,
    tabSwitches: submission.tabSwitches,
    flaggedSuspicious,
  };

  const attemptRecord: QuizAttempt = {
    worksheetId,
    studentName: submission.studentName.trim(),
    studentId: submission.studentId.trim(),
    roomNo: submission.roomNo.trim(),
    answers: submission.answers,
    tabSwitches: submission.tabSwitches,
    flaggedSuspicious,
    score,
    totalQuestions: ws.totalQuestions,
    submittedAt: new Date().toISOString(),
    timeTakenSeconds: submission.timeTakenSeconds,
  };

  mem.attempts.unshift(attemptRecord);
  saveToDiskAttempts();

  return result;
}

/**
 * ดึงผลการสอบทั้งหมดของใบงานนี้
 */
export function serverGetAttempts(worksheetId: string): QuizAttempt[] {
  loadFromDisk();
  const mem = getMemory();
  return mem.attempts.filter((a) => a.worksheetId === worksheetId);
}
