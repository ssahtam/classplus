// 📌 หน้าที่: แปลงข้อมูลที่วางจาก Excel เป็นผลเช็คของรอบ (SYSTEM-9 / R3) — ฟังก์ชันล้วน
// รูปแบบ: หนึ่งบรรทัดต่อนักเรียน คั่นด้วยแท็บ (คัดลอกจาก Excel) หรือจุลภาค
//   คอลัมน์ 1 = เลขที่ หรือรหัสนักเรียน · คอลัมน์ 2 = สถานะ · คอลัมน์ 3 (ไม่บังคับ) = เวลา HH:MM เฉพาะ "สาย"/"กลับก่อน"
// - จับคู่ด้วยเลขที่ที่ไม่ซ้ำในห้อง หรือรหัสนักเรียนตรงตัวเท่านั้น — ไม่เดาจากชื่อ
// - บรรทัดผิด/ซ้ำ/ไม่อยู่ในห้อง = error ทั้งชุดยังใช้ไม่ได้ (ผู้เรียกต้องไม่เขียนบางส่วน)
import { validateMark, type ActivityKind, type CheckMark, type MarkInput } from "./domain";

export interface PasteStudent {
  id: string;
  number: number;
  name: string;
}

export interface PasteRow {
  line: number;
  raw: string;
  ok: boolean;
  studentId?: string;
  studentLabel?: string;
  mark?: MarkInput;
  /** ค่าเดิมที่จะถูกแทน (ถ้ามี) */
  replaces?: CheckMark | null;
  error?: string;
}

export interface PasteResult {
  rows: PasteRow[];
  /** ใช้ได้เมื่อ errors = 0 เท่านั้น */
  changes: Array<{ studentId: string; mark: MarkInput }>;
  errors: number;
  headerSkipped: boolean;
}

export const MAX_PASTE_ROWS = 500;

type StatusSpec = { input: MarkInput; time?: "arrivedAt" | "leftAt" };
const PRESENCE_WORDS: Record<string, StatusSpec> = {
  มา: { input: { status: "present" } },
  present: { input: { status: "present" } },
  สาย: { input: { status: "present", late: true }, time: "arrivedAt" },
  มาสาย: { input: { status: "present", late: true }, time: "arrivedAt" },
  late: { input: { status: "present", late: true }, time: "arrivedAt" },
  ขาด: { input: { status: "absent" } },
  absent: { input: { status: "absent" } },
  ลา: { input: { status: "leave" } },
  leave: { input: { status: "leave" } },
  ลาป่วย: { input: { status: "leave", leaveType: "sick" } },
  ลากิจ: { input: { status: "leave", leaveType: "personal" } },
  ยกเว้น: { input: { status: "exempt" } },
  exempt: { input: { status: "exempt" } },
};
const LEFT_EARLY: Record<string, StatusSpec> = {
  กลับก่อน: { input: { status: "present", leftEarly: true }, time: "leftAt" },
};
const ROUTINE_WORDS: Record<string, StatusSpec> = {
  ทำ: { input: { status: "done" } },
  ทำแล้ว: { input: { status: "done" } },
  done: { input: { status: "done" } },
  ไม่ได้ทำ: { input: { status: "not_done" } },
  ไม่ทำ: { input: { status: "not_done" } },
  not_done: { input: { status: "not_done" } },
  ยกเว้น: { input: { status: "exempt" } },
  exempt: { input: { status: "exempt" } },
};

function vocabulary(kind: ActivityKind): Record<string, StatusSpec> {
  if (kind === "routine") return ROUTINE_WORDS;
  return kind === "attendance" ? { ...PRESENCE_WORDS, ...LEFT_EARLY } : PRESENCE_WORDS;
}

/** คำสถานะที่รับ (แสดงในหน้าวางข้อมูล) */
export function acceptedStatusWords(kind: ActivityKind): string[] {
  return Object.keys(vocabulary(kind)).filter((w) => !/^[a-z_]+$/.test(w));
}

/** หัวตารางที่รู้จัก — บรรทัดแรกเป็นหัวตารางเมื่อ "ทุกช่องที่มีค่า" ตรงคำเหล่านี้ทั้งคำเท่านั้น (SYSTEM-9A: ไม่เดาจาก substring) */
const HEADER_WORDS = new Set(["เลขที่", "เลข", "รหัส", "รหัสนักเรียน", "สถานะ", "เวลา", "ชื่อ", "ชื่อนักเรียน", "no", "no.", "number", "id", "studentid", "status", "time", "name"]);
const normalizeWord = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");

