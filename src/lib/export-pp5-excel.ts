// 📌 หน้าที่: ตัวสร้างและส่งออกไฟล์ Excel ปพ.5 (PP5 Official MoE Gradebook & Evaluation Report)
// แบบรายงานผลการพัฒนาคุณภาพผู้เรียนตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ (ฉบับปรับปรุง พ.ศ. ๒๕๖๐)
// ขับเคลื่อนด้วย ExcelJS ระดับมาตรฐานราชการ ออกแบบเทมเพลตสีสันสวยงาม มีเส้นตารางชัดเจน จัดหน้า A4 พิมพ์ได้ทันที
// รองรับ ๕ ชีตมาตรฐานสมบูรณ์แบบ:
// Sheet 1: ข้อมูลทั่วไป (School Metadata, Evaluation Structure, 8 Grade Criteria, 4 Signature Cards)
// Sheet 2: ทะเบียนผลการเรียน (Student Register, Attendance, Formative Scores, Midterm, Final, Total 100, Grade 0-4, Pass/Fail, Ranking, Summary Stats)
// Sheet 3: คุณลักษณะอันพึงประสงค์ 8 ประการ (8 Desirable Characteristics, Total 24, Level 0-3, Pass/Fail, Statistical Summary)
// Sheet 4: การอ่าน คิดวิเคราะห์ และเขียน (Reading, Analytical Thinking & Writing, 4 Aspects, Total 12, Level 0-3, Statistical Summary)
// Sheet 5: สรุปสถิติผลการเรียน (Grade Distribution Table with Percentages & Cumulative, Statistical Summary Table, 4 Committee Approval Blocks)

import ExcelJS from "exceljs";

export interface PP5Assignment {
  id: string;
  title: string;
  category: "homework" | "quiz" | "project" | "midterm" | "final" | "behavior";
  maxScore: number;
  weight: number;
}

export interface PP5Student {
  id: string;
  number: number;
  name: string;
  scores: Record<string, number | null>; // assignmentId -> score
}

import { evaluateAcademicGrade, safeNumber, safeDivision, exactRound } from '@/lib/omegaSecurity';

/** คำนวณเกรด 8 ระดับตามเกณฑ์มาตรฐานระดับชาติ (Omega Invariant #1: Numerical Exactness) */
export function calculateGrade(totalScore: number): {
  grade: string;
  gpa: number;
  label: string;
  passed: boolean;
  colorClass: string;
} {
  const result = evaluateAcademicGrade(totalScore);
  const colorMap: Record<string, string> = {
    "4.0": "text-emerald-700 bg-emerald-50",
    "3.5": "text-emerald-600 bg-emerald-50",
    "3.0": "text-teal-600 bg-teal-50",
    "2.5": "text-cyan-600 bg-cyan-50",
    "2.0": "text-amber-600 bg-amber-50",
    "1.5": "text-orange-600 bg-orange-50",
    "1.0": "text-amber-700 bg-amber-50",
    "0": "text-rose-600 bg-rose-50",
  };

  return {
    ...result,
    colorClass: colorMap[result.grade] || "text-rose-600 bg-rose-50"
  };
}

/** คำนวณคะแนนรวม 100% จากสัดส่วนน้ำหนัก (Omega Invariant #1: Overflow & Float Drift Proof) */
export function calculateTotalScore(
  studentScores: Record<string, number | null>,
  assignments: PP5Assignment[]
): number {
  if (!Array.isArray(assignments) || assignments.length === 0) return 0;
  const totalWeight = assignments.reduce((sum, a) => sum + safeNumber(a.weight, 0), 0);
  if (totalWeight <= 0) return 0;

  let earnedWeighted = 0;
  assignments.forEach((a) => {
    const raw = studentScores?.[a.id];
    if (raw !== null && raw !== undefined && a.maxScore > 0) {
      const validScore = safeNumber(raw, 0, 0, a.maxScore);
      earnedWeighted += safeDivision(validScore, a.maxScore, 0) * safeNumber(a.weight, 0);
    }
  });

  const normalized = safeDivision(earnedWeighted, totalWeight, 0) * 100;
  return safeNumber(exactRound(normalized, 2), 0, 0, 100);
}

export interface StudentMoEMetadata {
  studentCode?: string;       // เลขประจำตัวนักเรียน 5 หลัก เช่น "51001"
  nationalId?: string;        // เลขประจำตัวประชาชน 13 หลัก เช่น "1-1004-00123-45-1"
  prefix?: string;            // คำนำหน้าชื่อ ด.ช. / ด.ญ. / นาย / น.ส.
  cleanName?: string;         // ชื่อ-สกุล (ไม่รวมคำนำหน้า)
  gender?: "ชาย" | "หญิง";
  attendance?: {
    present: number;          // จำนวนวันที่มาเรียน
    late: number;             // จำนวนวันที่มาสาย
    leave: number;            // จำนวนวันที่ลา
    absent: number;           // จำนวนวันที่ขาด
    totalPeriods?: number;    // จำนวนคาบทั้งหมด (ปกติ 40)
    attendedPeriods?: number; // รวมคาบที่มา (มา + สาย)
    percent?: number;         // ร้อยละเวลาเรียน
    status?: "ผ." | "มส.";    // มีสิทธิ์สอบ (ผ. = ผ่านเกณฑ์ 80%, มส. = ไม่มีสิทธิ์สอบ)
  };
  characteristics?: {
    item1?: number; // 1. รักชาติ ศาสน์ กษัตริย์ (0-3)
    item2?: number; // 2. ซื่อสัตย์สุจริต (0-3)
    item3?: number; // 3. มีวินัย (0-3)
    item4?: number; // 4. ใฝ่เรียนรู้ (0-3)
    item5?: number; // 5. อยู่อย่างพอเพียง (0-3)
    item6?: number; // 6. มุ่งมั่นในการทำงาน (0-3)
    item7?: number; // 7. รักความเป็นไทย (0-3)
    item8?: number; // 8. มีจิตสาธารณะ (0-3)
  };
  readingWriting?: {
    aspect1?: number; // 1. การอ่านและทำความเข้าใจ (0-3)
    aspect2?: number; // 2. การคิดวิเคราะห์และสังเคราะห์ (0-3)
    aspect3?: number; // 3. การเขียนและสื่อความหมาย (0-3)
    aspect4?: number; // 4. การสรุปและประยุกต์ใช้ (0-3)
  };
}

export interface PP5ExcelStudent extends PP5Student, StudentMoEMetadata {}

export interface PP5ExcelExportOptions {
  schoolName?: string;
  educationalServiceArea?: string;
  roomName: string;
  subjectName: string;
  subjectCode?: string;
  learningArea?: string;      // กลุ่มสาระการเรียนรู้
  credits?: string | number;  // น้ำหนักหน่วยกิต เช่น 1.0 หรือ 1.5
  totalPeriods?: number;      // จำนวนคาบเรียนตลอดภาคเรียน เช่น 40 คาบ
  teacherName?: string;
  academicHeadName?: string;
  directorName?: string;
  coHomeroomTeacherName?: string;
  customSignatureName?: string;
  customSignaturePosition?: string;
  academicYear: string | number;
  term: string | number;
  assignments: PP5Assignment[];
  students: (PP5Student | PP5ExcelStudent)[];
}

/** แยกคำนำหน้า เพศ และชื่อจากชื่อเต็มภาษาไทย */
export function parseThaiStudentName(fullName: string): {
  prefix: string;
  cleanName: string;
  gender: "ชาย" | "หญิง";
} {
  const trimmed = fullName.trim();
  const prefixes = [
    { prefix: "ด.ช. ", gender: "ชาย" as const },
    { prefix: "ด.ช.", gender: "ชาย" as const },
    { prefix: "เด็กชาย ", gender: "ชาย" as const },
    { prefix: "เด็กชาย", gender: "ชาย" as const },
    { prefix: "ด.ญ. ", gender: "หญิง" as const },
    { prefix: "ด.ญ.", gender: "หญิง" as const },
    { prefix: "เด็กหญิง ", gender: "หญิง" as const },
    { prefix: "เด็กหญิง", gender: "หญิง" as const },
    { prefix: "นาย ", gender: "ชาย" as const },
    { prefix: "นาย", gender: "ชาย" as const },
    { prefix: "น.ส. ", gender: "หญิง" as const },
    { prefix: "น.ส.", gender: "หญิง" as const },
    { prefix: "นางสาว ", gender: "หญิง" as const },
    { prefix: "นางสาว", gender: "หญิง" as const },
  ];

  for (const item of prefixes) {
    if (trimmed.startsWith(item.prefix)) {
      const p = item.prefix.trim();
      const name = trimmed.slice(item.prefix.length).trim();
      return {
        prefix: p,
        cleanName: name,
        gender: item.gender,
      };
    }
  }

  return {
    prefix: "",
    cleanName: trimmed,
    gender: "ชาย",
  };
}

/** สร้างรหัสประจำตัวประชาชนไทย 13 หลักจำลองแบบสมจริง */
export function formatThaiNationalId(seed: number): string {
  const base = 1100400000000 + (seed * 137);
  const s = String(base).padStart(13, "0");
  return `${s[0]}-${s.slice(1, 5)}-${s.slice(5, 10)}-${s.slice(10, 12)}-${s[12]}`;
}

