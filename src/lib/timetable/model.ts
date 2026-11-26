// 📌 หน้าที่: โครงสร้างข้อมูล + การคำนวณของตารางสอนและภาระงานครู (ไม่มี UI — ทดสอบได้ใน model.test.ts)
// - ตารางสอน: วัน × คาบ (เวลาตั้งเองได้) แต่ละช่องเป็นวิชา/กิจกรรมพัฒนาผู้เรียน/งานอื่น
// - ภาระงาน 4 ด้านตามแนว ว9/2564 (PA): (1) ชั่วโมงสอนตามตารางสอน — คำนวณจากตารางอัตโนมัติ
//   (2) งานส่งเสริมและสนับสนุนการจัดการเรียนรู้ (3) งานพัฒนาคุณภาพการจัดการศึกษาของสถานศึกษา (4) งานตอบสนองนโยบายและจุดเน้น
//   เกณฑ์ขั้นต่ำปรับได้ (ค่าเริ่มต้น รวม 20 ชม./สัปดาห์) เพราะแต่ละโรงเรียน/ตำแหน่งกำหนดต่างกัน

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = จันทร์ … 7 = อาทิตย์
export const DAY_LABEL: Record<Weekday, string> = { 1: "จันทร์", 2: "อังคาร", 3: "พุธ", 4: "พฤหัสบดี", 5: "ศุกร์", 6: "เสาร์", 7: "อาทิตย์" };
export const DAY_SHORT: Record<Weekday, string> = { 1: "จ.", 2: "อ.", 3: "พ.", 4: "พฤ.", 5: "ศ.", 6: "ส.", 7: "อา." };

export type SlotKind = "teach" | "activity" | "other";
export const SLOT_KIND_LABEL: Record<SlotKind, string> = {
  teach: "สอนรายวิชา",
  activity: "กิจกรรมพัฒนาผู้เรียน",
  other: "งานอื่น (ไม่นับชั่วโมงสอน)",
};

export interface Period {
  id: string;
  start: string; // "08:30"
  end: string; // "09:20"
}

export interface Slot {
  kind: SlotKind;
  subject: string; // ชื่อวิชา/กิจกรรม เช่น "คณิตศาสตร์ 2", "ลูกเสือ", "PLC"
  code?: string; // รหัสวิชา เช่น "ค22102"
  roomId?: string; // ห้องจาก Roster (ถ้าเลือก)
  roomLabel?: string; // ชื่อห้องที่แสดง เช่น "ม.2/1"
  place?: string; // สถานที่ เช่น "ห้อง 214"
}

export type DutyCategory = "support" | "quality" | "policy";
export const DUTY_CATEGORY_LABEL: Record<DutyCategory | "teaching", string> = {
  teaching: "ชั่วโมงสอนตามตารางสอน",
  support: "งานส่งเสริมและสนับสนุนการจัดการเรียนรู้",
  quality: "งานพัฒนาคุณภาพการจัดการศึกษาของสถานศึกษา",
  policy: "งานตอบสนองนโยบายและจุดเน้น",
};
export const DUTY_SUGGESTIONS: Record<DutyCategory, string[]> = {
  support: ["PLC ชุมชนการเรียนรู้ทางวิชาชีพ", "จัดทำแผนการจัดการเรียนรู้", "ตรวจงาน/วัดผลประเมินผล", "สอนซ่อมเสริม", "ครูที่ปรึกษา/ดูแลช่วยเหลือนักเรียน"],
  quality: ["งานวิชาการ", "งานบุคคล", "งานงบประมาณ/การเงิน", "งานบริหารทั่วไป", "เวรประจำวัน"],
  policy: ["โครงการตามนโยบาย สพฐ./เขตพื้นที่", "ป้องกันยาเสพติด", "ส่งเสริมการอ่าน", "กิจกรรมความปลอดภัยในสถานศึกษา"],
};

export interface Duty {
  id: string;
  category: DutyCategory;
  title: string;
  hoursPerWeek: number;
}

export interface TimetableDoc {
  v: 1;
  term: { year: string; semester: string }; // เช่น { year: "2569", semester: "2" }
  days: Weekday[];
  periods: Period[];
  slots: Record<string, Slot>; // key = slotKey(day, periodId)
  duties: Duty[];
  settings: { minTotalHours: number; minTeachingHours: number | null };
}

export const slotKey = (day: Weekday, periodId: string) => `${day}-${periodId}`;

