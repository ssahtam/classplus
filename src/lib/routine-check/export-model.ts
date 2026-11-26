// 📌 หน้าที่: แบบเอกสารส่งออกบันทึกประจำวัน (SYSTEM-11 / R6) — ฟังก์ชันล้วน แปลง snapshot ของรายงานเป็นโครงเอกสารกลาง
// - หนึ่ง snapshot → หนึ่ง DocModel → ทุกไฟล์ (XLSX / DOCX / หน้าพิมพ์ A4) ใช้ค่าเดียวกัน ยอดจึงตรงกับหน้าจอ
// - ยอดทั้งหมดมาจาก RoutineReport (summarizePresence/summarizeRoutine เดิม) — ไม่มีสูตรใหม่ในไฟล์นี้
// - แบบทั่วไปสำหรับสถานศึกษา ปรับได้ ไม่อ้างว่าเป็นแบบราชการ · ข้อมูลที่ไม่มีเว้นว่าง ไม่แต่งชื่อ/ลายเซ็น/คำอนุมัติ
import {
  PERCENT_BASIS_TEXT,
  currentName,
  formatThaiDate,
  summarizePresence,
  summarizeRoutine,
  type ActivityKind,
  type CheckDay,
  type CheckMark,
  type CheckRound,
  type RoutineActivity,
} from "./domain";
import type { DayActivityResult, RoutineReport } from "./report";
import { markText, sourceLabel } from "./workspace";

export type ExportForm = "daily" | "range" | "summary";
export const EXPORT_FORM_LABEL: Record<ExportForm, string> = {
  daily: "แบบบันทึกรายวัน",
  range: "แบบบันทึกรายเดือน/ช่วงวัน (กิจกรรมเดียว)",
  summary: "สรุปหลายกิจกรรม",
};

export interface ExportHeaderInput {
  /** ค่าที่ครูกรอกไว้ในโปรไฟล์/กรอกเฉพาะการส่งออก — ว่าง = เว้นว่างในเอกสาร */
  schoolName: string;
  preparer: string;
}

export interface ExportStudent {
  id: string;
  number: number;
  name: string;
}

/** ข้อมูลทั้งหมดที่ใช้สร้างเอกสาร ณ ตอนกดสร้าง (ไม่อ่าน storage ซ้ำระหว่างสร้างไฟล์) */
export interface ExportSnapshot {
  /** บัญชี|ห้อง|ช่วงวัน|แบบ|กิจกรรม|วัน — ใช้ตรวจว่าบริบทยังเป็นเดิมก่อนดาวน์โหลด */
  key: string;
  createdAt: string;
  form: ExportForm;
  room: { id: string; roomName: string; subjectName: string };
  range: { from: string; to: string };
  /** แบบรายวัน */
  date: string | null;
  /** แบบรายวัน/ช่วงวัน: null = ทุกกิจกรรม (รายวัน) */
  activityId: string | null;
  includeDrafts: boolean;
  header: ExportHeaderInput;
  report: RoutineReport;
  days: CheckDay[];
  activities: RoutineActivity[];
  /** รายชื่อที่ตรวจแล้ว ณ ตอนส่งออก (ใช้แสดงชื่อเท่านั้น) */
  students: ExportStudent[];
}

export type CellValue = string | number | Date | null;
export interface DocColumn {
  key: string;
  label: string;
  /** ความกว้างสัมพัทธ์ */
  width: number;
  align?: "left" | "center" | "right";
  kind?: "text" | "number" | "date";
  /** คอลัมน์ที่ซ้ำทุกชุดเมื่อแบ่งตารางกว้าง (เลขที่/ชื่อ) */
  sticky?: boolean;
}
export interface DocTable {
  columns: DocColumn[];
  rows: Array<Record<string, CellValue>>;
  /** แถวสรุปท้ายตาราง */
  footRows?: Array<Record<string, CellValue>>;
}
export interface DocSection {
  title: string;
  badges: string[];
  notes: string[];
  table: DocTable | null;
}
export interface DocModel {
  form: ExportForm;
  title: string;
  orientation: "portrait" | "landscape";
  headerLines: Array<[string, string]>;
  sections: DocSection[];
  legend: string[];
  footnotes: string[];
  signatures: string[];
  fileBase: string;
  generatedAt: string;
}