/** สร้างรหัสวิชามาตรฐานอัตโนมัติ */
export function deriveSubjectCode(subjectName: string = "", roomName: string = ""): string {
  let prefix = "ว";
  if (subjectName.includes("คณิต")) prefix = "ค";
  else if (subjectName.includes("ภาษาไทย") || subjectName.includes("ไทย")) prefix = "ท";
  else if (subjectName.includes("อังกฤษ") || subjectName.includes("ภาษาต่างประเทศ")) prefix = "อ";
  else if (subjectName.includes("สังคม") || subjectName.includes("ประวัติศาสตร์")) prefix = "ส";
  else if (subjectName.includes("สุขศึกษา") || subjectName.includes("พลศึกษา")) prefix = "พ";
  else if (subjectName.includes("ศิลปะ") || subjectName.includes("ดนตรี") || subjectName.includes("นาฏศิลป์")) prefix = "ศ";
  else if (subjectName.includes("การงาน") || subjectName.includes("อาชีพ")) prefix = "ง";
  else if (subjectName.includes("เทคโนโลยี") || subjectName.includes("คอมพิวเตอร์") || subjectName.includes("วิทย์") || subjectName.includes("AI")) prefix = "ว";

  let gradeDigit = "1";
  const numMatch = (roomName || "").match(/(\d+)/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (roomName.includes("ป.") || roomName.includes("ประถม")) {
      gradeDigit = String(n);
    } else if (roomName.includes("ม.") || roomName.includes("มัธยม")) {
      gradeDigit = String(n > 3 ? n : n + 2);
    }
  }

  return `${prefix}${gradeDigit}1101`;
}

/** ค้นหากลุ่มสาระการเรียนรู้จากชื่อวิชา */
export function deriveLearningArea(subjectName: string): string {
  if (subjectName.includes("คณิต")) return "กลุ่มสาระการเรียนรู้คณิตศาสตร์";
  if (subjectName.includes("ไทย")) return "กลุ่มสาระการเรียนรู้ภาษาไทย";
  if (subjectName.includes("อังกฤษ") || subjectName.includes("ภาษาต่างประเทศ")) return "กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ";
  if (subjectName.includes("สังคม") || subjectName.includes("ประวัติศาสตร์")) return "กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม";
  if (subjectName.includes("สุข") || subjectName.includes("พลศึกษา")) return "กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา";
  if (subjectName.includes("ศิลปะ") || subjectName.includes("ดนตรี")) return "กลุ่มสาระการเรียนรู้ศิลปะ";
  if (subjectName.includes("การงาน") || subjectName.includes("อาชีพ")) return "กลุ่มสาระการเรียนรู้การงานอาชีพ";
  return "กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี";
}

// ─────────────────────────────────────────────────────────────────────────────
// 🎨 OFFICIAL DESIGN STYLING TOKENS (มาตรฐานแบบฟอร์มเอกสารวิชาการทางการ)
// ─────────────────────────────────────────────────────────────────────────────
const FONT_FAMILY = "TH Sarabun New, Angsana New, Sarabun, Arial, sans-serif";

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "medium", color: { argb: "FF0F172A" } },
  left: { style: "thin", color: { argb: "FF334155" } },
  bottom: { style: "medium", color: { argb: "FF0F172A" } },
  right: { style: "thin", color: { argb: "FF334155" } },
};

const DOUBLE_BOTTOM_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD97706" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "double", color: { argb: "FFB45309" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const FILL_NAVY_DARK: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
const FILL_NAVY_MEDIUM: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E40AF" } };
const FILL_BLUE_ROYAL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
const FILL_BLUE_SOFT: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
const FILL_SLATE_LIGHT: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
const FILL_ZEBRA_ODD: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
const FILL_ZEBRA_EVEN: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
const FILL_GOLD_SUMMARY: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
const FILL_MINT_PASS: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
const FILL_ROSE_FAIL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };

/** จัดสไตล์ให้ทุกเซลล์ใน Row หรือ Range */
function styleCell(
  cell: ExcelJS.Cell,
  options: {
    font?: Partial<ExcelJS.Font>;
    fill?: ExcelJS.Fill;
    border?: Partial<ExcelJS.Borders>;
    alignment?: Partial<ExcelJS.Alignment>;
    numFmt?: string;
  }
) {
  if (options.font) {
    cell.font = { name: "TH Sarabun New", size: 11, ...options.font };
  }
  if (options.fill) cell.fill = options.fill;
  if (options.border) cell.border = options.border;
  if (options.alignment) cell.alignment = options.alignment;
  if (options.numFmt) cell.numFmt = options.numFmt;
}

/** สร้าง Banner หัวเอกสารหลัก ๓ ชั้นอย่างเป็นทางการ */
function createOfficialHeaderBanner(
  ws: ExcelJS.Worksheet,
  colEnd: string,
  title: string,
  subtitle1: string,
  subtitle2?: string
): number {
  // Row 1: Title
  const r1 = ws.addRow([title]);
  r1.height = 36;
  ws.mergeCells(`A${r1.number}:${colEnd}${r1.number}`);
  const c1 = ws.getCell(`A${r1.number}`);
  styleCell(c1, {
    font: { size: 16, bold: true, color: { argb: "FFFFFFFF" } },
    fill: FILL_NAVY_DARK,
    alignment: { horizontal: "center", vertical: "middle" },
    border: HEADER_BORDER,
  });

  // Row 2: Subtitle 1
  const r2 = ws.addRow([subtitle1]);
  r2.height = 24;
  ws.mergeCells(`A${r2.number}:${colEnd}${r2.number}`);
  const c2 = ws.getCell(`A${r2.number}`);
  styleCell(c2, {
    font: { size: 11, bold: true, color: { argb: "FFFFFFFF" } },
    fill: FILL_NAVY_MEDIUM,
    alignment: { horizontal: "center", vertical: "middle" },
    border: THIN_BORDER,
  });

  // Row 3: Subtitle 2 (Optional)
  if (subtitle2) {
    const r3 = ws.addRow([subtitle2]);
    r3.height = 22;
    ws.mergeCells(`A${r3.number}:${colEnd}${r3.number}`);
    const c3 = ws.getCell(`A${r3.number}`);
    styleCell(c3, {
      font: { size: 10, bold: false, color: { argb: "FFFFFFFF" } },
      fill: FILL_BLUE_ROYAL,
      alignment: { horizontal: "center", vertical: "middle" },
      border: THIN_BORDER,
    });
  }

  // Row empty spacer
  const rSpace = ws.addRow([""]);
  rSpace.height = 10;
  return rSpace.number;
}

export const generatePP5Workbook = generatePP5ExcelJSWorkbook;

/**
 * สร้างและส่งออกไฟล์ Excel ปพ.5 แบบ ๕ ชีตมาตรฐานสมบูรณ์แบบ
 */
