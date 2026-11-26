// 📌 หน้าที่: รายงานบันทึกประจำวันหลายวัน (SYSTEM-10 / R5) — ฟังก์ชันล้วน ประกอบจาก summarizePresence/summarizeRoutine เดิม
// - ไม่มีสูตรสรุปใหม่: ยอดรายวันมาจาก domain ทุกวัน · รวมหลายวัน = ผลรวม "คน-วัน" และร้อยละจาก Σตัวเศษ/Σตัวหาร (ไม่เฉลี่ยร้อยละ)
// - วันไม่มีบันทึก = ไม่มีบันทึก (ไม่ใช่ขาด) · ไม่สมมุติวันเปิดเรียน · วันงดกิจกรรม/ร่างอย่างเดียว/รายชื่อไม่ทราบ แยกนับ
// - รายชื่อของแต่ละวันมาจาก snapshot ของวันนั้น (ไม่ใช้รายชื่อปัจจุบันสร้างประวัติ)
import {
  PERCENT_BASIS,
  activityDayStatus,
  currentName,
  isThaiDate,
  summarizePresence,
  summarizeRoutine,
  thaiDateRange,
  type ActivityKind,
  type CheckDay,
  type DomainResult,
  type Percent,
  type RosterBasis,
  type RoutineActivity,
} from "./domain";

export type DayActivityStatus = "confirmed" | "draft-only" | "day-off" | "no-record";

export interface DayActivityResult {
  date: string;
  activityId: string;
  /** ชื่อกิจกรรมที่ใช้ในวันนั้น (จากรอบ) หรือชื่อปัจจุบันเมื่อไม่มีรอบ */
  name: string;
  kind: ActivityKind;
  status: DayActivityStatus;
  confirmedRounds: number;
  draftRounds: number;
  /** ยอดจากรอบที่ยืนยันแล้วของวันนั้น (คนไม่ซ้ำ) — null เมื่อยังไม่มีผลยืนยัน */
  counts: Record<string, number> | null;
  total: number | null;
  percent: Percent | null;
  roster: RosterBasis | null;
  /** สถานะรายคนของวันนั้น (เฉพาะผลยืนยัน) */
  perStudent: Record<string, string>;
  notInRoster: string[];
  incomplete: boolean;
}

export interface ActivityTotals {
  activityId: string;
  name: string;
  /** ชื่อที่เคยใช้ในช่วงนี้ (เปลี่ยนชื่อภายหลัง) */
  historicNames: string[];
  kind: ActivityKind;
  days: Record<DayActivityStatus, number>;
  /** วันยืนยันแล้วที่รายชื่อของวันนั้นไม่ทราบ (total ไม่มี) */
  rosterUnknownDays: number;
  /** วันที่รายชื่อตรวจคนละวัน/มีผลนอกรายชื่อ (มีหมายเหตุ) */
  rosterNoteDays: number;
  /** ผลรวมข้ามวัน หน่วย "คน-วัน" (ไม่ใช่จำนวนนักเรียนไม่ซ้ำ) */
  personDays: Record<string, number>;
  percent: Percent;
}

export interface StudentTotals {
  studentId: string;
  /** วันที่ยืนยันแล้วจำแนกตามสถานะของนักเรียนคนนี้ (หน่วย "วัน") */
  byStatus: Record<string, number>;
  /** วันยืนยันแล้วที่นักเรียนไม่อยู่ในรายชื่อของวันนั้น */
  notInRosterDays: number;
  /** สถานะรายวัน: สถานะ | "not-in-roster" | "unknown-roster" */
  cells: Record<string, string>;
}

export interface RoutineReport {
  from: string;
  to: string;
  dates: string[];
  activities: ActivityTotals[];
  /** รายวันต่อกิจกรรม [activityId][date] */
  daily: Record<string, Record<string, DayActivityResult>>;
  /** วันที่มีบันทึกใดๆ (รอบหรืองดกิจกรรม) ของกิจกรรมที่เลือก */
  recordedDates: string[];
  students: Record<string, StudentTotals[]>;
  unit: "คน-วัน";
  basis: typeof PERCENT_BASIS;
}

const PRESENCE_KEYS = ["present", "absent", "leave", "exempt", "unchecked", "late", "leftEarly"];
const ROUTINE_KEYS = ["done", "not_done", "exempt", "unchecked"];