/** ปีการศึกษาไทยปัจจุบัน (เริ่ม พ.ค.) และภาคเรียน (พ.ค.–ต.ค. = 1, พ.ย.–มี.ค. = 2) */
export function currentThaiTerm(now = new Date()): { year: string; semester: string } {
  const m = now.getMonth() + 1;
  const be = now.getFullYear() + 543;
  const year = m >= 5 ? be : be - 1;
  const semester = m >= 5 && m <= 10 ? "1" : "2";
  return { year: String(year), semester };
}

/** 8 คาบ คาบละ 50 นาที เริ่ม 08:30 พักกลางวัน 11:50–12:50 (แก้ได้ในหน้าตั้งค่าคาบ) */
export function defaultPeriods(): Period[] {
  const starts = ["08:30", "09:20", "10:10", "11:00", "12:50", "13:40", "14:30", "15:20"];
  return starts.map((s, i) => ({ id: `p${i + 1}`, start: s, end: addMinutes(s, 50) }));
}

export function emptyTimetable(now = new Date()): TimetableDoc {
  return {
    v: 1,
    term: currentThaiTerm(now),
    days: [1, 2, 3, 4, 5],
    periods: defaultPeriods(),
    slots: {},
    duties: [],
    settings: { minTotalHours: 20, minTeachingHours: 12 },
  };
}