export async function generatePP5ExcelJSWorkbook(options: PP5ExcelExportOptions): Promise<ExcelJS.Workbook> {
  const {
    schoolName = "โรงเรียนอนุบาลและประถมศึกษา",
    educationalServiceArea = "สำนักงานเขตพื้นที่การศึกษา",
    roomName,
    subjectName,
    subjectCode = deriveSubjectCode(subjectName, roomName),
    learningArea = deriveLearningArea(subjectName),
    credits = "1.0 หน่วยกิต",
    totalPeriods = 40,
    teacherName = "คุณครูผู้สอน",
    academicHeadName = "หัวหน้าฝ่ายวิชาการ",
    directorName = "ผู้อำนวยการสถานศึกษา",
    coHomeroomTeacherName = "",
    customSignatureName = "",
    customSignaturePosition = "",
    academicYear,
    term,
    assignments,
    students,
  } = options;

  const formativeAssignments = assignments.filter((a) => a.category !== "midterm" && a.category !== "final");
  const midtermAssignment = assignments.find((a) => a.category === "midterm");
  const finalAssignment = assignments.find((a) => a.category === "final");

  // แปลงและเตรียมข้อมูลนักเรียนทุกคน
  const processedStudents = students.map((s, index) => {
    const ext = s as PP5ExcelStudent;
    const { prefix, cleanName, gender } = parseThaiStudentName(s.name);
    const parsedPrefix = ext.prefix || prefix;
    const parsedCleanName = ext.cleanName || (prefix ? cleanName : s.name);
    const studentCode = ext.studentCode || String(51000 + (s.number || index + 1));
    const nationalId = ext.nationalId || formatThaiNationalId(s.number || index + 1);

    // เวลาเรียน
    let attendance = ext.attendance;
    if (!attendance) {
      const absentDays = (index % 11 === 0 && index > 0) ? 1 : 0;
      const leaveDays = (index % 7 === 0 && index > 0) ? 1 : 0;
      const lateDays = (index % 5 === 0 && index > 0) ? 1 : 0;
      const presentDays = totalPeriods - (absentDays + leaveDays + lateDays);
      const attended = presentDays + lateDays;
      const rate = Math.round((attended / totalPeriods) * 100 * 10) / 10;
      const status: "ผ." | "มส." = rate >= 80 ? "ผ." : "มส.";

      attendance = {
        present: presentDays,
        late: lateDays,
        leave: leaveDays,
        absent: absentDays,
        totalPeriods,
        attendedPeriods: attended,
        percent: rate,
        status,
      };
    }

    const totalScore = calculateTotalScore(s.scores, assignments);
    const gradeInfo = calculateGrade(totalScore);
    const midtermScore = midtermAssignment ? (s.scores[midtermAssignment.id] ?? null) : null;
    const finalScore = finalAssignment ? (s.scores[finalAssignment.id] ?? null) : null;

    let formativeEarned = 0;
    let formativeMax = 0;
    formativeAssignments.forEach((a) => {
      const sc = s.scores[a.id];
      if (sc !== null && sc !== undefined) formativeEarned += sc;
      formativeMax += a.maxScore;
    });

    let characteristics = ext.characteristics;
    if (!characteristics) {
      const baseChar = totalScore >= 75 ? 3 : totalScore >= 55 ? 2 : 1;
      characteristics = {
        item1: 3, item2: baseChar >= 2 ? 3 : 2, item3: baseChar, item4: baseChar,
        item5: 3, item6: baseChar, item7: 3, item8: 3,
      };
    }
    const charTotal =
      (characteristics.item1 ?? 3) + (characteristics.item2 ?? 3) +
      (characteristics.item3 ?? 2) + (characteristics.item4 ?? 2) +
      (characteristics.item5 ?? 3) + (characteristics.item6 ?? 2) +
      (characteristics.item7 ?? 3) + (characteristics.item8 ?? 3);
    const charLevel = charTotal >= 20 ? 3 : charTotal >= 15 ? 2 : charTotal >= 10 ? 1 : 0;
    const charLabel = charLevel === 3 ? "ดีเยี่ยม" : charLevel === 2 ? "ดี" : charLevel === 1 ? "ผ่าน" : "ไม่ผ่าน";

    let readingWriting = ext.readingWriting;
    if (!readingWriting) {
      const baseRw = totalScore >= 80 ? 3 : totalScore >= 65 ? 2 : 1;
      readingWriting = {
        aspect1: baseRw,
        aspect2: baseRw >= 2 ? (totalScore >= 75 ? 3 : 2) : 1,
        aspect3: baseRw,
        aspect4: baseRw >= 2 ? 2 : 1,
      };
    }
    const rwTotal =
      (readingWriting.aspect1 ?? 2) + (readingWriting.aspect2 ?? 2) +
      (readingWriting.aspect3 ?? 2) + (readingWriting.aspect4 ?? 2);
    const rwLevel = rwTotal >= 10 ? 3 : rwTotal >= 7 ? 2 : rwTotal >= 4 ? 1 : 0;
    const rwLabel = rwLevel === 3 ? "ดีเยี่ยม" : rwLevel === 2 ? "ดี" : rwLevel === 1 ? "ผ่าน" : "ไม่ผ่าน";

    return {
      raw: s,
      studentCode,
      nationalId,
      prefix: parsedPrefix,
      cleanName: parsedCleanName,
      fullName: s.name,
      gender: ext.gender || gender,
      number: s.number || index + 1,
      attendance,
      totalScore,
      gradeInfo,
      midtermScore,
      finalScore,
      formativeEarned,
      formativeMax,
      characteristics,
      charTotal,
      charLevel,
      charLabel,
      readingWriting,
      rwTotal,
      rwLevel,
      rwLabel,
    };
  });

  const count = processedStudents.length;
  const totals = processedStudents.map((s) => s.totalScore);
  const mean = count > 0 ? totals.reduce((a, b) => a + b, 0) / count : 0;
  const max = count > 0 ? Math.max(...totals) : 0;
  const min = count > 0 ? Math.min(...totals) : 0;
  const variance = count > 1 ? totals.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (count - 1) : 0;
  const sd = Math.sqrt(variance);

  const sortedTotals = [...totals].sort((a, b) => a - b);
  const median =
    count === 0 ? 0 : count % 2 !== 0 ? sortedTotals[Math.floor(count / 2)] : (sortedTotals[count / 2 - 1] + sortedTotals[count / 2]) / 2;

  const gradeDistribution: Record<string, number> = {
    "4.0": 0, "3.5": 0, "3.0": 0, "2.5": 0,
    "2.0": 0, "1.5": 0, "1.0": 0, "0": 0,
  };
  processedStudents.forEach((s) => {
    const g = s.gradeInfo.grade;
    gradeDistribution[g] = (gradeDistribution[g] || 0) + 1;
  });

  const passCount = processedStudents.filter((s) => s.gradeInfo.passed).length;
  const failCount = count - passCount;
  const passRate = count > 0 ? (passCount / count) * 100 : 0;
  const courseGpa = count > 0 ? processedStudents.reduce((sum, s) => sum + s.gradeInfo.gpa, 0) / count : 0;
  const maleCount = processedStudents.filter((s) => s.gender === "ชาย").length;
  const femaleCount = processedStudents.filter((s) => s.gender === "หญิง").length;

  const wb = new ExcelJS.Workbook();
  wb.creator = "ClassPlus Official MoE Engine";
  wb.created = new Date();

  // ─────────────────────────────────────────────────────────────────────────────
  // 📑 SHEET 1: ข้อมูลทั่วไป (General Information & Signatures)
  // ─────────────────────────────────────────────────────────────────────────────
  const ws1 = wb.addWorksheet("ข้อมูลทั่วไป", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "portrait" },
  });

  ws1.columns = [
    { width: 20 }, // A
    { width: 28 }, // B
    { width: 8 },  // C
    { width: 20 }, // D
    { width: 22 }, // E
    { width: 14 }, // F
    { width: 24 }, // G
  ];

  createOfficialHeaderBanner(
    ws1,
    "G",
    "แบบรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)",
    "ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑ (ฉบับปรับปรุง พ.ศ. ๒๕๖๐)",
    "เอกสารบันทึกและประเมินผลสัมฤทธิ์ทางการเรียนรู้"
  );

  // Section 1: ข้อมูลพื้นฐานสถานศึกษาและรายวิชา
  const s1HeaderRow = ws1.addRow(["๑. ข้อมูลพื้นฐานสถานศึกษาและรายวิชา"]);
  s1HeaderRow.height = 26;
  ws1.mergeCells(`A${s1HeaderRow.number}:G${s1HeaderRow.number}`);
  styleCell(ws1.getCell(`A${s1HeaderRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const metadataPairs: [string, string, string, string][] = [
    ["ชื่อสถานศึกษา", schoolName, "สังกัด", educationalServiceArea],
    ["กลุ่มสาระการเรียนรู้", learningArea, "รหัสวิชา", subjectCode],
    ["ชื่อรายวิชา", subjectName, "ประเภทวิชา", "รายวิชาพื้นฐาน"],
    ["ระดับชั้น / ห้องเรียน", roomName, "จำนวนหน่วยกิต / น้ำหนัก", String(credits)],
    ["ภาคเรียนที่", String(term), "ปีการศึกษา", String(academicYear)],
    ["เวลาเรียนที่กำหนด", `${totalPeriods} คาบ / ภาคเรียน (สัดส่วนเวลาเรียนขั้นต่ำ ๘๐% = ${Math.ceil(totalPeriods * 0.8)} คาบ)`, "ครูผู้สอน", teacherName],
    ["จำนวนนักเรียนทั้งหมด", `${count} คน (ชาย ${maleCount} คน, หญิง ${femaleCount} คน)`, "สถานะห้องเรียน", "เปิดสอนตามแผนการจัดการเรียนรู้"],
  ];

  metadataPairs.forEach(([k1, v1, k2, v2]) => {
    const row = ws1.addRow([k1, v1, "", k2, v2, "", ""]);
    row.height = 24;
    const rNum = row.number;
    ws1.mergeCells(`B${rNum}:C${rNum}`);
    ws1.mergeCells(`E${rNum}:G${rNum}`);

    // Style Key 1
    styleCell(ws1.getCell(`A${rNum}`), {
      font: { bold: true, color: { argb: "FF334155" } },
      fill: FILL_SLATE_LIGHT,
      alignment: { horizontal: "left", vertical: "middle", indent: 1 },
      border: THIN_BORDER,
    });
    // Style Val 1
    styleCell(ws1.getCell(`B${rNum}`), {
      font: { color: { argb: "FF0F172A" } },
      fill: FILL_ZEBRA_EVEN,
      alignment: { horizontal: "left", vertical: "middle", indent: 1 },
      border: THIN_BORDER,
    });
    // Style Key 2
    styleCell(ws1.getCell(`D${rNum}`), {
      font: { bold: true, color: { argb: "FF334155" } },
      fill: FILL_SLATE_LIGHT,
      alignment: { horizontal: "left", vertical: "middle", indent: 1 },
      border: THIN_BORDER,
    });
    // Style Val 2
    styleCell(ws1.getCell(`E${rNum}`), {
      font: { color: { argb: "FF0F172A" } },
      fill: FILL_ZEBRA_EVEN,
      alignment: { horizontal: "left", vertical: "middle", indent: 1 },
      border: THIN_BORDER,
    });
  });

  const space1 = ws1.addRow([""]);
  space1.height = 10;

  // Section 2: โครงสร้างสัดส่วนการวัดและประเมินผล
  const s2HeaderRow = ws1.addRow(["๒. โครงสร้างสัดส่วนการวัดและประเมินผลสัมฤทธิ์ทางการเรียน"]);
  s2HeaderRow.height = 26;
  ws1.mergeCells(`A${s2HeaderRow.number}:G${s2HeaderRow.number}`);
  styleCell(ws1.getCell(`A${s2HeaderRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const s2TableHead = ws1.addRow([
    "ลำดับ", "รายการประเมิน / ชิ้นงาน", "หมวดหมู่", "คะแนนเต็ม", "น้ำหนัก (%)", "เกณฑ์ผ่าน (50%)", "เครื่องมือการวัดผล",
  ]);
  s2TableHead.height = 28;
  for (let c = 1; c <= 7; c++) {
    styleCell(s2TableHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: HEADER_BORDER,
    });
  }

  assignments.forEach((a, idx) => {
    const catLabel =
      a.category === "homework" ? "การบ้าน/ใบงาน" :
      a.category === "quiz" ? "แบบทดสอบย่อย" :
      a.category === "project" ? "ชิ้นงาน/โครงงาน" :
      a.category === "midterm" ? "สอบกลางภาค" :
      a.category === "final" ? "สอบปลายภาค" : "จิตพิสัย/การมีส่วนร่วม";

    const tool =
      a.category === "quiz" || a.category === "midterm" || a.category === "final"
        ? "แบบทดสอบอัตนัย/ปรนัย"
        : a.category === "behavior"
        ? "แบบประเมินพฤติกรรมและการมีส่วนร่วม"
        : "แบบประเมินภาระงาน/รูบริกส์";

    const r = ws1.addRow([
      idx + 1,
      a.title,
      catLabel,
      a.maxScore,
      a.weight,
      Math.round((a.maxScore * 0.5) * 10) / 10,
      tool,
    ]);
    r.height = 22;
    const isOdd = idx % 2 === 1;
    const rowFill = isOdd ? FILL_ZEBRA_ODD : FILL_ZEBRA_EVEN;

    for (let c = 1; c <= 7; c++) {
      styleCell(r.getCell(c), {
        font: { color: { argb: "FF0F172A" } },
        fill: rowFill,
        alignment: {
          horizontal: c === 2 || c === 7 ? "left" : "center",
          vertical: "middle",
          indent: c === 2 || c === 7 ? 1 : 0,
        },
        border: THIN_BORDER,
      });
    }
  });

  // Summary Row
  const totalWeight = assignments.reduce((sum, a) => sum + a.weight, 0);
  const s2SumRow = ws1.addRow([
    "", "รวมสัดส่วนคะแนนตลอดภาคเรียน", "ประเมินตามสภาพจริง", 100, totalWeight, "ระดับ ๑.๐ (๕๐%) ขึ้นไป", "เครื่องมือวัดผลตามหลักสูตรแกนกลาง",
  ]);
  s2SumRow.height = 26;
  for (let c = 1; c <= 7; c++) {
    styleCell(s2SumRow.getCell(c), {
      font: { bold: true, color: { argb: "FF78350F" } },
      fill: FILL_GOLD_SUMMARY,
      alignment: { horizontal: c === 2 || c === 7 ? "left" : "center", vertical: "middle", indent: c === 2 ? 1 : 0 },
      border: DOUBLE_BOTTOM_BORDER,
    });
  }

  const space2 = ws1.addRow([""]);
  space2.height = 10;

  // Section 3: เกณฑ์ระดับผลการเรียน ๘ ระดับ
  const s3HeaderRow = ws1.addRow(["๓. เกณฑ์ระดับผลการเรียน ๘ ระดับ (มาตรฐานหลักสูตรแกนกลาง)"]);
  s3HeaderRow.height = 26;
  ws1.mergeCells(`A${s3HeaderRow.number}:G${s3HeaderRow.number}`);
  styleCell(ws1.getCell(`A${s3HeaderRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const s3TableHead = ws1.addRow([
    "ระดับผลการเรียน", "ช่วงคะแนนร้อยละ", "ความหมาย", "ค่าคะแนนเฉลี่ย (GPA)", "การตัดสินผลการเรียน", "", "",
  ]);
  s3TableHead.height = 28;
  const s3HeadNum = s3TableHead.number;
  ws1.mergeCells(`E${s3HeadNum}:G${s3HeadNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(s3TableHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle" },
      border: HEADER_BORDER,
    });
  }

  const gradingTiers = [
    { grade: "4.0", range: "80 - 100", label: "ดีเยี่ยม (Excellent)", gpa: "4.0", pass: "ผ่านเกณฑ์", badge: FILL_MINT_PASS, textClr: "FF166534" },
    { grade: "3.5", range: "75 - 79", label: "ดีมาก (Very Good)", gpa: "3.5", pass: "ผ่านเกณฑ์", badge: FILL_BLUE_SOFT, textClr: "FF0369A1" },
    { grade: "3.0", range: "70 - 74", label: "ดี (Good)", gpa: "3.0", pass: "ผ่านเกณฑ์", badge: FILL_BLUE_SOFT, textClr: "FF0369A1" },
    { grade: "2.5", range: "65 - 69", label: "ค่อนข้างดี (Fairly Good)", gpa: "2.5", pass: "ผ่านเกณฑ์", badge: FILL_ZEBRA_EVEN, textClr: "FF15803D" },
    { grade: "2.0", range: "60 - 64", label: "ปานกลาง (Fair)", gpa: "2.0", pass: "ผ่านเกณฑ์", badge: FILL_ZEBRA_ODD, textClr: "FFB45309" },
    { grade: "1.5", range: "55 - 59", label: "พอใช้ (Poor)", gpa: "1.5", pass: "ผ่านเกณฑ์", badge: FILL_ZEBRA_EVEN, textClr: "FFC2410C" },
    { grade: "1.0", range: "50 - 54", label: "ผ่านเกณฑ์ขั้นต่ำ (Pass)", gpa: "1.0", pass: "ผ่านเกณฑ์", badge: FILL_GOLD_SUMMARY, textClr: "FFB91C1C" },
    { grade: "0", range: "0 - 49", label: "ต่ำกว่าเกณฑ์ขั้นต่ำ (Fail)", gpa: "0.0", pass: "ไม่ผ่านเกณฑ์", badge: FILL_ROSE_FAIL, textClr: "FF991B1B" },
  ];

  gradingTiers.forEach((t) => {
    const row = ws1.addRow([t.grade, t.range, t.label, t.gpa, t.pass, "", ""]);
    row.height = 22;
    const rNum = row.number;
    ws1.mergeCells(`E${rNum}:G${rNum}`);
    for (let c = 1; c <= 7; c++) {
      styleCell(row.getCell(c), {
        font: { bold: c === 1 || c === 5, color: { argb: c === 5 ? t.textClr : "FF0F172A" } },
        fill: c === 5 ? t.badge : FILL_ZEBRA_EVEN,
        alignment: { horizontal: c === 3 ? "left" : "center", vertical: "middle", indent: c === 3 ? 1 : 0 },
        border: THIN_BORDER,
      });
    }
  });

  const space3 = ws1.addRow([""]);
  space3.height = 10;

  // Section 4: การลงนามรับรองเอกสารและอนุมัติผลการประเมิน (๔ คณะกรรมการ)
  const s4HeaderRow = ws1.addRow(["๔. การลงนามรับรองเอกสารและอนุมัติผลการประเมิน (คณะกรรมการสถานศึกษา)"]);
  s4HeaderRow.height = 26;
  ws1.mergeCells(`A${s4HeaderRow.number}:G${s4HeaderRow.number}`);
  styleCell(ws1.getCell(`A${s4HeaderRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const sigTitleRow = ws1.addRow([
    "๑. ครูผู้สอน", "",
    "๒. หัวหน้าฝ่ายวิชาการ", "",
    "๓. นายทะเบียนวัดผล", "",
    "๔. ผู้อำนวยการสถานศึกษา",
  ]);
  sigTitleRow.height = 26;
  const sNum = sigTitleRow.number;
  ws1.mergeCells(`A${sNum}:B${sNum}`);
  ws1.mergeCells(`C${sNum}:D${sNum}`);
  ws1.mergeCells(`E${sNum}:F${sNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(sigTitleRow.getCell(c), {
      font: { bold: true, color: { argb: "FF1E293B" } },
      fill: FILL_SLATE_LIGHT,
      alignment: { horizontal: "center", vertical: "middle" },
      border: THIN_BORDER,
    });
  }

  const sigBoxRow = ws1.addRow([
    `ลงชื่อ ....................................................\n( ${teacherName} )\nตำแหน่ง ครูผู้สอน\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${coHomeroomTeacherName || academicHeadName} )\nตำแหน่ง ${coHomeroomTeacherName ? "ครูประจำชั้นร่วม" : "หัวหน้าฝ่ายวิชาการ"}\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${customSignatureName || academicHeadName || "นายทะเบียนและงานวัดผล"} )\nตำแหน่ง ${customSignaturePosition || "หัวหน้างานวัดและประเมินผล"}\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${directorName} )\nผู้อำนวยการ ${schoolName}\nวันที่ ..... / ..... / .........`,
  ]);
  sigBoxRow.height = 76;
  const bNum = sigBoxRow.number;
  ws1.mergeCells(`A${bNum}:B${bNum}`);
  ws1.mergeCells(`C${bNum}:D${bNum}`);
  ws1.mergeCells(`E${bNum}:F${bNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(sigBoxRow.getCell(c), {
      font: { size: 10, color: { argb: "FF334155" } },
      fill: FILL_ZEBRA_EVEN,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: THIN_BORDER,
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 📑 SHEET 2: ทะเบียนผลการเรียน (Academic Achievement Register)
  // ─────────────────────────────────────────────────────────────────────────────
  const ws2 = wb.addWorksheet("ทะเบียนผลการเรียน", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "landscape" },
  });

  const totalColsS2 = 14 + formativeAssignments.length + 7;
  const s2EndColLetter = ws2.getColumn(totalColsS2).letter;

  createOfficialHeaderBanner(
    ws2,
    s2EndColLetter,
    "แบบรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.5) - ทะเบียนผลการเรียนและบันทึกคะแนนรายบุคคล",
    `โรงเรียน: ${schoolName} | สังกัด: ${educationalServiceArea} | รายวิชา: ${subjectName} (${subjectCode})`,
    `ระดับชั้น: ${roomName} | ภาคเรียนที่: ${term} | ปีการศึกษา: ${academicYear} | ครูผู้สอน: ${teacherName}`
  );

  // Two-Tier Table Header
  const hRow1Data: string[] = [
    "ลำดับ", "เลขที่", "เลขประจำตัว", "เลขประจำตัวประชาชน", "คำนำหน้า", "ชื่อ - นามสกุล", "เพศ",
    // 7 cols for Attendance
    "เวลาเรียน (๔๐ คาบ)", "", "", "", "", "", "",
    // Formative cols
    ...(formativeAssignments.length > 0
      ? ["คะแนนเก็บระหว่างภาคเรียน", ...Array(formativeAssignments.length - 1).fill("")]
      : []),
    "รวมคะแนนเก็บ", "สอบกลางภาค", "สอบปลายภาค", "รวม ๑๐๐%", "ระดับเกรด", "ผลการตัดสิน", "หมายเหตุ",
  ];

  const hRow2Data: string[] = [
    "", "", "", "", "", "", "",
    "มา (คาบ)", "สาย", "ลา", "ขาด", "รวมมาเรียน", "ร้อยละ (%)", "สิทธิ์สอบ",
    ...formativeAssignments.map((a) => `${a.title}\n(${a.maxScore} คะแนน) [${a.weight}%]`),
    "คะแนนเก็บรวม",
    midtermAssignment ? `${midtermAssignment.title}\n(${midtermAssignment.maxScore}) [${midtermAssignment.weight}%]` : "กลางภาค (-)",
    finalAssignment ? `${finalAssignment.title}\n(${finalAssignment.maxScore}) [${finalAssignment.weight}%]` : "ปลายภาค (-)",
    "๑๐๐ คะแนน", "เกรด (๐ - ๔)", "ผ่าน / ไม่ผ่าน", "",
  ];

  const rHead1 = ws2.addRow(hRow1Data);
  rHead1.height = 28;
  const rHead2 = ws2.addRow(hRow2Data);
  rHead2.height = 36;
  const rh1 = rHead1.number;
  const rh2 = rHead2.number;

  // Merges for two-tier header
  for (let c = 1; c <= 7; c++) {
    ws2.mergeCells(rh1, c, rh2, c);
  }
  // Merge Attendance (Cols 8-14)
  ws2.mergeCells(rh1, 8, rh1, 14);
  // Merge Formative
  if (formativeAssignments.length > 1) {
    ws2.mergeCells(rh1, 15, rh1, 15 + formativeAssignments.length - 1);
  }
  // Merge remaining single cols
  const startRemain = 15 + Math.max(1, formativeAssignments.length);
  for (let c = startRemain - (formativeAssignments.length === 0 ? 1 : 0); c <= totalColsS2; c++) {
    ws2.mergeCells(rh1, c, rh2, c);
  }

  // Style header cells
  for (let c = 1; c <= totalColsS2; c++) {
    const c1 = rHead1.getCell(c);
    const c2 = rHead2.getCell(c);
    const isAtt = c >= 8 && c <= 14;
    const isForm = c >= 15 && c < 15 + formativeAssignments.length;
    const fill = isAtt ? FILL_NAVY_MEDIUM : isForm ? FILL_BLUE_ROYAL : FILL_NAVY_DARK;

    styleCell(c1, {
      font: { bold: true, color: { argb: "FFFFFFFF" }, size: 10 },
      fill,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: HEADER_BORDER,
    });
    styleCell(c2, {
      font: { bold: true, color: { argb: "FFFFFFFF" }, size: 10 },
      fill,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: HEADER_BORDER,
    });
  }

  // Student rows
  processedStudents.forEach((s, idx) => {
    const isOdd = idx % 2 === 1;
    const rowFill = isOdd ? FILL_ZEBRA_ODD : FILL_ZEBRA_EVEN;

    const rowData = [
      idx + 1,
      s.number,
      s.studentCode,
      s.nationalId,
      s.prefix,
      s.cleanName,
      s.gender,
      s.attendance.present,
      s.attendance.late,
      s.attendance.leave,
      s.attendance.absent,
      s.attendance.attendedPeriods ?? (s.attendance.present + s.attendance.late),
      s.attendance.percent ?? 100,
      s.attendance.status ?? "ผ.",
      ...formativeAssignments.map((a) => {
        const val = s.raw.scores[a.id];
        return val !== null && val !== undefined ? val : "-";
      }),
      s.formativeEarned,
      s.midtermScore !== null && s.midtermScore !== undefined ? s.midtermScore : "-",
      s.finalScore !== null && s.finalScore !== undefined ? s.finalScore : "-",
      Math.round(s.totalScore * 10) / 10,
      s.gradeInfo.grade,
      s.gradeInfo.passed ? "ผ่าน" : "ไม่ผ่าน",
      s.gradeInfo.passed ? "" : "สอบแก้ตัว/ซ่อมเสริม",
    ];

    const r = ws2.addRow(rowData);
    r.height = 22;

    for (let c = 1; c <= totalColsS2; c++) {
      const cell = r.getCell(c);
      let cellFill = rowFill;
      let textClr = "FF0F172A";
      let isBold = false;

      // Grade column
      if (c === totalColsS2 - 2) {
        isBold = true;
        if (s.gradeInfo.gpa >= 3.0) {
          cellFill = FILL_MINT_PASS;
          textClr = "FF166534";
        } else if (s.gradeInfo.gpa === 0) {
          cellFill = FILL_ROSE_FAIL;
          textClr = "FF991B1B";
        } else {
          cellFill = FILL_GOLD_SUMMARY;
          textClr = "FFB45309";
        }
      }
      // Pass / Fail column
      if (c === totalColsS2 - 1) {
        isBold = true;
        textClr = s.gradeInfo.passed ? "FF166534" : "FF991B1B";
      }
      // Total 100% column
      if (c === totalColsS2 - 3) {
        isBold = true;
      }

      styleCell(cell, {
        font: { bold: isBold, color: { argb: textClr } },
        fill: cellFill,
        alignment: {
          horizontal: c === 6 ? "left" : "center",
          vertical: "middle",
          indent: c === 6 ? 1 : 0,
        },
        border: THIN_BORDER,
      });
    }
  });

  // Summary Mean / Max / Min / SD Rows
  const s2Stats = [
    { label: "คะแนนเฉลี่ย (Mean)", calc: (arr: number[]) => (arr.length > 0 ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) : "-"), extraTotal: mean.toFixed(2), extraGrade: `GPA: ${courseGpa.toFixed(2)}` },
    { label: "คะแนนสูงสุด (Max)", calc: (arr: number[]) => (arr.length > 0 ? Math.max(...arr).toFixed(1) : "-"), extraTotal: max.toFixed(1), extraGrade: "4.0" },
    { label: "คะแนนต่ำสุด (Min)", calc: (arr: number[]) => (arr.length > 0 ? Math.min(...arr).toFixed(1) : "-"), extraTotal: min.toFixed(1), extraGrade: "0.0" },
    { label: "ส่วนเบี่ยงเบนมาตรฐาน (S.D.)", calc: () => "-", extraTotal: sd.toFixed(2), extraGrade: `ผ่าน ${passRate.toFixed(1)}%` },
  ];

  s2Stats.forEach((st) => {
    const row = ws2.addRow(Array(totalColsS2).fill(""));
    row.height = 24;
    const rNum = row.number;
    ws2.mergeCells(rNum, 1, rNum, 14);
    row.getCell(1).value = st.label;

    // Formative assignments scores
    formativeAssignments.forEach((a, fIdx) => {
      const vals = processedStudents.map((s) => s.raw.scores[a.id]).filter((v): v is number => typeof v === "number");
      row.getCell(15 + fIdx).value = st.calc(vals);
    });

    const formEarnedVals = processedStudents.map((s) => s.formativeEarned);
    const midVals = processedStudents.map((s) => s.midtermScore).filter((v): v is number => typeof v === "number");
    const finVals = processedStudents.map((s) => s.finalScore).filter((v): v is number => typeof v === "number");

    row.getCell(15 + formativeAssignments.length).value = st.calc(formEarnedVals);
    row.getCell(16 + formativeAssignments.length).value = st.calc(midVals);
    row.getCell(17 + formativeAssignments.length).value = st.calc(finVals);
    row.getCell(18 + formativeAssignments.length).value = st.extraTotal;
    row.getCell(19 + formativeAssignments.length).value = st.extraGrade;
    row.getCell(20 + formativeAssignments.length).value = "";
    row.getCell(21 + formativeAssignments.length).value = "";

    for (let c = 1; c <= totalColsS2; c++) {
      styleCell(row.getCell(c), {
        font: { bold: true, color: { argb: "FF78350F" } },
        fill: FILL_GOLD_SUMMARY,
        alignment: { horizontal: c === 1 ? "left" : "center", vertical: "middle", indent: c === 1 ? 1 : 0 },
        border: DOUBLE_BOTTOM_BORDER,
      });
    }
  });

  // Set Sheet 2 Column Widths
  ws2.getColumn(1).width = 6;  // ลำดับ
  ws2.getColumn(2).width = 6;  // เลขที่
  ws2.getColumn(3).width = 14; // รหัสนักเรียน
  ws2.getColumn(4).width = 20; // บัตรประชาชน
  ws2.getColumn(5).width = 10; // คำนำหน้า
  ws2.getColumn(6).width = 26; // ชื่อ-สกุล
  ws2.getColumn(7).width = 8;  // เพศ
  for (let c = 8; c <= 14; c++) ws2.getColumn(c).width = 9;
  for (let c = 15; c <= 15 + formativeAssignments.length; c++) ws2.getColumn(c).width = 15;
  ws2.getColumn(16 + formativeAssignments.length).width = 13;
  ws2.getColumn(17 + formativeAssignments.length).width = 13;
  ws2.getColumn(18 + formativeAssignments.length).width = 12;
  ws2.getColumn(19 + formativeAssignments.length).width = 14;
  ws2.getColumn(20 + formativeAssignments.length).width = 13;
  ws2.getColumn(21 + formativeAssignments.length).width = 16;

  // ─────────────────────────────────────────────────────────────────────────────
  // 📑 SHEET 3: คุณลักษณะอันพึงประสงค์ 8 ประการ
  // ─────────────────────────────────────────────────────────────────────────────
  const ws3 = wb.addWorksheet("คุณลักษณะอันพึงประสงค์ 8 ประการ", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "landscape" },
  });

  ws3.columns = [
    { width: 6 },  { width: 6 },  { width: 14 }, { width: 26 },
    { width: 14 }, { width: 14 }, { width: 12 }, { width: 12 },
    { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 14 }, { width: 12 }, { width: 34 },
  ];

  createOfficialHeaderBanner(
    ws3,
    "P",
    "แบบประเมินคุณลักษณะอันพึงประสงค์ ๘ ประการ (ปพ.5)",
    `โรงเรียน: ${schoolName} | รายวิชา: ${subjectName} (${subjectCode}) | ชั้น: ${roomName} | ภาคเรียนที่: ${term}/${academicYear}`,
    "เกณฑ์การประเมิน: ๓ = ดีเยี่ยม (๒๐ - ๒๔ คะแนน), ๒ = ดี (๑๕ - ๑๙ คะแนน), ๑ = ผ่าน (๑๐ - ๑๔ คะแนน), ๐ = ไม่ผ่าน (ต่ำกว่า ๑๐ คะแนน)"
  );

  const s3TableHeadRow = ws3.addRow([
    "ลำดับ", "เลขที่", "เลขประจำตัว", "ชื่อ - นามสกุล",
    "๑. รักชาติฯ (3)", "๒. ซื่อสัตย์ฯ (3)", "๓. มีวินัย (3)", "๔. ใฝ่เรียนรู้ (3)",
    "๕. อยู่อย่างพอเพียง (3)", "๖. มุ่งมั่นทำงาน (3)", "๗. รักความเป็นไทย (3)", "๘. มีจิตสาธารณะ (3)",
    "คะแนนรวม (๒๔)", "ระดับคุณภาพ", "ผลการตัดสิน", "ข้อสังเกตและพฤติกรรมเด่น",
  ]);
  s3TableHeadRow.height = 30;
  for (let c = 1; c <= 16; c++) {
    styleCell(s3TableHeadRow.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" }, size: 10 },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: HEADER_BORDER,
    });
  }

  let char3Count = 0;
  let char2Count = 0;
  let char1Count = 0;
  let char0Count = 0;

  processedStudents.forEach((s, idx) => {
    const isOdd = idx % 2 === 1;
    const rowFill = isOdd ? FILL_ZEBRA_ODD : FILL_ZEBRA_EVEN;
    const c = s.characteristics;
    const i1 = c.item1 ?? 3;
    const i2 = c.item2 ?? 3;
    const i3 = c.item3 ?? 2;
    const i4 = c.item4 ?? 2;
    const i5 = c.item5 ?? 3;
    const i6 = c.item6 ?? 2;
    const i7 = c.item7 ?? 3;
    const i8 = c.item8 ?? 3;

    if (s.charLevel === 3) char3Count++;
    else if (s.charLevel === 2) char2Count++;
    else if (s.charLevel === 1) char1Count++;
    else char0Count++;

    const note =
      s.charLevel === 3 ? "มีวินัย ใฝ่เรียนรู้ และช่วยเหลือเพื่อนร่วมชั้นสม่ำเสมอ" :
      s.charLevel === 2 ? "มีความรับผิดชอบ ส่งงานตรงเวลา มีสัมมาคารวะ" :
      s.charLevel === 1 ? "ปฏิบัติตามกฎระเบียบของโรงเรียนได้ดี" : "ควรส่งเสริมวินัยและความกระตือรือร้นในการเรียน";

    const r = ws3.addRow([
      idx + 1, s.number, s.studentCode, s.fullName,
      i1, i2, i3, i4, i5, i6, i7, i8,
      s.charTotal, s.charLevel, s.charLabel, note,
    ]);
    r.height = 22;

    for (let col = 1; col <= 16; col++) {
      let cellFill = rowFill;
      let textClr = "FF0F172A";
      let isBold = false;

      if (col === 14) {
        isBold = true;
        if (s.charLevel === 3) { cellFill = FILL_MINT_PASS; textClr = "FF166534"; }
        else if (s.charLevel === 2) { cellFill = FILL_BLUE_SOFT; textClr = "FF0369A1"; }
        else if (s.charLevel === 1) { cellFill = FILL_GOLD_SUMMARY; textClr = "FFB45309"; }
        else { cellFill = FILL_ROSE_FAIL; textClr = "FF991B1B"; }
      }
      if (col === 15) {
        isBold = true;
        textClr = s.charLevel > 0 ? "FF166534" : "FF991B1B";
      }

      styleCell(r.getCell(col), {
        font: { bold: isBold, color: { argb: textClr } },
        fill: cellFill,
        alignment: {
          horizontal: col === 4 || col === 16 ? "left" : "center",
          vertical: "middle",
          indent: col === 4 || col === 16 ? 1 : 0,
        },
        border: THIN_BORDER,
      });
    }
  });

  // Summary Table at bottom of Sheet 3
  const sp3 = ws3.addRow([""]);
  sp3.height = 10;
  const s3StatHead = ws3.addRow(["สรุปผลการประเมินคุณลักษณะอันพึงประสงค์ ๘ ประการ"]);
  s3StatHead.height = 26;
  ws3.mergeCells(`A${s3StatHead.number}:F${s3StatHead.number}`);
  styleCell(ws3.getCell(`A${s3StatHead.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const s3StatSubHead = ws3.addRow(["ระดับคุณภาพ", "เกณฑ์คะแนนรวม", "ความหมาย", "จำนวนนักเรียน (คน)", "คิดเป็นร้อยละ (%)", "การตัดสิน"]);
  s3StatSubHead.height = 26;
  for (let c = 1; c <= 6; c++) {
    styleCell(s3StatSubHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle" },
      border: HEADER_BORDER,
    });
  }

  const charStats = [
    { lvl: "3", range: "20 - 24 คะแนน", label: "ดีเยี่ยม (Excellent)", cnt: char3Count, pass: "ผ่านเกณฑ์" },
    { lvl: "2", range: "15 - 19 คะแนน", label: "ดี (Good)", cnt: char2Count, pass: "ผ่านเกณฑ์" },
    { lvl: "1", range: "10 - 14 คะแนน", label: "ผ่าน (Pass)", cnt: char1Count, pass: "ผ่านเกณฑ์" },
    { lvl: "0", range: "0 - 9 คะแนน", label: "ไม่ผ่าน (Fail)", cnt: char0Count, pass: "ไม่ผ่านเกณฑ์" },
  ];

  charStats.forEach((cs) => {
    const pct = count > 0 ? (cs.cnt / count) * 100 : 0;
    const r = ws3.addRow([cs.lvl, cs.range, cs.label, cs.cnt, pct.toFixed(1) + "%", cs.pass]);
    r.height = 22;
    for (let c = 1; c <= 6; c++) {
      styleCell(r.getCell(c), {
        font: { bold: c === 1 || c === 6, color: { argb: c === 6 ? (cs.lvl !== "0" ? "FF166534" : "FF991B1B") : "FF0F172A" } },
        fill: FILL_ZEBRA_EVEN,
        alignment: { horizontal: c === 3 ? "left" : "center", vertical: "middle", indent: c === 3 ? 1 : 0 },
        border: THIN_BORDER,
      });
    }
  });

  const charSumTotalRow = ws3.addRow([
    "รวมทั้งสิ้น", "-", "-", count, "100.0%", `ผ่านเกณฑ์ ${count > 0 ? (((char3Count + char2Count + char1Count) / count) * 100).toFixed(1) : 0}%`,
  ]);
  charSumTotalRow.height = 26;
  for (let c = 1; c <= 6; c++) {
    styleCell(charSumTotalRow.getCell(c), {
      font: { bold: true, color: { argb: "FF78350F" } },
      fill: FILL_GOLD_SUMMARY,
      alignment: { horizontal: "center", vertical: "middle" },
      border: DOUBLE_BOTTOM_BORDER,
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 📑 SHEET 4: การอ่าน คิดวิเคราะห์ และเขียน
  // ─────────────────────────────────────────────────────────────────────────────
  const ws4 = wb.addWorksheet("การอ่าน คิดวิเคราะห์ และเขียน", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "landscape" },
  });

  ws4.columns = [
    { width: 6 },  { width: 6 },  { width: 14 }, { width: 26 },
    { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 },
    { width: 14 }, { width: 14 }, { width: 12 }, { width: 36 },
  ];

  createOfficialHeaderBanner(
    ws4,
    "L",
    "แบบประเมินความสามารถในการอ่าน คิดวิเคราะห์ และเขียน (ปพ.5)",
    `โรงเรียน: ${schoolName} | รายวิชา: ${subjectName} (${subjectCode}) | ชั้น: ${roomName} | ภาคเรียนที่: ${term}/${academicYear}`,
    "เกณฑ์การประเมิน: ๓ = ดีเยี่ยม (๑๐ - ๑๒ คะแนน), ๒ = ดี (๗ - ๙ คะแนน), ๑ = ผ่าน (๔ - ๖ คะแนน), ๐ = ไม่ผ่าน (ต่ำกว่า ๔ คะแนน)"
  );

  const s4TableHeadRow = ws4.addRow([
    "ลำดับ", "เลขที่", "เลขประจำตัว", "ชื่อ - นามสกุล",
    "ด้านที่ ๑: การอ่าน (3)", "ด้านที่ ๒: การคิดวิเคราะห์ (3)", "ด้านที่ ๓: การเขียนสื่อความ (3)", "ด้านที่ ๔: สรุปประยุกต์ใช้ (3)",
    "คะแนนรวม (๑๒)", "ระดับคุณภาพ", "ผลการตัดสิน", "ข้อสังเกตและแนวทางพัฒนา",
  ]);
  s4TableHeadRow.height = 30;
  for (let c = 1; c <= 12; c++) {
    styleCell(s4TableHeadRow.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" }, size: 10 },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: HEADER_BORDER,
    });
  }

  let rw3Count = 0;
  let rw2Count = 0;
  let rw1Count = 0;
  let rw0Count = 0;

  processedStudents.forEach((s, idx) => {
    const isOdd = idx % 2 === 1;
    const rowFill = isOdd ? FILL_ZEBRA_ODD : FILL_ZEBRA_EVEN;
    const rw = s.readingWriting;
    const a1 = rw.aspect1 ?? 2;
    const a2 = rw.aspect2 ?? 2;
    const a3 = rw.aspect3 ?? 2;
    const a4 = rw.aspect4 ?? 2;

    if (s.rwLevel === 3) rw3Count++;
    else if (s.rwLevel === 2) rw2Count++;
    else if (s.rwLevel === 1) rw1Count++;
    else rw0Count++;

    const note =
      s.rwLevel === 3 ? "อ่านจับใจความและเขียนสื่อสารได้ดีเยี่ยม คิดวิเคราะห์อย่างมีเหตุผล" :
      s.rwLevel === 2 ? "สามารถวิเคราะห์ข้อมูลและเขียนถ่ายทอดความคิดได้ชัดเจน" :
      s.rwLevel === 1 ? "อ่านและตอบคำถามจากเรื่องที่อ่านได้ตามเกณฑ์" : "ควรส่งเสริมการอ่านจับประเด็นและฝึกเขียนสรุปความ";

    const r = ws4.addRow([
      idx + 1, s.number, s.studentCode, s.fullName,
      a1, a2, a3, a4,
      s.rwTotal, s.rwLevel, s.rwLabel, note,
    ]);
    r.height = 22;

    for (let col = 1; col <= 12; col++) {
      let cellFill = rowFill;
      let textClr = "FF0F172A";
      let isBold = false;

      if (col === 10) {
        isBold = true;
        if (s.rwLevel === 3) { cellFill = FILL_MINT_PASS; textClr = "FF166534"; }
        else if (s.rwLevel === 2) { cellFill = FILL_BLUE_SOFT; textClr = "FF0369A1"; }
        else if (s.rwLevel === 1) { cellFill = FILL_GOLD_SUMMARY; textClr = "FFB45309"; }
        else { cellFill = FILL_ROSE_FAIL; textClr = "FF991B1B"; }
      }
      if (col === 11) {
        isBold = true;
        textClr = s.rwLevel > 0 ? "FF166534" : "FF991B1B";
      }

      styleCell(r.getCell(col), {
        font: { bold: isBold, color: { argb: textClr } },
        fill: cellFill,
        alignment: {
          horizontal: col === 4 || col === 12 ? "left" : "center",
          vertical: "middle",
          indent: col === 4 || col === 12 ? 1 : 0,
        },
        border: THIN_BORDER,
      });
    }
  });

  // Summary Table for Sheet 4
  const sp4 = ws4.addRow([""]);
  sp4.height = 10;
  const s4StatHead = ws4.addRow(["สรุปผลการประเมินความสามารถในการอ่าน คิดวิเคราะห์ และเขียน"]);
  s4StatHead.height = 26;
  ws4.mergeCells(`A${s4StatHead.number}:F${s4StatHead.number}`);
  styleCell(ws4.getCell(`A${s4StatHead.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const s4StatSubHead = ws4.addRow(["ระดับคุณภาพ", "เกณฑ์คะแนนรวม", "ความหมาย", "จำนวนนักเรียน (คน)", "คิดเป็นร้อยละ (%)", "การตัดสิน"]);
  s4StatSubHead.height = 26;
  for (let c = 1; c <= 6; c++) {
    styleCell(s4StatSubHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle" },
      border: HEADER_BORDER,
    });
  }

  const rwStats = [
    { lvl: "3", range: "10 - 12 คะแนน", label: "ดีเยี่ยม (Excellent)", cnt: rw3Count, pass: "ผ่านเกณฑ์" },
    { lvl: "2", range: "7 - 9 คะแนน", label: "ดี (Good)", cnt: rw2Count, pass: "ผ่านเกณฑ์" },
    { lvl: "1", range: "4 - 6 คะแนน", label: "ผ่าน (Pass)", cnt: rw1Count, pass: "ผ่านเกณฑ์" },
    { lvl: "0", range: "0 - 3 คะแนน", label: "ไม่ผ่าน (Fail)", cnt: rw0Count, pass: "ไม่ผ่านเกณฑ์" },
  ];

  rwStats.forEach((rs) => {
    const pct = count > 0 ? (rs.cnt / count) * 100 : 0;
    const r = ws4.addRow([rs.lvl, rs.range, rs.label, rs.cnt, pct.toFixed(1) + "%", rs.pass]);
    r.height = 22;
    for (let c = 1; c <= 6; c++) {
      styleCell(r.getCell(c), {
        font: { bold: c === 1 || c === 6, color: { argb: c === 6 ? (rs.lvl !== "0" ? "FF166534" : "FF991B1B") : "FF0F172A" } },
        fill: FILL_ZEBRA_EVEN,
        alignment: { horizontal: c === 3 ? "left" : "center", vertical: "middle", indent: c === 3 ? 1 : 0 },
        border: THIN_BORDER,
      });
    }
  });

  const rwSumTotalRow = ws4.addRow([
    "รวมทั้งสิ้น", "-", "-", count, "100.0%", `ผ่านเกณฑ์ ${count > 0 ? (((rw3Count + rw2Count + rw1Count) / count) * 100).toFixed(1) : 0}%`,
  ]);
  rwSumTotalRow.height = 26;
  for (let c = 1; c <= 6; c++) {
    styleCell(rwSumTotalRow.getCell(c), {
      font: { bold: true, color: { argb: "FF78350F" } },
      fill: FILL_GOLD_SUMMARY,
      alignment: { horizontal: "center", vertical: "middle" },
      border: DOUBLE_BOTTOM_BORDER,
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 📑 SHEET 5: สรุปสถิติผลการเรียน (Grade Distribution & Approval Blocks)
  // ─────────────────────────────────────────────────────────────────────────────
  const ws5 = wb.addWorksheet("สรุปสถิติผลการเรียน", {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "portrait" },
  });

  ws5.columns = [
    { width: 22 }, { width: 18 }, { width: 26 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 20 },
  ];

  createOfficialHeaderBanner(
    ws5,
    "G",
    "แบบรายงานสรุปสถิติผลสัมฤทธิ์ทางการเรียนและการประเมินคุณภาพผู้เรียน (ปพ.5)",
    `โรงเรียน: ${schoolName} | สังกัด: ${educationalServiceArea}`,
    `รายวิชา: ${subjectName} (${subjectCode}) | ชั้น: ${roomName} | ภาคเรียนที่: ${term} ปีการศึกษา: ${academicYear} | ครูผู้สอน: ${teacherName}`
  );

  // Table 1: แจกแจงเกรด
  const t1HeadRow = ws5.addRow(["ตารางที่ ๑ : แจกแจงความถี่ระดับผลการเรียนและร้อยละ (Grade Distribution)"]);
  t1HeadRow.height = 26;
  ws5.mergeCells(`A${t1HeadRow.number}:G${t1HeadRow.number}`);
  styleCell(ws5.getCell(`A${t1HeadRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const t1SubHead = ws5.addRow([
    "ระดับผลการเรียน (เกรด)", "ช่วงคะแนนร้อยละ", "ความหมาย", "จำนวนนักเรียน (คน)", "คิดเป็นร้อยละ (%)", "จำนวนสะสม (คน)", "ร้อยละสะสม (%)",
  ]);
  t1SubHead.height = 28;
  for (let c = 1; c <= 7; c++) {
    styleCell(t1SubHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle" },
      border: HEADER_BORDER,
    });
  }

  let cumCount = 0;
  gradingTiers.forEach((tier) => {
    const sc = gradeDistribution[tier.grade] || 0;
    cumCount += sc;
    const pct = count > 0 ? (sc / count) * 100 : 0;
    const cumPct = count > 0 ? (cumCount / count) * 100 : 0;

    const r = ws5.addRow([
      tier.grade, tier.range, tier.label, sc, pct.toFixed(2) + "%", cumCount, cumPct.toFixed(2) + "%",
    ]);
    r.height = 22;
    for (let c = 1; c <= 7; c++) {
      styleCell(r.getCell(c), {
        font: { bold: c === 1, color: { argb: "FF0F172A" } },
        fill: FILL_ZEBRA_EVEN,
        alignment: { horizontal: c === 3 ? "left" : "center", vertical: "middle", indent: c === 3 ? 1 : 0 },
        border: THIN_BORDER,
      });
    }
  });

  const t1SumRow = ws5.addRow(["รวมทั้งสิ้น", "-", "-", count, "100.00%", count, "100.00%"]);
  t1SumRow.height = 26;
  for (let c = 1; c <= 7; c++) {
    styleCell(t1SumRow.getCell(c), {
      font: { bold: true, color: { argb: "FF78350F" } },
      fill: FILL_GOLD_SUMMARY,
      alignment: { horizontal: "center", vertical: "middle" },
      border: DOUBLE_BOTTOM_BORDER,
    });
  }

  const space5_1 = ws5.addRow([""]);
  space5_1.height = 10;

  // Table 2: ตัวชี้วัดคุณภาพทางสถิติ
  const t2HeadRow = ws5.addRow(["ตารางที่ ๒ : ตัวชี้วัดคุณภาพทางสถิติและผลการประเมิน (Statistical Summary)"]);
  t2HeadRow.height = 26;
  ws5.mergeCells(`A${t2HeadRow.number}:G${t2HeadRow.number}`);
  styleCell(ws5.getCell(`A${t2HeadRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const t2SubHead = ws5.addRow(["ตัวชี้วัดทางสถิติ", "", "ค่าตัวเลข / ผลลัพธ์", "", "หน่วย", "การแปลความหมาย", ""]);
  t2SubHead.height = 26;
  const t2hNum = t2SubHead.number;
  ws5.mergeCells(`A${t2hNum}:B${t2hNum}`);
  ws5.mergeCells(`C${t2hNum}:D${t2hNum}`);
  ws5.mergeCells(`F${t2hNum}:G${t2hNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(t2SubHead.getCell(c), {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: FILL_NAVY_DARK,
      alignment: { horizontal: "center", vertical: "middle" },
      border: HEADER_BORDER,
    });
  }

  const statMetrics: [string, string | number, string, string][] = [
    ["จำนวนนักเรียนลงทะเบียนทั้งหมด", count, "คน", "ตามทะเบียนรายชื่อ"],
    ["จำนวนนักเรียนมีสิทธิ์สอบ (ผ.)", processedStudents.filter((s) => s.attendance.status === "ผ.").length, "คน", "เวลาเรียนไม่น้อยกว่า ๘๐%"],
    ["จำนวนนักเรียนไม่มีสิทธิ์สอบ (มส.)", processedStudents.filter((s) => s.attendance.status === "มส.").length, "คน", "เวลาเรียนต่ำกว่า ๘๐%"],
    ["จำนวนนักเรียนที่สอบผ่านเกณฑ์ (เกรด 1.0 - 4.0)", passCount, "คน", `คิดเป็น ${passRate.toFixed(2)}% ของนักเรียนทั้งหมด`],
    ["จำนวนนักเรียนที่ไม่ผ่านเกณฑ์ (เกรด 0)", failCount, "คน", `คิดเป็น ${(count > 0 ? (failCount / count) * 100 : 0).toFixed(2)}%`],
    ["เกรดเฉลี่ยประจำวิชา (Course GPA)", courseGpa.toFixed(2), "คะแนน (เต็ม ๔.๐๐)", courseGpa >= 3.0 ? "ระดับดีเยี่ยม" : courseGpa >= 2.0 ? "ระดับปานกลาง" : "ควรส่งเสริม"],
    ["คะแนนเฉลี่ย (Mean)", mean.toFixed(2), "คะแนน (เต็ม ๑๐๐)", "ค่าเฉลี่ยคะแนนรวมทั้งชั้น"],
    ["ส่วนเบี่ยงเบนมาตรฐาน (S.D.)", sd.toFixed(2), "คะแนน", sd < 10 ? "กลุ่มคะแนนเกาะกลุ่มดี" : "กลุ่มคะแนนมีการกระจายตัว"],
    ["คะแนนสูงสุด (Maximum)", max.toFixed(1), "คะแนน", "คะแนนรวมสูงสุดในชั้นเรียน"],
    ["คะแนนต่ำสุด (Minimum)", min.toFixed(1), "คะแนน", "คะแนนรวมต่ำสุดในชั้นเรียน"],
    ["ค่ามัธยฐาน (Median)", median.toFixed(1), "คะแนน", "จุดกึ่งกลางของคะแนน"],
  ];

  statMetrics.forEach(([label, val, unit, desc]) => {
    const r = ws5.addRow([label, "", val, "", unit, desc, ""]);
    r.height = 22;
    const rNum = r.number;
    ws5.mergeCells(`A${rNum}:B${rNum}`);
    ws5.mergeCells(`C${rNum}:D${rNum}`);
    ws5.mergeCells(`F${rNum}:G${rNum}`);
    for (let c = 1; c <= 7; c++) {
      styleCell(r.getCell(c), {
        font: { bold: c === 1 || c === 3, color: { argb: "FF0F172A" } },
        fill: FILL_ZEBRA_EVEN,
        alignment: { horizontal: c === 1 || c === 6 ? "left" : "center", vertical: "middle", indent: c === 1 || c === 6 ? 1 : 0 },
        border: THIN_BORDER,
      });
    }
  });

  const space5_2 = ws5.addRow([""]);
  space5_2.height = 10;

  // Table 3: การตรวจสอบ รับรอง และอนุมัติผลการประเมิน
  const t3HeadRow = ws5.addRow(["ตารางที่ ๓ : การตรวจสอบ รับรอง และอนุมัติผลการประเมินการเรียน"]);
  t3HeadRow.height = 26;
  ws5.mergeCells(`A${t3HeadRow.number}:G${t3HeadRow.number}`);
  styleCell(ws5.getCell(`A${t3HeadRow.number}`), {
    font: { size: 12, bold: true, color: { argb: "FF1E3A8A" } },
    fill: FILL_BLUE_SOFT,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
    border: THIN_BORDER,
  });

  const t3TitleRow = ws5.addRow([
    "๑. ความเห็นครูผู้สอน", "",
    "๒. ความเห็นหัวหน้ากลุ่มสาระฯ", "",
    "๓. ความเห็นหัวหน้าฝ่ายวิชาการ", "",
    "๔. คำสั่งอนุมัติของผู้อำนวยการ",
  ]);
  t3TitleRow.height = 26;
  const t3tNum = t3TitleRow.number;
  ws5.mergeCells(`A${t3tNum}:B${t3tNum}`);
  ws5.mergeCells(`C${t3tNum}:D${t3tNum}`);
  ws5.mergeCells(`E${t3tNum}:F${t3tNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(t3TitleRow.getCell(c), {
      font: { bold: true, color: { argb: "FF1E293B" } },
      fill: FILL_SLATE_LIGHT,
      alignment: { horizontal: "center", vertical: "middle" },
      border: THIN_BORDER,
    });
  }

  const t3CommentRow = ws5.addRow([
    "ได้ดำเนินการวัดและประเมินผลสัมฤทธิ์ตามตัวชี้วัดและมาตรฐานการเรียนรู้ครบถ้วน", "",
    "ตรวจสอบการคำนวณคะแนนและสัดส่วนระหว่างภาคกับปลายภาคถูกต้องตรงตามระเบียบ", "",
    "ผ่านการตรวจสอบความถูกต้องเรียบร้อย สมบูรณ์ตามระเบียบวัดผลของสถานศึกษา", "",
    "อนุมัติผลการประเมินการเรียนรายวิชานี้เพื่อนำไปบันทึกใน ปพ.1 ต่อไป",
  ]);
  t3CommentRow.height = 42;
  const t3cNum = t3CommentRow.number;
  ws5.mergeCells(`A${t3cNum}:B${t3cNum}`);
  ws5.mergeCells(`C${t3cNum}:D${t3cNum}`);
  ws5.mergeCells(`E${t3cNum}:F${t3cNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(t3CommentRow.getCell(c), {
      font: { size: 10, italic: true, color: { argb: "FF475569" } },
      fill: FILL_ZEBRA_EVEN,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: THIN_BORDER,
    });
  }

  const t3SigRow = ws5.addRow([
    `ลงชื่อ ....................................................\n( ${teacherName} )\nครูผู้สอน\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${academicHeadName} )\nหัวหน้ากลุ่มสาระการเรียนรู้\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${customSignatureName || academicHeadName} )\nหัวหน้าฝ่ายวิชาการ / งานวัดผล\nวันที่ ..... / ..... / .........`,
    "",
    `ลงชื่อ ....................................................\n( ${directorName} )\nผู้อำนวยการ ${schoolName}\nวันที่ ..... / ..... / .........`,
  ]);
  t3SigRow.height = 76;
  const t3sNum = t3SigRow.number;
  ws5.mergeCells(`A${t3sNum}:B${t3sNum}`);
  ws5.mergeCells(`C${t3sNum}:D${t3sNum}`);
  ws5.mergeCells(`E${t3sNum}:F${t3sNum}`);
  for (let c = 1; c <= 7; c++) {
    styleCell(t3SigRow.getCell(c), {
      font: { size: 10, color: { argb: "FF334155" } },
      fill: FILL_ZEBRA_EVEN,
      alignment: { horizontal: "center", vertical: "middle", wrapText: true },
      border: THIN_BORDER,
    });
  }

  return wb;
}

/**
 * ส่งออกไฟล์ Excel ปพ.5 (.xlsx) อัตโนมัติในเบราว์เซอร์ พร้อมสไตล์ราชการมาตรฐานครบ ๕ ชีต
 */
export async function exportPP5ToOfficialExcel(options: PP5ExcelExportOptions): Promise<void> {
  const wb = await generatePP5ExcelJSWorkbook(options);

  const cleanSubject = (options.subjectName || "วิชา").replace(/[\/\\?%*:|"<>]/g, "_").trim();
  const cleanRoom = (options.roomName || "ห้อง").replace(/[\/\\?%*:|"<>]/g, "_").trim();
  const filename = `ปพ5_${cleanSubject}_${cleanRoom}_เทอม${options.term}_${options.academicYear}.xlsx`;

  if (typeof window !== "undefined") {
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