/** ผลของหนึ่งกิจกรรมในหนึ่งวัน (ใช้ร่วมกับหน้า "วันนี้") — ยอดจากรอบที่ยืนยันแล้วเท่านั้น */
export function dayActivityResult(day: CheckDay, a: RoutineActivity): DayActivityResult {
  const rounds = day.rounds.filter((r) => r.activityId === a.id);
  const confirmed = rounds.filter((r) => r.state === "confirmed").length;
  const base = {
    date: day.date,
    activityId: a.id,
    name: rounds[0]?.activityName ?? currentName(a),
    kind: a.kind,
    confirmedRounds: confirmed,
    draftRounds: rounds.length - confirmed,
  };
  if (activityDayStatus(a, day) === "day-off") {
    return { ...base, status: "day-off", counts: null, total: null, percent: null, roster: null, perStudent: {}, notInRoster: [], incomplete: false };
  }
  if (!rounds.length) {
    return { ...base, status: "no-record", counts: null, total: null, percent: null, roster: null, perStudent: {}, notInRoster: [], incomplete: false };
  }
  if (!confirmed) {
    return { ...base, status: "draft-only", counts: null, total: null, percent: null, roster: null, perStudent: {}, notInRoster: [], incomplete: true };
  }
  // ยอดของกิจกรรมนี้: domain เดิม กับวันที่มีเฉพาะรอบของกิจกรรมนี้ (ไม่ส่งรายชื่อปัจจุบัน)
  const only: CheckDay = { ...day, rounds };
  if (a.kind === "routine") {
    const s = summarizeRoutine(only, a);
    return { ...base, status: "confirmed", counts: { ...s.counts }, total: s.total, percent: s.percentDone, roster: s.roster, perStudent: { ...s.perStudent }, notInRoster: s.notInRoster, incomplete: s.incomplete };
  }
  const s = summarizePresence(only, a.kind);
  return { ...base, status: "confirmed", counts: { ...s.counts }, total: s.total, percent: s.percentPresent, roster: s.roster, perStudent: { ...s.perStudent }, notInRoster: s.notInRoster, incomplete: s.incomplete };
}

