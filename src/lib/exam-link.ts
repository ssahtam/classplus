// 📌 หน้าที่: เชื่อมข้อมูลชุดข้อสอบระหว่าง "สร้างกระดาษคำตอบ" (Answer Sheet Studio) กับ "สแกนตรวจข้อสอบ" (OMR Exam Grading)
// รองรับการซิงก์ข้ามอุปกรณ์ผ่าน /api/exam-link (สร้างกระดาษคำตอบบน PC แล้วใช้มือถือสแกนตรวจได้ทันที)
// พร้อมฝังรหัสเฉลยแบบเข้ารหัสย่อใน QR Code เป็น Fallback กรณีออฟไลน์

export interface LinkedExamConfig {
  examId: string; // รหัสชุดข้อสอบ เช่น EX-7K3P9
  title: string;
  subjectName: string;
  classroomName: string;
  schoolName: string;
  questionCount: number;
  choiceCount: number;
  choiceStyle: "thai" | "english";
  answerKey: number[]; // 0-based, -1 = ยังไม่กำหนด
  updatedAt: string;
}

const STORAGE_KEY = "classplus_linked_exams_v1";
const ACTIVE_KEY = "classplus_active_exam_id_v1";
const QR_PREFIX = "CPX1";

export function generateExamId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let body = "";
  for (let i = 0; i < 5; i++) body += chars.charAt(Math.floor(Math.random() * chars.length));
  return `EX-${body}`;
}

export function getLinkedExams(): Record<string, LinkedExamConfig> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getLinkedExam(examId: string | null | undefined): LinkedExamConfig | null {
  if (!examId) return null;
  return getLinkedExams()[examId] || null;
}

export function saveLinkedExam(config: LinkedExamConfig, skipRemoteSync = false): void {
  if (typeof window === "undefined") return;
  try {
    const all = getLinkedExams();
    const updated: LinkedExamConfig = { ...config, updatedAt: new Date().toISOString() };
    all[config.examId] = updated;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    localStorage.setItem(ACTIVE_KEY, config.examId);

    if (!skipRemoteSync && typeof fetch === "function") {
      fetch("/api/exam-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: updated }),
      }).catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

export async function fetchLinkedExamFromServer(
  examId?: string | null
): Promise<LinkedExamConfig | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return examId ? getLinkedExam(examId) : getActiveLinkedExam();
  }
  try {
    const query = examId ? `?examId=${encodeURIComponent(examId)}` : "";
    const res = await fetch(`/api/exam-link${query}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const remoteCfg = (data?.config || data?.latestConfig) as LinkedExamConfig | undefined;
      if (remoteCfg && remoteCfg.examId) {
        saveLinkedExam(remoteCfg, true);
        return remoteCfg;
      }
    }
  } catch {
    /* fallback to local */
  }
  return examId ? getLinkedExam(examId) : getActiveLinkedExam();
}

export function getActiveExamId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function getActiveLinkedExam(): LinkedExamConfig | null {
  return getLinkedExam(getActiveExamId());
}

function encodeAnswerKeyToken(examId: string, answerKey?: number[]): string {
  if (!Array.isArray(answerKey) || answerKey.length === 0) return "";
  const seed = examId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return answerKey
    .map((val, idx) => {
      const cleanVal = val >= 0 && val <= 7 ? val : 0;
      const masked = (cleanVal + ((seed + idx * 3) % 8)) % 8;
      return masked.toString(8);
    })
    .join("");
}

function decodeAnswerKeyToken(examId: string, token?: string): number[] | null {
  if (!token || !/^[0-7]+$/.test(token)) return null;
  const seed = examId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return token.split("").map((ch, idx) => {
    const masked = parseInt(ch, 8);
    return (masked - ((seed + idx * 3) % 8) + 8) % 8;
  });
}

/**
 * ข้อความที่ฝังใน QR บนกระดาษคำตอบ: CPX1|EX-XXXXX|จำนวนข้อ|จำนวนตัวเลือก|รหัสเฉลยเข้ารหัส
 */
export function buildExamQrText(
  config: Pick<LinkedExamConfig, "examId" | "questionCount" | "choiceCount"> & {
    answerKey?: number[];
  }
): string {
  const token = encodeAnswerKeyToken(config.examId, config.answerKey);
  return token
    ? `${QR_PREFIX}|${config.examId}|${config.questionCount}|${config.choiceCount}|${token}`
    : `${QR_PREFIX}|${config.examId}|${config.questionCount}|${config.choiceCount}`;
}

export function parseExamQrText(
  text: string
): {
  examId: string;
  questionCount: number;
  choiceCount: number;
  decodedAnswerKey?: number[];
} | null {
  const parts = (text || "").trim().split("|");
  if (parts.length < 4 || parts[0] !== QR_PREFIX) return null;
  const questionCount = Number(parts[2]);
  const choiceCount = Number(parts[3]);
  if (!parts[1] || !Number.isFinite(questionCount) || !Number.isFinite(choiceCount)) return null;
  const decodedAnswerKey = parts[4]
    ? decodeAnswerKeyToken(parts[1], parts[4]) || undefined
    : undefined;
  return { examId: parts[1], questionCount, choiceCount, decodedAnswerKey };
}

/** อ่าน QR จาก canvas ด้วย BarcodeDetector (Chrome/Edge/Android) — คืน null หากเบราว์เซอร์ไม่รองรับ */
export async function detectExamQrFromCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Detector = (window as any).BarcodeDetector;
    const detector = new Detector({ formats: ["qr_code"] });
    const codes: Array<{ rawValue: string }> = await detector.detect(canvas);
    const hit = codes.find((c) => parseExamQrText(c.rawValue));
    return hit ? hit.rawValue : null;
  } catch {
    return null;
  }
}
