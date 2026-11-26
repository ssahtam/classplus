// 📌 หน้าที่: กติกาฝั่ง server ของ /api/gradebook (SYSTEM-6 / B5A) — pure, ทดสอบได้
// - namespace หน่วยความจำ server = บัญชี + ห้อง (ไม่ใช่ classId อย่างเดียว)
// - ตรวจ payload: รูปแบบชิ้นงาน/คะแนน, studentId ต้องอยู่ในรายชื่อห้องจริง, assignmentId ในคะแนนต้องเป็นชิ้นงานของห้องนี้
// - หน่วยความจำ server ไม่ใช่การบันทึกถาวร (หายเมื่อ server เริ่มใหม่)

export interface GradebookAssignmentRecord {
  id: string;
  title: string;
  category: string;
  maxScore: number;
  weight: number;
}

export type GradebookScoreMap = Record<string, Record<string, number | null>>;

export interface ClassGradebookData {
  classId: string;
  assignments: GradebookAssignmentRecord[];
  scores: GradebookScoreMap;
  updatedAt: string;
}

export type GradebookAccessStatus = "unauthenticated" | "forbidden" | "invalid" | "error";

export const GRADEBOOK_STATUS_HTTP: Record<GradebookAccessStatus, number> = {
  unauthenticated: 401,
  forbidden: 403,
  invalid: 400,
  error: 503,
};

export const ROOM_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function gradebookMemoryKey(userId: string, classId: string): string {
  return `${userId}::${classId}`;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export type PayloadCheck =
  | { ok: true; assignments: GradebookAssignmentRecord[]; scores: GradebookScoreMap }
  | { ok: false; message: string; invalidStudentIds?: string[]; invalidAssignmentIds?: string[] };

/** ตรวจ payload ของ POST กับรายชื่อนักเรียนจริงของห้อง (roster ตรวจแล้วครบทุกหน้า) */
export function checkGradebookPayload(body: unknown, rosterStudentIds: Set<string>): PayloadCheck {
  if (!isObject(body)) return { ok: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" };
  const rawAssignments = body.assignments;
  const rawScores = body.scores;
  if (!Array.isArray(rawAssignments)) return { ok: false, message: "ต้องส่งรายการชิ้นงาน (assignments)" };
  if (!isObject(rawScores)) return { ok: false, message: "ต้องส่งคะแนน (scores)" };

  const assignments: GradebookAssignmentRecord[] = [];
  const ids = new Set<string>();
  for (const a of rawAssignments) {
    if (!isObject(a) || typeof a.id !== "string" || !a.id || typeof a.title !== "string") {
      return { ok: false, message: "ชิ้นงานต้องมี id และชื่อ" };
    }
    const maxScore = Number(a.maxScore);
    const weight = Number(a.weight);
    if (!Number.isFinite(maxScore) || maxScore < 0 || !Number.isFinite(weight) || weight < 0) {
      return { ok: false, message: `คะแนนเต็ม/น้ำหนักของชิ้นงาน ${a.id} ไม่ถูกต้อง` };
    }
    if (ids.has(a.id)) return { ok: false, message: `ชิ้นงาน ${a.id} ซ้ำ` };
    ids.add(a.id);
    assignments.push({ id: a.id, title: a.title, category: String(a.category ?? "homework"), maxScore, weight });
  }

  const scores: GradebookScoreMap = {};
  const invalidStudentIds: string[] = [];
  const invalidAssignmentIds = new Set<string>();
  for (const [studentId, row] of Object.entries(rawScores)) {
    if (!rosterStudentIds.has(studentId)) {
      invalidStudentIds.push(studentId);
      continue;
    }
    if (!isObject(row)) return { ok: false, message: "รูปแบบคะแนนไม่ถูกต้อง" };
    const out: Record<string, number | null> = {};
    for (const [assignmentId, value] of Object.entries(row)) {
      if (!ids.has(assignmentId)) {
        invalidAssignmentIds.add(assignmentId);
        continue;
      }
      if (value !== null && (typeof value !== "number" || !Number.isFinite(value))) {
        return { ok: false, message: "คะแนนต้องเป็นตัวเลขหรือว่าง" };
      }
      out[assignmentId] = value;
    }
    scores[studentId] = out;
  }
  if (invalidStudentIds.length || invalidAssignmentIds.size) {
    return {
      ok: false,
      message: "มีรหัสนักเรียนหรือชิ้นงานที่ไม่อยู่ในห้องนี้ จึงไม่บันทึก",
      invalidStudentIds,
      invalidAssignmentIds: [...invalidAssignmentIds],
    };
  }
  return { ok: true, assignments, scores };
}