// ── เวลา ─────────────────────────────────────
export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h >= 0 && h < 24 && min >= 0 && min < 60 ? h * 60 + min : NaN;
}
export function fromMinutes(total: number): string {
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
export const addMinutes = (hhmm: string, minutes: number) => fromMinutes(toMinutes(hhmm) + minutes);

/** ความยาวคาบเป็นชั่วโมง (0 ถ้าเวลาไม่ถูกต้อง) */
export function periodHours(p: Period): number {
  const d = toMinutes(p.end) - toMinutes(p.start);
  return Number.isFinite(d) && d > 0 ? d / 60 : 0;
}

/** ปัญหาของการตั้งคาบ (เวลาผิดรูปแบบ, จบก่อนเริ่ม, ซ้อนกัน) — ว่าง = ใช้ได้ */
export function periodProblems(periods: Period[]): string[] {
  const out: string[] = [];
  periods.forEach((p, i) => {
    const s = toMinutes(p.start);
    const e = toMinutes(p.end);
    if (!Number.isFinite(s) || !Number.isFinite(e)) out.push(`คาบที่ ${i + 1}: เวลาต้องเป็นแบบ 08:30`);
    else if (e <= s) out.push(`คาบที่ ${i + 1}: เวลาจบต้องหลังเวลาเริ่ม`);
    const next = periods[i + 1];
    if (next && Number.isFinite(e) && toMinutes(next.start) < e) out.push(`คาบที่ ${i + 1} กับ ${i + 2}: เวลาซ้อนกัน`);
  });
  return out;
}

/** ช่วงพักระหว่างคาบที่ยาว ≥ 30 นาที (แสดงเป็นคอลัมน์ "พัก" ในตาราง) */
export function breakAfter(periods: Period[], index: number): { start: string; end: string } | null {
  const cur = periods[index];
  const next = periods[index + 1];
  if (!cur || !next) return null;
  const gap = toMinutes(next.start) - toMinutes(cur.end);
  return gap >= 30 ? { start: cur.end, end: next.start } : null;
}

// ── ภาระงาน ───────────────────────────────────
export interface TeachingLine {
  label: string; // "คณิตศาสตร์ 2 · ม.2/1"
  kind: SlotKind;
  periods: number;
  hours: number;
}

export interface WorkloadSummary {
  teachingHours: number;
  teachingPeriods: number;
  teachingLines: TeachingLine[];
  byCategory: Record<DutyCategory, number>;
  totalHours: number;
  meetsTotal: boolean;
  meetsTeaching: boolean | null; // null = ไม่ได้ตั้งเกณฑ์
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeWorkload(doc: TimetableDoc): WorkloadSummary {
  const lines = new Map<string, TeachingLine>();
  let teachingHours = 0;
  let teachingPeriods = 0;
  for (const day of doc.days) {
    for (const p of doc.periods) {
      const s = doc.slots[slotKey(day, p.id)];
      if (!s || s.kind === "other" || !s.subject.trim()) continue;
      const h = periodHours(p);
      teachingHours += h;
      teachingPeriods += 1;
      const label = [s.code?.trim(), s.subject.trim(), s.roomLabel?.trim()].filter(Boolean).join(" · ");
      const line = lines.get(label) ?? { label, kind: s.kind, periods: 0, hours: 0 };
      line.periods += 1;
      line.hours += h;
      lines.set(label, line);
    }
  }
  const byCategory: Record<DutyCategory, number> = { support: 0, quality: 0, policy: 0 };
  for (const d of doc.duties) {
    const h = Number(d.hoursPerWeek);
    if (Number.isFinite(h) && h > 0) byCategory[d.category] += h;
  }
  const totalHours = teachingHours + byCategory.support + byCategory.quality + byCategory.policy;
  const minT = doc.settings.minTeachingHours;
  return {
    teachingHours: round2(teachingHours),
    teachingPeriods,
    teachingLines: [...lines.values()].map((l) => ({ ...l, hours: round2(l.hours) })).sort((a, b) => b.hours - a.hours || a.label.localeCompare(b.label, "th")),
    byCategory: { support: round2(byCategory.support), quality: round2(byCategory.quality), policy: round2(byCategory.policy) },
    totalHours: round2(totalHours),
    meetsTotal: totalHours + 1e-9 >= doc.settings.minTotalHours,
    meetsTeaching: minT === null ? null : teachingHours + 1e-9 >= minT,
  };
}

// ── วันนี้: คาบปัจจุบัน/ถัดไป ─────────────────
export interface TodayPeriod {
  period: Period;
  index: number;
  slot: Slot;
  state: "past" | "now" | "next" | "later";
}

/** วันในสัปดาห์แบบไทย (1 = จันทร์) ของเวลาท้องถิ่นเครื่อง */
export const weekdayOf = (now: Date): Weekday => (((now.getDay() + 6) % 7) + 1) as Weekday;

/** คาบที่มีรายการของวันนี้ พร้อมสถานะ (ผ่านไปแล้ว / กำลังสอน / ถัดไป / หลังจากนั้น) */
export function todaySchedule(doc: TimetableDoc, now: Date): TodayPeriod[] {
  const day = weekdayOf(now);
  if (!doc.days.includes(day)) return [];
  const minute = now.getHours() * 60 + now.getMinutes();
  const items = doc.periods
    .map((period, index) => ({ period, index, slot: doc.slots[slotKey(day, period.id)] }))
    .filter((x): x is { period: Period; index: number; slot: Slot } => !!x.slot && !!x.slot.subject.trim());
  let nextMarked = false;
  return items.map(({ period, index, slot }) => {
    const s = toMinutes(period.start);
    const e = toMinutes(period.end);
    let state: TodayPeriod["state"];
    if (minute >= e) state = "past";
    else if (minute >= s) state = "now";
    else if (!nextMarked) {
      state = "next";
      nextMarked = true;
    } else state = "later";
    // ระหว่างสอน คาบถัดไปก็ยังได้ป้าย "ถัดไป" (ครูอยากรู้ว่าต้องไปห้องไหนต่อ)
    return { period, index, slot, state };
  });
}

// ── Excel (TSV) ───────────────────────────────
export const slotText = (s: Slot | undefined) =>
  !s || !s.subject.trim() ? "" : [s.code?.trim(), s.subject.trim()].filter(Boolean).join(" ") + (s.roomLabel?.trim() ? ` (${s.roomLabel.trim()})` : "");

/** ตารางเป็นข้อความคั่นแท็บ วางใน Excel ได้ตรงช่อง (แถว = วัน, คอลัมน์ = คาบ) */
export function timetableToTsv(doc: TimetableDoc): string {
  const clean = (t: string) => t.replace(/[\t\r\n]+/g, " ");
  const head = ["วัน/คาบ", ...doc.periods.map((p, i) => `คาบ ${i + 1} ${p.start}-${p.end}`)];
  const rows = doc.days.map((d) => [DAY_LABEL[d], ...doc.periods.map((p) => clean(slotText(doc.slots[slotKey(d, p.id)])))]);
  return [head, ...rows].map((r) => r.join("\t")).join("\n");
}

/**
 * วางจาก Excel: แถว = วัน (ตามลำดับวันในตาราง), คอลัมน์ = คาบ
 * - ถ้าแถวแรกเป็นหัวตาราง (มีคำว่า "คาบ") หรือคอลัมน์แรกเป็นชื่อวัน จะข้ามให้
 * - "ค22102 คณิตศาสตร์ (ม.2/1)" → code/subject/roomLabel · ช่องว่าง = ลบช่องนั้น
 */
export function applyTsv(doc: TimetableDoc, tsv: string): { doc: TimetableDoc; filled: number } {
  let rows = tsv.replace(/\r/g, "").split("\n").filter((r) => r.trim() !== "").map((r) => r.split("\t"));
  if (rows.length && rows[0].some((c) => /คาบ/.test(c))) rows = rows.slice(1);
  const dayNames = Object.values(DAY_LABEL);
  const slots = { ...doc.slots };
  let filled = 0;
  rows.slice(0, doc.days.length).forEach((cells, r) => {
    const values = dayNames.includes(cells[0]?.trim()) ? cells.slice(1) : cells;
    const day = doc.days[r];
    doc.periods.forEach((p, c) => {
      const raw = (values[c] ?? "").trim();
      const key = slotKey(day, p.id);
      if (!raw) {
        delete slots[key];
        return;
      }
      const room = /\(([^)]+)\)\s*$/.exec(raw);
      let text = room ? raw.slice(0, room.index).trim() : raw;
      const code = /^([ก-ฮA-Za-z]{1,3}\d{4,6})\s+/.exec(text);
      if (code) text = text.slice(code[0].length).trim();
      const prev = slots[key];
      slots[key] = {
        kind: prev?.kind ?? "teach",
        subject: text.slice(0, 80),
        code: code?.[1],
        roomLabel: room?.[1].trim().slice(0, 40),
        roomId: prev && prev.roomLabel === room?.[1].trim() ? prev.roomId : undefined,
        place: prev?.place,
      };
      filled += 1;
    });
  });
  return { doc: { ...doc, slots }, filled };
}

// ── ตรวจ/ซ่อมข้อมูลที่อ่านมาจาก DB หรือเครื่อง ─────
const isWeekday = (n: unknown): n is Weekday => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 7;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** อ่านเอกสารอย่างปลอดภัย: ค่าที่หาย/ผิดรูปแบบใช้ค่าเริ่มต้นแทน (ไม่ throw) */
export function normalizeTimetable(raw: unknown, now = new Date()): TimetableDoc {
  const base = emptyTimetable(now);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<TimetableDoc> & Record<string, unknown>;
  const days = Array.isArray(r.days) ? [...new Set(r.days.filter(isWeekday))].sort() : base.days;
  const periods = Array.isArray(r.periods)
    ? r.periods
        .filter((p): p is Period => !!p && typeof p === "object" && typeof (p as Period).id === "string")
        .map((p) => ({ id: str(p.id, 20), start: str(p.start, 5), end: str(p.end, 5) }))
        .slice(0, 16)
    : base.periods;
  const slots: Record<string, Slot> = {};
  if (r.slots && typeof r.slots === "object") {
    for (const [k, v] of Object.entries(r.slots as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      const s = v as Partial<Slot>;
      const kind: SlotKind = s.kind === "activity" || s.kind === "other" ? s.kind : "teach";
      const subject = str(s.subject, 80);
      if (!subject.trim()) continue;
      slots[k.slice(0, 30)] = {
        kind,
        subject,
        code: str(s.code, 20) || undefined,
        roomId: str(s.roomId, 60) || undefined,
        roomLabel: str(s.roomLabel, 40) || undefined,
        place: str(s.place, 40) || undefined,
      };
    }
  }
  const duties: Duty[] = Array.isArray(r.duties)
    ? r.duties
        .filter((d): d is Duty => !!d && typeof d === "object")
        .map((d) => ({
          id: str(d.id, 40) || Math.random().toString(36).slice(2, 10),
          category: (["support", "quality", "policy"] as const).includes(d.category as DutyCategory) ? (d.category as DutyCategory) : "support",
          title: str(d.title, 120),
          hoursPerWeek: Math.max(0, Math.min(60, Number(d.hoursPerWeek) || 0)),
        }))
        .slice(0, 60)
    : [];
  const st = (r.settings ?? {}) as Partial<TimetableDoc["settings"]>;
  const minTotal = Number(st.minTotalHours);
  const minTeach = st.minTeachingHours === null ? null : Number(st.minTeachingHours);
  return {
    v: 1,
    term: { year: str(r.term?.year, 4) || base.term.year, semester: str(r.term?.semester, 10) || base.term.semester },
    days: days.length ? (days as Weekday[]) : base.days,
    periods: periods.length ? periods : base.periods,
    slots,
    duties,
    settings: {
      minTotalHours: Number.isFinite(minTotal) && minTotal >= 0 ? minTotal : 20,
      minTeachingHours: minTeach === null ? null : Number.isFinite(minTeach) && minTeach >= 0 ? minTeach : 12,
    },
  };
}

export const formatHours = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