/** รวมรายงานจากวันที่อ่านมาแล้ว (ทุกวันในช่วง เรียงตามวัน) */
export function buildRoutineReport(days: CheckDay[], activities: RoutineActivity[], opts: { activityIds?: string[] } = {}): DomainResult<RoutineReport> {
  if (!days.length) return { ok: false, message: "ไม่มีวันในช่วงที่เลือก" };
  const dates = days.map((d) => d.date);
  for (let i = 1; i < dates.length; i++) if (dates[i] <= dates[i - 1]) return { ok: false, message: "ลำดับวันไม่ถูกต้อง" };
  const used = new Set(days.flatMap((d) => [...d.rounds.map((r) => r.activityId), ...Object.keys(d.dayOff)]));
  // กิจกรรมที่ซ่อนแสดงเมื่อมีบันทึกในช่วงนี้เท่านั้น
  const selected = [...activities]
    .sort((a, b) => a.order - b.order)
    .filter((a) => (opts.activityIds ? opts.activityIds.includes(a.id) : !a.hidden || used.has(a.id)));

  const daily: RoutineReport["daily"] = {};
  const totals: ActivityTotals[] = [];
  const students: RoutineReport["students"] = {};
  const recorded = new Set<string>();

  for (const a of selected) {
    const keys = a.kind === "routine" ? ROUTINE_KEYS : PRESENCE_KEYS;
    const t: ActivityTotals = {
      activityId: a.id,
      name: currentName(a),
      historicNames: [],
      kind: a.kind,
      days: { confirmed: 0, "draft-only": 0, "day-off": 0, "no-record": 0 },
      rosterUnknownDays: 0,
      rosterNoteDays: 0,
      personDays: Object.fromEntries(keys.map((k) => [k, 0])),
      percent: { numerator: 0, denominator: 0, basis: PERCENT_BASIS, value: null },
    };
    const perStudent = new Map<string, StudentTotals>();
    const studentOf = (id: string) => {
      let s = perStudent.get(id);
      if (!s) {
        s = { studentId: id, byStatus: Object.fromEntries(keys.filter((k) => k !== "late" && k !== "leftEarly").map((k) => [k, 0])), notInRosterDays: 0, cells: {} };
        perStudent.set(id, s);
      }
      return s;
    };
    daily[a.id] = {};
    for (const day of days) {
      const r = dayActivityResult(day, a);
      daily[a.id][day.date] = r;
      t.days[r.status] += 1;
      if (r.status !== "no-record") recorded.add(day.date);
      if (r.name !== t.name && !t.historicNames.includes(r.name)) t.historicNames.push(r.name);
      if (r.status !== "confirmed" || !r.counts || !r.percent) continue;
      for (const k of keys) t.personDays[k] += r.counts[k] ?? 0;
      t.percent.numerator += r.percent.numerator;
      t.percent.denominator += r.percent.denominator;
      if (r.total === null) t.rosterUnknownDays += 1;
      if (r.roster?.note && r.total !== null) t.rosterNoteDays += 1;
      const inRoster = r.roster?.studentIds ? new Set(r.roster.studentIds) : null;
      for (const [id, st] of Object.entries(r.perStudent)) {
        const s = studentOf(id);
        if (inRoster && !inRoster.has(id)) continue; // ผลนอกรายชื่อ: แจ้งผ่าน notInRoster ของวันนั้น ไม่นับเป็นสถานะ
        s.cells[day.date] = st;
        s.byStatus[st] = (s.byStatus[st] ?? 0) + 1;
      }
    }
    // วันยืนยันแล้วที่นักเรียนไม่มีสถานะ: อยู่นอกรายชื่อของวันนั้น หรือรายชื่อวันนั้นไม่ทราบ (ไม่เดาจากรายชื่อปัจจุบัน)
    for (const day of days) {
      const r = daily[a.id][day.date];
      if (r.status !== "confirmed") continue;
      const inRoster = r.roster?.studentIds ? new Set(r.roster.studentIds) : null;
      for (const s of perStudent.values()) {
        if (s.cells[day.date] !== undefined) continue;
        s.cells[day.date] = inRoster && !inRoster.has(s.studentId) ? "not-in-roster" : "unknown-roster";
        if (inRoster && !inRoster.has(s.studentId)) s.notInRosterDays += 1;
      }
    }
    const d = t.percent.denominator;
    t.percent.value = d > 0 ? Math.round((t.percent.numerator / d) * 1000) / 10 : null;
    totals.push(t);
    students[a.id] = [...perStudent.values()];
  }
  return {
    ok: true,
    value: { from: dates[0], to: dates[dates.length - 1], dates, activities: totals, daily, recordedDates: dates.filter((d) => recorded.has(d)), students, unit: "คน-วัน", basis: PERCENT_BASIS },
  };
}

/** ช่วงวันของเดือน `YYYY-MM` */
export function monthRange(month: string): DomainResult<{ from: string; to: string }> {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return { ok: false, message: "เดือนไม่ถูกต้อง" };
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return { ok: true, value: { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` } };
}

/** อ่านช่วงรายงานจาก URL: from/to (ทั้งคู่) > month > เดือนของ date > เดือนของวันนี้ */
export function reportRangeFromSearch(search: string, today: string): DomainResult<{ from: string; to: string; month: string | null }> {
  const p = new URLSearchParams(search);
  const from = p.get("from");
  const to = p.get("to");
  if (from || to) {
    if (!isThaiDate(from) || !isThaiDate(to)) return { ok: false, message: "ช่วงวันในลิงก์ไม่ถูกต้อง" };
    const r = thaiDateRange(from, to);
    if (!r.ok) return r;
    return { ok: true, value: { from, to, month: null } };
  }
  const date = p.get("date");
  const month = p.get("month") ?? (isThaiDate(date) ? date.slice(0, 7) : today.slice(0, 7));
  const r = monthRange(month);
  return r.ok ? { ok: true, value: { ...r.value, month } } : r;
}

export const DAY_STATUS_LABEL: Record<DayActivityStatus, string> = {
  confirmed: "ยืนยันแล้ว",
  "draft-only": "มีแต่ร่าง (ไม่นับ)",
  "day-off": "ไม่มีกิจกรรม",
  "no-record": "ไม่มีบันทึก",
};