export const DOC_SOURCE_NOTE = "ที่มา: บันทึกประจำวันในเครื่องนี้ของบัญชีผู้จัดทำ (ยังไม่ซิงค์คลาวด์) · นับเฉพาะผลที่ครูยืนยันแล้ว เว้นแต่ระบุว่าเป็นร่าง";
export const GENERIC_FORM_NOTE = "แบบทั่วไปสำหรับสถานศึกษา ปรับใช้ได้ — ไม่ใช่แบบฟอร์มราชการที่กำหนด";
const NAMES_NOTE = "ชื่อนักเรียนแสดงตามรายชื่อห้องที่ตรวจตอนสร้างเอกสาร — ผลและรายชื่อของแต่ละวันใช้ตามบันทึกของวันนั้น";

const LEGEND_PRESENCE = "ม = มา · ข = ขาด · ล = ลา · ย = ยกเว้น";
const LEGEND_ROUTINE = "✓ = ทำ · ✗ = ไม่ได้ทำ · ย = ยกเว้น";
const LEGEND_COMMON = [
  "– = ยังไม่เช็ค (ไม่ใช่ขาด/ไม่ได้ทำ)",
  "· = ไม่อยู่ในรายชื่อของวันนั้น (เช่น ย้ายเข้าภายหลัง/ย้ายออก)",
  "? = ไม่ทราบรายชื่อของวันนั้น (ข้อมูลเก่าที่ไม่มีประวัติรายชื่อ)",
  "วันที่ไม่มีบันทึก ไม่นับเป็นวันขาดหรือวันเรียน",
  "ยอดรวมหลายวันมีหน่วย “คน-วัน” (ไม่ใช่จำนวนนักเรียนไม่ซ้ำ)",
  `${PERCENT_BASIS_TEXT} · ร้อยละรวมคิดจากผลรวมตัวเศษ/ผลรวมตัวหาร (ไม่เฉลี่ยร้อยละรายวัน)`,
];
export const CELL_SYMBOL: Record<string, string> = {
  present: "ม",
  absent: "ข",
  leave: "ล",
  exempt: "ย",
  unchecked: "–",
  done: "✓",
  not_done: "✗",
  "not-in-roster": "·",
  "unknown-roster": "?",
};
const STATUS_COLUMNS: Record<"presence" | "routine", Array<[string, string]>> = {
  presence: [
    ["present", "มา"],
    ["absent", "ขาด"],
    ["leave", "ลา"],
    ["exempt", "ยกเว้น"],
    ["unchecked", "ยังไม่เช็ค"],
  ],
  routine: [
    ["done", "ทำ"],
    ["not_done", "ไม่ได้ทำ"],
    ["exempt", "ยกเว้น"],
    ["unchecked", "ยังไม่เช็ค"],
  ],
};
const groupOf = (kind: ActivityKind) => (kind === "routine" ? "routine" : "presence");
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}% (${n}/${d})` : "ไม่มีผลที่ใช้คิด");

export function formatThaiDateTime(iso: string): string {
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
const rangeText = (from: string, to: string) => (from === to ? formatThaiDate(from) : `${formatThaiDate(from)} – ${formatThaiDate(to)}`);
const safeFile = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, "_").replace(/_+/g, "_").slice(0, 60);

function studentLabel(map: Map<string, ExportStudent>, id: string) {
  const s = map.get(id);
  return s ? { number: s.number as number | null, name: s.name } : { number: null, name: `(ไม่อยู่ในรายชื่อห้องปัจจุบัน) รหัสในระบบ ${id.slice(0, 8)}` };
}
const sortIds = (map: Map<string, ExportStudent>, ids: string[]) =>
  [...ids].sort((a, b) => (map.get(a)?.number ?? 1e9) - (map.get(b)?.number ?? 1e9) || a.localeCompare(b));

function header(s: ExportSnapshot, activity: string, when: string): Array<[string, string]> {
  return [
    ["โรงเรียน", s.header.schoolName.trim()],
    ["ห้อง", s.room.roomName],
    ["วิชา", s.room.subjectName],
    ["กิจกรรม", activity],
    ["วันที่", when],
    ["ผู้จัดทำ", s.header.preparer.trim()],
    ["สร้างเอกสารเมื่อ", formatThaiDateTime(s.createdAt)],
  ];
}
const SIGNATURES = ["ผู้จัดทำ", "ผู้ตรวจสอบ"];

const LEAVE_TEXT: Record<string, string> = { sick: "ลาป่วย", personal: "ลากิจ", other: "ลาอื่น ๆ" };
/** ช่อง "ผล" = สถานะอย่างเดียว (รายละเอียดอยู่ช่องรายละเอียด ไม่ซ้ำกัน) */
function resultText(kind: ActivityKind, m: CheckMark | null): string {
  if (!m) return "ยังไม่เช็ค";
  if (m.status === "leave" && m.leaveType) return LEAVE_TEXT[m.leaveType];
  return markText(kind, { status: m.status });
}

function detailText(m: CheckMark | null): string {
  if (!m) return "";
  const parts: string[] = [];
  if (m.late) parts.push(m.arrivedAt ? `มาสาย ${m.arrivedAt} น.` : "มาสาย");
  if (m.leftEarly) parts.push(m.leftAt ? `กลับก่อน ${m.leftAt} น.` : "กลับก่อน");
  if (m.exemptReason) parts.push(`เหตุผล: ${m.exemptReason}`);
  if (m.note) parts.push(`หมายเหตุ: ${m.note}`);
  const src = sourceLabel(m);
  if (src) parts.push(`(${src})`);
  return parts.join(" · ");
}

/** แบบ A: รายวัน — กิจกรรม/รอบ รายชื่อ ผล รายละเอียด */
function dailyModel(s: ExportSnapshot): DocModel {
  const date = s.date!;
  const day = s.days.find((d) => d.date === date);
  const map = new Map(s.students.map((x) => [x.id, x]));
  const acts = s.report.activities.filter((a) => !s.activityId || a.activityId === s.activityId);
  const sections: DocSection[] = [];
  const quiet: string[] = [];
  for (const t of acts) {
    const r: DayActivityResult | undefined = s.report.daily[t.activityId]?.[date];
    if (!r || !day) continue;
    const a = s.activities.find((x) => x.id === t.activityId)!;
    if (r.status === "day-off") {
      const off = day.dayOff[t.activityId];
      quiet.push(`${r.name}: ไม่มีกิจกรรมวันนี้${off?.note ? ` (${off.note})` : ""}`);
      continue;
    }
    if (r.status === "no-record") {
      quiet.push(`${r.name}: ไม่มีบันทึก`);
      continue;
    }
    const rounds = day.rounds.filter((x) => x.activityId === t.activityId && (x.state === "confirmed" || s.includeDrafts));
    if (!rounds.length) {
      quiet.push(`${r.name}: มีแต่ร่าง ${r.draftRounds} รอบ — ยังไม่ยืนยัน (ไม่แสดงในเอกสารนี้)`);
      continue;
    }
    const multi = day.rounds.filter((x) => x.activityId === t.activityId).length > 1;
    for (const round of rounds) sections.push(roundSection(round, a, day, map, multi));
    if (r.status === "confirmed" && r.counts) {
      const g = groupOf(r.kind);
      const main = g === "routine" ? "done" : "present";
      const counts = STATUS_COLUMNS[g].map(([k, l]) => `${l} ${r.counts![k] ?? 0}`).join(" · ");
      sections.push({
        title: `สรุป${r.name}ของวันนี้ (ผลยืนยัน${multi ? " · นักเรียนหลายรอบนับครั้งเดียว" : ""})`,
        badges: [],
        notes: [
          `${counts} · ทั้งห้อง ${r.total ?? "ไม่ทราบรายชื่อ"} คน`,
          `ร้อยละ${g === "routine" ? "ทำ" : "มา"}: ${pct(r.counts[main] ?? 0, r.percent?.denominator ?? 0)}`,
          ...(r.roster?.note ? [r.roster.note] : []),
          ...(r.draftRounds ? [`มีร่าง ${r.draftRounds} รอบที่ไม่นับในสรุปนี้`] : []),
        ],
        table: null,
      });
    }
  }
  if (quiet.length) sections.push({ title: "กิจกรรมที่ไม่มีผลในวันนี้", badges: [], notes: quiet, table: null });
  const actName = s.activityId ? s.report.activities.find((a) => a.activityId === s.activityId)?.name ?? "" : "ทุกกิจกรรมของวัน";
  const presence = acts.some((a) => a.kind !== "routine");
  const routine = acts.some((a) => a.kind === "routine");
  return {
    form: "daily",
    title: `${EXPORT_FORM_LABEL.daily}${s.includeDrafts ? " (รวมร่างที่ยังไม่ยืนยัน แยกป้าย)" : ""}`,
    orientation: "portrait",
    headerLines: header(s, actName, formatThaiDate(date)),
    sections,
    legend: [...(presence ? ["ผลการมา: มา / ขาด / ลา (ป่วย/กิจ) / ยกเว้น / ยังไม่เช็ค"] : []), ...(routine ? ["ผลกิจวัตร: ทำ / ไม่ได้ทำ / ยกเว้น / ยังไม่เช็ค"] : []), ...LEGEND_COMMON.slice(0, 3)],
    footnotes: [DOC_SOURCE_NOTE, NAMES_NOTE, GENERIC_FORM_NOTE],
    signatures: SIGNATURES,
    fileBase: safeFile(`บันทึกรายวัน_${s.room.roomName}_${actName}_${date}`),
    generatedAt: s.createdAt,
  };
}

function roundSection(round: CheckRound, a: RoutineActivity, day: CheckDay, map: Map<string, ExportStudent>, multi: boolean): DocSection {
  const draft = round.state === "draft";
  const snapshot = round.roster.kind === "verified" ? round.roster.studentIds : [];
  const ids = sortIds(map, [...new Set([...snapshot, ...Object.keys(round.marks)])]);
  const inSnap = new Set(snapshot);
  const rows = ids.map((id) => {
    const who = studentLabel(map, id);
    const m = round.marks[id] ?? null;
    const outside = round.roster.kind === "verified" && !inSnap.has(id);
    return {
      number: who.number,
      name: who.name,
      result: outside ? `${resultText(round.activityKind, m)} (นอกรายชื่อของรอบ — ไม่นับ)` : resultText(round.activityKind, m),
      detail: detailText(m),
    };
  });
  // ยอดของรอบเดียว (ใช้ domain เดิม รวมร่างเมื่อรอบนี้เป็นร่าง)
  const single: CheckDay = { ...day, rounds: [round] };
  const g = groupOf(round.activityKind);
  const counts =
    g === "routine"
      ? summarizeRoutine(single, a, { includeDrafts: true }).counts
      : (summarizePresence(single, round.activityKind as "attendance" | "assembly", { includeDrafts: true }).counts as Record<string, number>);
  const c = counts as Record<string, number>;
  return {
    title: `${round.activityName}${multi ? ` · รอบ ${round.roundNo}` : ""}`,
    badges: draft ? ["ร่าง — ยังไม่ยืนยัน ไม่นับรวมยอด"] : [`ยืนยันแล้ว${round.confirmedAt ? ` ${formatThaiDateTime(round.confirmedAt)}` : ""}`],
    notes: [
      `ยอดของ${multi ? "รอบนี้" : "กิจกรรมนี้"}: ${STATUS_COLUMNS[g].map(([k, l]) => `${l} ${c[k] ?? 0}`).join(" · ")}`,
      ...(round.roster.kind === "unknown" ? [round.roster.note] : []),
      ...(round.origin.kind === "copied" ? [`คัดลอกจากผลวันที่ ${formatThaiDate(round.origin.fromDate)} แล้วครูยืนยันใหม่`] : []),
      ...(round.origin.kind === "legacy-unverified" ? ["นำเข้าจากข้อมูลเก่าที่ไม่ทราบที่มา"] : []),
    ],
    table: {
      columns: [
        { key: "number", label: "เลขที่", width: 8, align: "center", kind: "number" },
        { key: "name", label: "ชื่อ-นามสกุล", width: 38 },
        { key: "result", label: "ผล", width: 20 },
        { key: "detail", label: "รายละเอียด", width: 34 },
      ],
      rows,
    },
  };
}

/** แบบ B: รายเดือน/ช่วงวัน กิจกรรมเดียว — รายชื่อ × วันที่ พร้อมสรุป */
function rangeModel(s: ExportSnapshot): DocModel {
  const t = s.report.activities.find((a) => a.activityId === s.activityId)!;
  const g = groupOf(t.kind);
  const daily = s.report.daily[t.activityId];
  const map = new Map(s.students.map((x) => [x.id, x]));
  const confirmedDates = s.report.dates.filter((d) => daily[d].status === "confirmed");
  const list = (st: DayActivityResult["status"]) => s.report.dates.filter((d) => daily[d].status === st);
  const students = sortIds(map, (s.report.students[t.activityId] ?? []).map((x) => x.studentId)).map((id) => (s.report.students[t.activityId] ?? []).find((x) => x.studentId === id)!);
  const statusCols = STATUS_COLUMNS[g];
  const columns: DocColumn[] = [
    { key: "number", label: "เลขที่", width: 5, align: "center", kind: "number", sticky: true },
    { key: "name", label: "ชื่อ-นามสกุล", width: 20, sticky: true },
    ...confirmedDates.map((d) => ({ key: `d:${d}`, label: `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`, width: 5, align: "center" as const })),
    ...statusCols.map(([k, l]) => ({ key: `n:${k}`, label: `${l} (วัน)`, width: 5, align: "right" as const, kind: "number" as const })),
    { key: "n:outside", label: "ไม่อยู่ในรายชื่อ (วัน)", width: 6, align: "right", kind: "number" },
  ];
  const rows = students.map((st) => {
    const who = studentLabel(map, st.studentId);
    const row: Record<string, CellValue> = { number: who.number, name: who.name };
    for (const d of confirmedDates) row[`d:${d}`] = CELL_SYMBOL[st.cells[d]] ?? "";
    for (const [k] of statusCols) row[`n:${k}`] = st.byStatus[k] ?? 0;
    row["n:outside"] = st.notInRosterDays;
    return row;
  });
  const main = g === "routine" ? "done" : "present";
  const dayCount: Record<string, CellValue> = { number: null, name: `${g === "routine" ? "ทำ" : "มา"} (คน) / ทั้งห้อง` };
  for (const d of confirmedDates) dayCount[`d:${d}`] = `${daily[d].counts?.[main] ?? 0}/${daily[d].total ?? "?"}`;
  const totalsRow: Record<string, CellValue> = { number: null, name: "รวมทั้งช่วง (คน-วัน)" };
  for (const [k] of statusCols) totalsRow[`n:${k}`] = t.personDays[k] ?? 0;
  const notes = [
    `ยอดรวมทั้งช่วง: ${statusCols.map(([k, l]) => `${l} ${t.personDays[k] ?? 0}`).join(" · ")} คน-วัน`,
    `ร้อยละ${g === "routine" ? "ทำ" : "มา"}รวม: ${pct(t.percent.numerator, t.percent.denominator)} คน-วัน`,
    `วันที่ยืนยันแล้ว ${t.days.confirmed} วัน (แสดงเป็นคอลัมน์) · มีแต่ร่าง ${t.days["draft-only"]} วัน · ไม่มีกิจกรรม ${t.days["day-off"]} วัน · ไม่มีบันทึก ${t.days["no-record"]} วัน`,
    ...(list("draft-only").length ? [`วันที่มีแต่ร่าง (ไม่นับ): ${list("draft-only").map(formatThaiDate).join(", ")}`] : []),
    ...(list("day-off").length ? [`วันที่ไม่มีกิจกรรม: ${list("day-off").map(formatThaiDate).join(", ")}`] : []),
    ...(t.rosterUnknownDays ? [`มี ${t.rosterUnknownDays} วันที่ไม่ทราบรายชื่อของวันนั้น — ไม่มียอดทั้งห้องของวันนั้น`] : []),
    ...(t.rosterNoteDays ? [`มี ${t.rosterNoteDays} วันที่รายชื่อมีหมายเหตุ (ตรวจคนละวันหรือมีผลนอกรายชื่อ)`] : []),
    ...(t.historicNames.length ? [`ชื่อกิจกรรมที่ใช้ในช่วงนี้: ${[t.name, ...t.historicNames].join(", ")}`] : []),
  ];
  return {
    form: "range",
    title: EXPORT_FORM_LABEL.range,
    orientation: "landscape",
    headerLines: header(s, t.name + (t.historicNames.length ? ` (เดิม: ${t.historicNames.join(", ")})` : ""), rangeText(s.range.from, s.range.to)),
    sections: [
      {
        title: `${t.name} · รายชื่อ × วันที่ยืนยันแล้ว`,
        badges: [],
        notes,
        table: confirmedDates.length || rows.length ? { columns, rows, footRows: [dayCount, totalsRow] } : null,
      },
    ],
    legend: [g === "routine" ? LEGEND_ROUTINE : LEGEND_PRESENCE, ...LEGEND_COMMON],
    footnotes: [DOC_SOURCE_NOTE, NAMES_NOTE, GENERIC_FORM_NOTE],
    signatures: SIGNATURES,
    fileBase: safeFile(`บันทึกช่วงวัน_${s.room.roomName}_${t.name}_${s.range.from}_${s.range.to}`),
    generatedAt: s.createdAt,
  };
}

/** แบบ C: สรุปหลายกิจกรรม — ยอดรายกิจกรรม วันร่าง/งด/ไม่มีบันทึก และตัวหาร */
function summaryModel(s: ExportSnapshot): DocModel {
  const rows = s.report.activities.map((t) => {
    const g = groupOf(t.kind);
    const main = g === "routine" ? "done" : "present";
    const neg = g === "routine" ? "not_done" : "absent";
    return {
      activity: t.name + (t.historicNames.length ? ` (เดิม: ${t.historicNames.join(", ")})` : ""),
      confirmed: t.days.confirmed,
      draft: t.days["draft-only"],
      off: t.days["day-off"],
      none: t.days["no-record"],
      main: t.personDays[main] ?? 0,
      neg: t.personDays[neg] ?? 0,
      leave: g === "routine" ? null : t.personDays.leave ?? 0,
      exempt: t.personDays.exempt ?? 0,
      unchecked: t.personDays.unchecked ?? 0,
      denominator: t.percent.denominator,
      percent: t.percent.value === null ? "ไม่มีผลที่ใช้คิด" : `${t.percent.value}%`,
      note: [t.rosterUnknownDays ? `ไม่ทราบรายชื่อ ${t.rosterUnknownDays} วัน` : "", t.rosterNoteDays ? `รายชื่อมีหมายเหตุ ${t.rosterNoteDays} วัน` : ""].filter(Boolean).join(" · "),
    };
  });
  return {
    form: "summary",
    title: EXPORT_FORM_LABEL.summary,
    orientation: "landscape",
    headerLines: header(s, "ทุกกิจกรรมในช่วงนี้", rangeText(s.range.from, s.range.to)),
    sections: [
      {
        title: "สรุปรายกิจกรรม (ผลยืนยันแล้ว)",
        badges: [],
        notes: ["คอลัมน์ “ผลหลัก” = มา (เข้าเรียน/เข้าแถว) หรือ ทำ (กิจวัตร) · “ผลลบ” = ขาด หรือ ไม่ได้ทำ · ร้อยละ = ผลหลัก / ตัวหาร"],
        table: {
          columns: [
            { key: "activity", label: "กิจกรรม", width: 18 },
            { key: "confirmed", label: "ยืนยันแล้ว (วัน)", width: 7, align: "right", kind: "number" },
            { key: "draft", label: "มีแต่ร่าง (วัน)", width: 7, align: "right", kind: "number" },
            { key: "off", label: "ไม่มีกิจกรรม (วัน)", width: 7, align: "right", kind: "number" },
            { key: "none", label: "ไม่มีบันทึก (วัน)", width: 7, align: "right", kind: "number" },
            { key: "main", label: "ผลหลัก (คน-วัน)", width: 7, align: "right", kind: "number" },
            { key: "neg", label: "ผลลบ (คน-วัน)", width: 7, align: "right", kind: "number" },
            { key: "leave", label: "ลา (คน-วัน)", width: 6, align: "right", kind: "number" },
            { key: "exempt", label: "ยกเว้น (คน-วัน)", width: 6, align: "right", kind: "number" },
            { key: "unchecked", label: "ยังไม่เช็ค (คน-วัน)", width: 7, align: "right", kind: "number" },
            { key: "denominator", label: "ตัวหาร (คน-วัน)", width: 7, align: "right", kind: "number" },
            { key: "percent", label: "ร้อยละ", width: 7, align: "right" },
            { key: "note", label: "หมายเหตุ", width: 13 },
          ],
          rows,
        },
      },
    ],
    legend: LEGEND_COMMON,
    footnotes: [DOC_SOURCE_NOTE, GENERIC_FORM_NOTE],
    signatures: SIGNATURES,
    fileBase: safeFile(`สรุปกิจกรรม_${s.room.roomName}_${s.range.from}_${s.range.to}`),
    generatedAt: s.createdAt,
  };
}

export type ExportProblem = { ok: false; message: string };

/** ตรวจว่าสร้างเอกสารได้จริง (มีข้อมูลยืนยัน/ข้อมูลที่ครูเลือกจะแสดง) — ไม่มีข้อมูล = บอกตรง ไม่สร้างเอกสารว่างที่ดูเหมือนครบ */
export function buildDocModel(s: ExportSnapshot): { ok: true; value: DocModel } | ExportProblem {
  if (s.form === "daily") {
    if (!s.date || !s.days.some((d) => d.date === s.date)) return { ok: false, message: "เลือกวันที่ในช่วงรายงานก่อน" };
    const day = s.days.find((d) => d.date === s.date)!;
    const has = day.rounds.some((r) => (!s.activityId || r.activityId === s.activityId) && (r.state === "confirmed" || s.includeDrafts));
    if (!has) return { ok: false, message: `${formatThaiDate(s.date)} ยังไม่มีผลที่ยืนยันแล้ว${s.includeDrafts ? "หรือร่าง" : ""}ของกิจกรรมที่เลือก — ไม่สร้างเอกสาร` };
    return { ok: true, value: dailyModel(s) };
  }
  if (s.form === "range") {
    const t = s.report.activities.find((a) => a.activityId === s.activityId);
    if (!t) return { ok: false, message: "เลือกกิจกรรมสำหรับแบบรายเดือน/ช่วงวันก่อน" };
    if (!t.days.confirmed) return { ok: false, message: `ยังไม่มีผลที่ยืนยันแล้วของ “${t.name}” ในช่วงนี้ — ไม่สร้างเอกสาร` };
    return { ok: true, value: rangeModel(s) };
  }
  if (!s.report.activities.some((t) => t.days.confirmed > 0)) return { ok: false, message: "ยังไม่มีผลที่ยืนยันแล้วในช่วงนี้ — ไม่สร้างเอกสาร" };
  return { ok: true, value: summaryModel(s) };
}

/** แบ่งตารางกว้างเป็นชุด (คอลัมน์ sticky ซ้ำทุกชุด) สำหรับ A4/DOCX — Excel ใช้ตารางเดียว */
export function splitWideTable(table: DocTable, maxFlexColumns: number): DocTable[] {
  const sticky = table.columns.filter((c) => c.sticky);
  const flex = table.columns.filter((c) => !c.sticky);
  if (flex.length <= maxFlexColumns) return [table];
  const dateCols = flex.filter((c) => c.key.startsWith("d:"));
  const tail = flex.filter((c) => !c.key.startsWith("d:"));
  const chunks: DocColumn[][] = [];
  for (let i = 0; i < dateCols.length; i += maxFlexColumns) chunks.push(dateCols.slice(i, i + maxFlexColumns));
  if (!chunks.length) chunks.push([]);
  chunks[chunks.length - 1] = [...chunks[chunks.length - 1], ...tail];
  return chunks.map((cols, i) => ({
    columns: [...sticky, ...cols],
    rows: table.rows,
    footRows: i === chunks.length - 1 ? table.footRows : table.footRows?.map((r) => ({ ...r, ...Object.fromEntries(tail.map((c) => [c.key, null])) })),
  }));
}

export const exportSnapshotKey = (p: { userId: string; roomId: string; from: string; to: string; form: ExportForm; activityId: string | null; date: string | null; includeDrafts: boolean }) =>
  [p.userId, p.roomId, p.from, p.to, p.form, p.activityId ?? "*", p.date ?? "-", p.includeDrafts ? "d" : "c"].join("|");

export const activityLabel = (a: RoutineActivity) => currentName(a);