function splitCells(line: string): string[] {
  return (line.includes("\t") ? line.split("\t") : line.split(",")).map((c) => c.trim());
}

function normalizeTime(v: string): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(v.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${m[2]}`;
}

export function parsePastedMarks(
  text: string,
  kind: ActivityKind,
  students: PasteStudent[],
  existing: Record<string, CheckMark> = {}
): PasteResult {
  const vocab = vocabulary(kind);
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const rows: PasteRow[] = [];
  const byNumber = new Map<number, PasteStudent[]>();
  for (const s of students) byNumber.set(s.number, [...(byNumber.get(s.number) ?? []), s]);
  const byId = new Map(students.map((s) => [s.id, s]));
  let headerSkipped = false;
  let firstContent = true;

  lines.forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = splitCells(raw);
    if (firstContent) {
      firstContent = false;
      const filled = cells.filter((c) => c);
      const looksHeader = filled.length > 0 && filled.every((c) => HEADER_WORDS.has(normalizeWord(c)));
      if (looksHeader) {
        headerSkipped = true;
        return;
      }
    }
    const row: PasteRow = { line: i + 1, raw, ok: false };
    rows.push(row);
    if (rows.length > MAX_PASTE_ROWS) {
      row.error = `วางได้ไม่เกิน ${MAX_PASTE_ROWS} บรรทัด`;
      return;
    }
    const [idCell = "", statusCell = "", timeCell = "", ...rest] = cells;
    if (rest.some((c) => c)) {
      row.error = "มีคอลัมน์เกิน (รับ: เลขที่/รหัส, สถานะ, เวลา)";
      return;
    }
    // จับคู่นักเรียน: เลขที่ที่ไม่ซ้ำ หรือรหัสตรงตัว — ไม่ใช้ชื่อ
    let student: PasteStudent | undefined;
    if (/^\d+$/.test(idCell)) {
      const found = byNumber.get(Number(idCell)) ?? [];
      if (found.length > 1) {
        row.error = `เลขที่ ${idCell} ซ้ำในห้อง — ใช้รหัสนักเรียนแทน`;
        return;
      }
      student = found[0];
      if (!student) {
        row.error = `ไม่มีเลขที่ ${idCell} ในรายชื่อห้องนี้`;
        return;
      }
    } else if (byId.has(idCell)) {
      student = byId.get(idCell);
    } else {
      row.error = idCell ? `ไม่พบ "${idCell}" — ใช้เลขที่หรือรหัสนักเรียน (ไม่จับคู่จากชื่อ)` : "ไม่มีเลขที่/รหัสนักเรียน";
      return;
    }
    row.studentId = student!.id;
    row.studentLabel = `${student!.number}. ${student!.name}`;
    const spec = vocab[normalizeWord(statusCell)];
    if (!spec) {
      row.error = statusCell ? `สถานะ "${statusCell}" ใช้กับกิจกรรมนี้ไม่ได้` : "ไม่มีสถานะ";
      return;
    }
    const input: MarkInput = { ...spec.input };
    if (timeCell) {
      if (!spec.time) {
        row.error = "เวลาใช้กับ \"สาย\" หรือ \"กลับก่อน\" เท่านั้น";
        return;
      }
      const t = normalizeTime(timeCell);
      if (!t) {
        row.error = `เวลา "${timeCell}" ไม่ถูกต้อง (ใช้ HH:MM)`;
        return;
      }
      input[spec.time] = t;
    }
    const v = validateMark(kind, { ...input, source: "teacher" });
    if (!v.ok) {
      row.error = v.message;
      return;
    }
    row.mark = input;
    row.replaces = existing[student!.id] ?? null;
    row.ok = true;
  });

  // นักเรียนคนเดียวกันหลายบรรทัด = ผิดทุกบรรทัดที่ซ้ำ (ไม่เลือกบรรทัดใดเอง)
  const seen = new Map<string, PasteRow[]>();
  for (const r of rows) if (r.studentId) seen.set(r.studentId, [...(seen.get(r.studentId) ?? []), r]);
  for (const group of seen.values()) {
    if (group.length < 2) continue;
    for (const r of group) {
      r.ok = false;
      r.error = `นักเรียนคนนี้ซ้ำหลายบรรทัด (บรรทัด ${group.map((g) => g.line).join(", ")})`;
    }
  }
  const errors = rows.filter((r) => !r.ok).length;
  return {
    rows,
    changes: errors ? [] : rows.map((r) => ({ studentId: r.studentId!, mark: r.mark! })),
    errors,
    headerSkipped,
  };
}
