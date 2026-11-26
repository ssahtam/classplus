/**
 * 🛡️ OMEGA CODE INTELLIGENCE — Security, Numerical Invariants & Concurrency Guards
 * Implements core engineering invariants:
 * - Invariant #1: Numerical Exactness, NaN/Infinity Immunity & GPA Clamping
 * - Invariant #3 & #17: Concurrency Serialization & Rate-Limited Action Gates
 * - Invariant #4 & #5: Untrusted Input Sanitization, Anti-XSS & Nickname Bounding
 * - Invariant #8: Bounded Resource & Memory Consumption Safety
 */

/**
 * 1. Numerical Exactness & Math Guards (Invariant #1)
 * Eliminates floating-point drift (e.g. 0.1 + 0.2 = 0.30000000000000004)
 * and guards against NaN / Infinity / negative zero.
 */
export function safeNumber(val: unknown, fallback = 0, min = -Infinity, max = Infinity): number {
  if (val === null || val === undefined) return fallback;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || Number.isNaN(num)) return fallback;
  return Math.min(max, Math.max(min, Object.is(num, -0) ? 0 : num));
}

export function safeDivision(numerator: number, denominator: number, fallback = 0): number {
  const safeNum = safeNumber(numerator, 0);
  const safeDenom = safeNumber(denominator, 0);
  if (safeDenom === 0) return fallback;
  const result = safeNum / safeDenom;
  return Number.isFinite(result) ? result : fallback;
}

export function exactRound(num: number, decimals = 2): number {
  const clean = safeNumber(num, 0);
  const factor = 10 ** decimals;
  return Math.round((clean + Number.EPSILON) * factor) / factor;
}

/**
 * Exact Academic Grade Evaluator (Invariant #1)
 * Guarantees monotonic bounds [0, 100] and exact threshold matching without float drift.
 */
export function evaluateAcademicGrade(rawScore: unknown): {
  grade: string;
  gpa: number;
  label: string;
  passed: boolean;
  score: number;
} {
  const score = exactRound(safeNumber(rawScore, 0, 0, 100), 1);

  if (score >= 80.0) return { grade: "4.0", gpa: 4.0, label: "ดีเยี่ยม", passed: true, score };
  if (score >= 75.0) return { grade: "3.5", gpa: 3.5, label: "ดีมาก", passed: true, score };
  if (score >= 70.0) return { grade: "3.0", gpa: 3.0, label: "ดี", passed: true, score };
  if (score >= 65.0) return { grade: "2.5", gpa: 2.5, label: "ค่อนข้างดี", passed: true, score };
  if (score >= 60.0) return { grade: "2.0", gpa: 2.0, label: "ปานกลาง", passed: true, score };
  if (score >= 55.0) return { grade: "1.5", gpa: 1.5, label: "พอใช้", passed: true, score };
  if (score >= 50.0) return { grade: "1.0", gpa: 1.0, label: "ผ่านเกณฑ์ขั้นต่ำ", passed: true, score };
  return { grade: "0", gpa: 0.0, label: "ไม่ผ่านเกณฑ์", passed: false, score };
}

/**
 * 2. Untrusted Input & Anti-XSS Sanitization (Invariant #4 & #5)
 * Strips HTML tags, script vectors, unprintable control characters,
 * and enforces strict character limits to protect SmartBoard/Projector displays.
 */
export function sanitizeText(val: unknown, maxLen = 64, fallback = ""): string {
  if (typeof val !== 'string' && typeof val !== 'number') return fallback;
  const str = String(val);
  // Strip HTML tags & control characters
  const clean = str
    .replace(/<[^>]*>?/gm, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .trim();
  return clean.slice(0, maxLen) || fallback;
}

export function sanitizeStudentName(val: unknown, maxLen = 24): string {
  const cleaned = sanitizeText(val, maxLen, "นักเรียน");
  return cleaned.length > 0 ? cleaned : "นักเรียน";
}

export function sanitizePin(val: unknown, maxLen = 8): string {
  if (!val) return "";
  const str = String(val).replace(/[^a-zA-Z0-9]/g, '').trim().toUpperCase();
  return str.slice(0, maxLen);
}

export function sanitizeChoiceIndex(val: unknown, maxOptions = 8): number | null {
  if (val === null || val === undefined) return null;
  const num = typeof val === 'number' ? Math.floor(val) : parseInt(String(val), 10);
  if (Number.isNaN(num) || num < 0 || num >= maxOptions) return null;
  return num;
}

/**
 * 3. Atomic Rate Limiting & Concurrency Control (Invariant #3 & #17)
 */
interface SlidingRecord {
  timestamps: number[];
}

const rateLimitStore = new Map<string, SlidingRecord>();
let lastSweep = Date.now();
const SWEEP_INTERVAL_MS = 30 * 1000;

function sweepExpired(windowMs: number) {
  const now = Date.now();
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;

  for (const [key, record] of rateLimitStore.entries()) {
    record.timestamps = record.timestamps.filter((t) => now - t < windowMs);
    if (record.timestamps.length === 0) {
      rateLimitStore.delete(key);
    }
  }
}

export function checkRateLimit(
  key: string,
  maxRequests = 5,
  windowMs = 1000
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  sweepExpired(windowMs);

  let record = rateLimitStore.get(key);
  if (!record) {
    record = { timestamps: [] };
    rateLimitStore.set(key, record);
  }

  record.timestamps = record.timestamps.filter((t) => now - t < windowMs);

  if (record.timestamps.length >= maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  record.timestamps.push(now);
  return { allowed: true, remaining: maxRequests - record.timestamps.length };
}
