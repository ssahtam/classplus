// 📌 หน้าที่: domain กลางของการเช็คชื่อและกิจวัตรประจำวัน (SYSTEM-8 / R1) — ฟังก์ชันล้วน ไม่แตะ storage
// อ้างอิงกติกา: docs/architecture/SYSTEM_REDESIGN_PLAN.md §13
// - ชนิดกิจกรรม attendance (เข้าเรียน) / assembly (เข้าแถว) / routine (ดื่มนม กินข้าว แปรงฟัน กิจกรรมกำหนดเอง) — สถานะต่างกันตามความหมาย
// - ไม่มีบันทึก = ยังไม่เช็ค (ไม่ใช่มา/ขาด/ไม่ได้ทำ) · แต่ละกิจกรรมอิสระ ไม่อนุมานข้ามกิจกรรม
// - ร่าง → ครูเจ้าของบัญชียืนยัน · แก้หลังยืนยันเก็บผู้แก้ เวลา ค่าเดิม · ไม่สร้างเวลา/เหตุการณ์ที่ครูไม่ได้กรอก
// - เช็คทั้งห้อง/ข้อเสนอ (ใบลา, รอบก่อน) เติมเฉพาะช่องยังไม่เช็คเป็นร่าง ไม่ทับข้อยกเว้น ไม่ยืนยันแทนครู
// - รองรับหลายรอบต่อกิจกรรมต่อวัน (ค่าเริ่มต้นหน้าจอ = 1 รอบ) · สรุปรายวันนับคนไม่ซ้ำ
// - กิจกรรมไม่ถูกลบ (ซ่อนได้) · รอบเก็บชื่อ/ชนิดกิจกรรม ณ วันที่บันทึก → เปลี่ยนชื่อ/ซ่อนไม่เปลี่ยนความหมายประวัติ
// - SYSTEM-8A: รายชื่อของรอบ (snapshot) ขยายได้เมื่อครูบันทึกนักเรียนที่อยู่ในรายชื่อที่ตรวจแล้วตอนนั้น โดยเก็บ changes
//   (ผู้ทำ/เวลา/ที่มา) ไม่ทับรายชื่อเดิม · ยืนยันรอบ = ตรวจรายชื่ออีกครั้งและบันทึกการเปลี่ยนแปลง ·
//   ผลที่อยู่นอก snapshot = notInRoster + incomplete (ไม่ถูกตัดหรือบวกเงียบ) · timestamp ที่ใช้คำนวณต้องถูกต้อง

export type ActivityKind = "attendance" | "assembly" | "routine";
export type PresenceStatus = "present" | "absent" | "leave" | "exempt";
export type RoutineStatus = "done" | "not_done" | "exempt";
export type MarkStatus = PresenceStatus | RoutineStatus;
export type LeaveType = "sick" | "personal" | "other";
/** ที่มาของค่า: teacher = ครูกรอกเอง · bulk = เช็คทั้งห้อง · copied/suggested = ข้อเสนอที่ครูต้องยืนยัน · legacy-unverified = ข้อมูลเก่าไม่ทราบที่มา */
export type MarkSource = "teacher" | "bulk" | "copied" | "leave-suggestion" | "previous-round" | "legacy-unverified";

export type DomainResult<T> = { ok: true; value: T } | { ok: false; message: string };
const ok = <T>(value: T): DomainResult<T> => ({ ok: true, value });
const fail = <T>(message: string): DomainResult<T> => ({ ok: false, message });

// ─── วันที่ไทย ───
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** วันที่ปฏิทินไทย YYYY-MM-DD ที่มีอยู่จริง (ไม่แปลงเขตเวลา — ผู้เรียกส่งวันที่ไทยมาแล้ว) */
export function isThaiDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** วันในสัปดาห์ของวันที่ไทย (0 = อาทิตย์ … 6 = เสาร์) */
export function thaiWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** วันที่ไทยทุกวันในช่วง (รวมปลายทั้งสอง) — ช่วงยาวเกิน maxDays = error */
export function thaiDateRange(from: string, to: string, maxDays = 62): DomainResult<string[]> {
  if (!isThaiDate(from) || !isThaiDate(to)) return fail("วันที่ไม่ถูกต้อง");
  if (from > to) return fail("วันเริ่มต้องไม่หลังวันสิ้นสุด");
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); ; t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    out.push(d);
    if (d === to) break;
    if (out.length > maxDays) return fail(`ช่วงวันยาวเกิน ${maxDays} วัน`);
  }
  return ok(out);
}

/** แสดงวันที่แบบไทย พ.ศ. เช่น "6 พ.ย. 2569" */
export function formatThaiDate(date: string): string {
  if (!isThaiDate(date)) return date;
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`)
  );
}

// ─── กิจกรรม ───
export interface ActivityName {
  name: string;
  /** ISO datetime ที่เริ่มใช้ชื่อนี้ */
  from: string;
}

export interface RoutineActivity {
  /** คงที่ ไม่ใช้ซ้ำ (กิจกรรมไม่ถูกลบ) */
  id: string;
  kind: ActivityKind;
  /** ประวัติชื่อ ตัวสุดท้าย = ชื่อปัจจุบัน */
  names: ActivityName[];
  order: number;
  hidden: boolean;
  /** วันในสัปดาห์ที่มีกิจกรรม (0–6) */
  weekdays: number[];
  createdAt: string;
}

export const SCHOOL_WEEKDAYS = [1, 2, 3, 4, 5];
export const MAX_ACTIVITY_NAME = 60;

export const DEFAULT_ACTIVITY_SPECS: ReadonlyArray<{ id: string; kind: ActivityKind; name: string }> = [
  { id: "default:assembly", kind: "assembly", name: "เข้าแถว" },
  { id: "default:class", kind: "attendance", name: "เข้าเรียน" },
  { id: "default:milk", kind: "routine", name: "ดื่มนม" },
  { id: "default:lunch", kind: "routine", name: "กินข้าว" },
  { id: "default:teeth", kind: "routine", name: "แปรงฟัน" },
];

export function defaultActivities(now: string): RoutineActivity[] {
  return DEFAULT_ACTIVITY_SPECS.map((s, i) => ({
    id: s.id,
    kind: s.kind,
    names: [{ name: s.name, from: now }],
    order: i,
    hidden: false,
    weekdays: [...SCHOOL_WEEKDAYS],
    createdAt: now,
  }));
}

export const currentName = (a: RoutineActivity) => a.names[a.names.length - 1]?.name ?? "";

/** ชื่อกิจกรรม ณ เวลาที่ระบุ (ใช้กับประวัติ) */
export function activityNameAt(a: RoutineActivity, iso: string): string {
  let name = a.names[0]?.name ?? "";
  for (const n of a.names) if (n.from <= iso) name = n.name;
  return name;
}

const sortByOrder = (list: RoutineActivity[]) => [...list].sort((a, b) => a.order - b.order);

function cleanName(list: RoutineActivity[], raw: string, exceptId?: string): DomainResult<string> {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return fail("กรุณาตั้งชื่อกิจกรรม");
  if (name.length > MAX_ACTIVITY_NAME) return fail(`ชื่อกิจกรรมยาวเกิน ${MAX_ACTIVITY_NAME} ตัวอักษร`);
  if (list.some((a) => a.id !== exceptId && !a.hidden && currentName(a) === name)) return fail("มีกิจกรรมชื่อนี้อยู่แล้ว");
  return ok(name);
}

export function addActivity(
  list: RoutineActivity[],
  input: { name: string; kind: ActivityKind; weekdays?: number[] },
  now: string,
  id: string
): DomainResult<RoutineActivity[]> {
  if (!id || list.some((a) => a.id === id)) return fail("รหัสกิจกรรมซ้ำ");
  const name = cleanName(list, input.name);
  if (!name.ok) return name;
  const weekdays = input.weekdays ?? SCHOOL_WEEKDAYS;
  if (!validWeekdays(weekdays)) return fail("วันในสัปดาห์ไม่ถูกต้อง");
  const order = list.reduce((m, a) => Math.max(m, a.order), -1) + 1;
  return ok([...list, { id, kind: input.kind, names: [{ name: name.value, from: now }], order, hidden: false, weekdays: [...weekdays].sort(), createdAt: now }]);
}

export function renameActivity(list: RoutineActivity[], id: string, raw: string, now: string): DomainResult<RoutineActivity[]> {
  const target = list.find((a) => a.id === id);
  if (!target) return fail("ไม่พบกิจกรรม");
  const name = cleanName(list, raw, id);
  if (!name.ok) return name;
  if (currentName(target) === name.value) return ok(list);
  return ok(list.map((a) => (a.id === id ? { ...a, names: [...a.names, { name: name.value, from: now }] } : a)));
}

export function setActivityHidden(list: RoutineActivity[], id: string, hidden: boolean): DomainResult<RoutineActivity[]> {
  if (!list.some((a) => a.id === id)) return fail("ไม่พบกิจกรรม");
  return ok(list.map((a) => (a.id === id ? { ...a, hidden } : a)));
}

export function reorderActivities(list: RoutineActivity[], orderedIds: string[]): DomainResult<RoutineActivity[]> {
  const ids = new Set(list.map((a) => a.id));
  if (orderedIds.length !== ids.size || new Set(orderedIds).size !== ids.size || orderedIds.some((i) => !ids.has(i))) {
    return fail("ลำดับกิจกรรมต้องครบทุกกิจกรรมและไม่ซ้ำ");
  }
  return ok(list.map((a) => ({ ...a, order: orderedIds.indexOf(a.id) })));
}

const validWeekdays = (w: unknown): w is number[] =>
  Array.isArray(w) && w.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) && new Set(w).size === w.length;

export function setActivityWeekdays(list: RoutineActivity[], id: string, weekdays: number[]): DomainResult<RoutineActivity[]> {
  if (!list.some((a) => a.id === id)) return fail("ไม่พบกิจกรรม");
  if (!validWeekdays(weekdays)) return fail("วันในสัปดาห์ไม่ถูกต้อง");
  return ok(list.map((a) => (a.id === id ? { ...a, weekdays: [...weekdays].sort() } : a)));
}

// ─── ผลเช็ค ───
export interface CheckMark {
  status: MarkStatus;
  /** มาสาย (attendance/assembly) — เวลาเฉพาะที่ครูกรอก */
  late?: boolean;
  arrivedAt?: string;
  /** กลับก่อน (attendance) — เวลาเฉพาะที่ครูกรอก */
  leftEarly?: boolean;
  leftAt?: string;
  leaveType?: LeaveType;
  exemptReason?: string;
  note?: string;
  source: MarkSource;
}
export type MarkInput = Omit<CheckMark, "source">;

const PRESENCE: readonly string[] = ["present", "absent", "leave", "exempt"];
const ROUTINE: readonly string[] = ["done", "not_done", "exempt"];
const SOURCES: readonly string[] = ["teacher", "bulk", "copied", "leave-suggestion", "previous-round", "legacy-unverified"];

/** ตรวจค่าตามชนิดกิจกรรม — สถานะที่ไม่ตรงความหมาย/เวลาที่ไม่มีเหตุการณ์ = ไม่ผ่าน */
export function validateMark(kind: ActivityKind, m: unknown): DomainResult<CheckMark> {
  if (!m || typeof m !== "object") return fail("ข้อมูลผลเช็คไม่ถูกต้อง");
  const x = m as Record<string, unknown>;
  const allowed = kind === "routine" ? ROUTINE : PRESENCE;
  if (typeof x.status !== "string" || !allowed.includes(x.status)) return fail("สถานะไม่ตรงกับชนิดกิจกรรม");
  if (typeof x.source !== "string" || !SOURCES.includes(x.source)) return fail("ไม่ทราบที่มาของผลเช็ค");
  const str = (k: string) => x[k] === undefined || typeof x[k] === "string";
  if (!str("arrivedAt") || !str("leftAt") || !str("exemptReason") || !str("note")) return fail("ข้อมูลผลเช็คไม่ถูกต้อง");
  if (x.late !== undefined && typeof x.late !== "boolean") return fail("ข้อมูลผลเช็คไม่ถูกต้อง");
  if (x.leftEarly !== undefined && typeof x.leftEarly !== "boolean") return fail("ข้อมูลผลเช็คไม่ถูกต้อง");
  if ((x.late || x.arrivedAt !== undefined) && (kind === "routine" || x.status !== "present")) return fail("มาสายใช้กับผู้ที่มาเท่านั้น");
  if ((x.leftEarly || x.leftAt !== undefined) && (kind !== "attendance" || x.status !== "present")) return fail("กลับก่อนใช้กับการเข้าเรียนของผู้ที่มาเท่านั้น");
  if (x.arrivedAt !== undefined && (!x.late || !TIME_RE.test(x.arrivedAt as string))) return fail("เวลามาถึงไม่ถูกต้อง");
  if (x.leftAt !== undefined && (!x.leftEarly || !TIME_RE.test(x.leftAt as string))) return fail("เวลากลับไม่ถูกต้อง");
  if (x.leaveType !== undefined && (x.status !== "leave" || !["sick", "personal", "other"].includes(x.leaveType as string))) {
    return fail("ประเภทการลาใช้กับสถานะลาเท่านั้น");
  }
  if (x.exemptReason !== undefined && x.status !== "exempt") return fail("เหตุผลยกเว้นใช้กับสถานะยกเว้นเท่านั้น");
  const out: CheckMark = { status: x.status as MarkStatus, source: x.source as MarkSource };
  for (const k of ["late", "arrivedAt", "leftEarly", "leftAt", "leaveType", "exemptReason", "note"] as const) {
    if (x[k] !== undefined && x[k] !== "" && x[k] !== false) (out as unknown as Record<string, unknown>)[k] = x[k];
  }
  return ok(out);
}

// ─── รอบ / วัน ───
/** การเปลี่ยนรายชื่อของรอบหลังตรวจครั้งแรก (ต่อท้ายเท่านั้น) */
export interface RosterChange {
  at: string;
  by: string;
  added: string[];
  /** มีเฉพาะตอนยืนยันร่าง: คนที่ออกจากรายชื่อที่ตรวจแล้วและยังไม่มีผล */
  removed?: string[];
  /** marked-after-roster-change = ครูบันทึกคนที่เพิ่มเข้าห้องภายหลัง · confirm-roster-check = ตรวจรายชื่อตอนยืนยัน */
  reason: "marked-after-roster-change" | "confirm-roster-check";
}

export type RosterSnapshot =
  | { kind: "verified"; studentIds: string[]; capturedAt: string; changes?: RosterChange[] }
  | { kind: "unknown"; note: string };

export const UNKNOWN_ROSTER_NOTE =
  "ไม่มีประวัติรายชื่อนักเรียนของวันนั้น — จำนวนทั้งห้อง/ยังไม่เช็คของวันนี้จึงไม่ทราบ ระบบไม่ใช้รายชื่อปัจจุบันแทน";

export type RoundOrigin =
  | { kind: "teacher" }
  | { kind: "copied"; fromDate: string; fromRoundId: string }
  | { kind: "legacy-unverified"; note: string };

export type RevisionAction = "set" | "clear" | "confirm";
export interface RevisionEvent {
  at: string;
  by: string;
  action: RevisionAction;
  studentId: string | null;
  before: CheckMark | null;
  after: CheckMark | null;
}

export interface CheckRound {
  /** `${activityId}#${roundNo}` */
  id: string;
  activityId: string;
  /** ชื่อ/ชนิดกิจกรรม ณ ตอนสร้างรอบ — ประวัติไม่เปลี่ยนความหมายเมื่อเปลี่ยนชื่อภายหลัง */
  activityName: string;
  activityKind: ActivityKind;
  roundNo: number;
  state: "draft" | "confirmed";
  /** ไม่มี key = ยังไม่เช็ค */
  marks: Record<string, CheckMark>;
  roster: RosterSnapshot;
  origin: RoundOrigin;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  confirmedBy: string | null;
  history: RevisionEvent[];
}

export interface DayOff {
  at: string;
  by: string;
  note?: string;
}

export interface ReviewAck {
  at: string;
  by: string;
  /** ลายเซ็นของผลที่ทบทวน — ผลเปลี่ยน = รายการกลับมาให้ทบทวนใหม่ */
  signature: string;
}

export interface CheckDay {
  v: 1;
  roomId: string;
  date: string;
  rounds: CheckRound[];
  /** กิจกรรมที่ "ไม่มีวันนี้" (ไม่ใช่ทุกคนไม่ได้ทำ) */
  dayOff: Record<string, DayOff>;
  reviewed: Record<string, ReviewAck>;
}

export function emptyDay(roomId: string, date: string): CheckDay {
  return { v: 1, roomId, date, rounds: [], dayOff: {}, reviewed: {} };
}

export interface EditContext {
  /** ครูเจ้าของบัญชีที่ยืนยันตัวตนแล้ว */
  by: string;
  at: string;
  /** รายชื่อที่ตรวจแล้วของห้องตอนบันทึก */
  rosterIds: string[];
}

const findRound = (day: CheckDay, roundId: string) => day.rounds.find((r) => r.id === roundId);
const replaceRound = (day: CheckDay, round: CheckRound): CheckDay => ({ ...day, rounds: day.rounds.map((r) => (r.id === round.id ? round : r)) });
const everConfirmed = (r: CheckRound) => r.confirmedAt !== null || r.history.some((e) => e.action === "confirm");
const sameMark = (a: CheckMark | null | undefined, b: CheckMark | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** เพิ่มนักเรียน (ที่อยู่ในรายชื่อที่ตรวจแล้ว) เข้ารายชื่อของรอบ พร้อมบันทึกการเปลี่ยน — รายชื่อเดิมไม่ถูกแก้ */
function addToRoster(roster: RosterSnapshot, ids: string[], ctx: EditContext): RosterSnapshot {
  if (roster.kind !== "verified") return roster;
  const have = new Set(roster.studentIds);
  const added = [...new Set(ids)].filter((id) => !have.has(id));
  if (!added.length) return roster;
  const change: RosterChange = { at: ctx.at, by: ctx.by, added, reason: "marked-after-roster-change" };
  return { ...roster, studentIds: [...roster.studentIds, ...added], changes: [...(roster.changes ?? []), change] };
}

export type ActivityDayStatus = "scheduled" | "not-scheduled" | "day-off" | "hidden";

export function activityDayStatus(a: RoutineActivity, day: CheckDay): ActivityDayStatus {
  if (day.dayOff[a.id]) return "day-off";
  if (a.hidden) return "hidden";
  return a.weekdays.includes(thaiWeekday(day.date)) ? "scheduled" : "not-scheduled";
}

/** กิจกรรมที่ควรแสดงในวันนั้น: ที่มีตามตาราง + ที่ซ่อน/นอกตารางแต่มีบันทึกในวันนั้น (เปิดประวัติได้เสมอ) */
export function activitiesForDay(list: RoutineActivity[], day: CheckDay) {
  return sortByOrder(list)
    .map((a) => {
      const rounds = day.rounds.filter((r) => r.activityId === a.id);
      return { activity: a, status: activityDayStatus(a, day), rounds, name: rounds[0]?.activityName ?? currentName(a) };
    })
    .filter((e) => e.status === "scheduled" || e.status === "day-off" || e.rounds.length > 0);
}

/** เปิดรอบใหม่ (ร่าง) — ค่าเริ่มต้นหน้าจอใช้รอบเดียว; เปิดรอบเพิ่มเมื่อครูขอเท่านั้น */
export function startRound(day: CheckDay, a: RoutineActivity, ctx: EditContext): DomainResult<{ day: CheckDay; round: CheckRound }> {
  if (day.dayOff[a.id]) return fail("กิจกรรมนี้ตั้งเป็น \"ไม่มีวันนี้\" — ยกเลิกก่อนจึงเช็คได้");
  const roundNo = day.rounds.filter((r) => r.activityId === a.id).reduce((m, r) => Math.max(m, r.roundNo), 0) + 1;
  const round: CheckRound = {
    id: `${a.id}#${roundNo}`,
    activityId: a.id,
    activityName: activityNameAt(a, ctx.at),
    activityKind: a.kind,
    roundNo,
    state: "draft",
    marks: {},
    roster: { kind: "verified", studentIds: [...ctx.rosterIds], capturedAt: ctx.at },
    origin: { kind: "teacher" },
    createdAt: ctx.at,
    updatedAt: ctx.at,
    confirmedAt: null,
    confirmedBy: null,
    history: [],
  };
  return ok({ day: { ...day, rounds: [...day.rounds, round] }, round });
}

/** ทิ้งร่างที่ยังไม่เคยยืนยัน (ไม่มีประวัติ) */
export function discardDraftRound(day: CheckDay, roundId: string): DomainResult<CheckDay> {
  const r = findRound(day, roundId);
  if (!r) return fail("ไม่พบรอบ");
  if (everConfirmed(r)) return fail("รอบที่ยืนยันแล้วลบไม่ได้ — แก้รายคนได้และมีประวัติเก็บไว้");
  return ok({ ...day, rounds: day.rounds.filter((x) => x.id !== roundId) });
}

/** ครูกรอก/แก้/ล้างรายคน — รอบที่เคยยืนยันแล้วเก็บประวัติ (ผู้แก้ เวลา ค่าเดิม) ทุกครั้ง */
export function setMarks(
  day: CheckDay,
  roundId: string,
  changes: Array<{ studentId: string; mark: MarkInput | null }>,
  ctx: EditContext
): DomainResult<CheckDay> {
  const r = findRound(day, roundId);
  if (!r) return fail("ไม่พบรอบ");
  const marks = { ...r.marks };
  const history = [...r.history];
  const marked: string[] = [];
  for (const c of changes) {
    const before = marks[c.studentId] ?? null;
    let after: CheckMark | null = null;
    if (c.mark) {
      const v = validateMark(r.activityKind, { ...c.mark, source: "teacher" });
      if (!v.ok) return v;
      after = v.value;
    }
    if (sameMark(before, after)) continue;
    if (after && !ctx.rosterIds.includes(c.studentId)) return fail("นักเรียนนี้ไม่อยู่ในรายชื่อห้องที่ตรวจแล้ว จึงบันทึกไม่ได้");
    if (after) {
      marks[c.studentId] = after;
      marked.push(c.studentId);
    } else delete marks[c.studentId];
    if (everConfirmed(r)) history.push({ at: ctx.at, by: ctx.by, action: after ? "set" : "clear", studentId: c.studentId, before, after });
  }
  return ok(replaceRound(day, { ...r, marks, history, roster: addToRoster(r.roster, marked, ctx), updatedAt: ctx.at }));
}

function fillUnchecked(
  day: CheckDay,
  roundId: string,
  proposals: Record<string, MarkInput>,
  source: MarkSource,
  ctx: EditContext
): DomainResult<{ day: CheckDay; filled: string[]; skipped: string[] }> {
  const r = findRound(day, roundId);
  if (!r) return fail("ไม่พบรอบ");
  if (r.state !== "draft") return fail("เติมได้เฉพาะรอบที่ยังเป็นร่าง — รอบที่ยืนยันแล้วให้แก้รายคน");
  const marks = { ...r.marks };
  const filled: string[] = [];
  const skipped: string[] = [];
  for (const [studentId, input] of Object.entries(proposals)) {
    if (!ctx.rosterIds.includes(studentId) || marks[studentId]) {
      skipped.push(studentId);
      continue;
    }
    const v = validateMark(r.activityKind, { ...input, source });
    if (!v.ok) return v;
    marks[studentId] = v.value;
    filled.push(studentId);
  }
  return ok({ day: replaceRound(day, { ...r, marks, roster: addToRoster(r.roster, filled, ctx), updatedAt: ctx.at }), filled, skipped });
}

/** เช็คทั้งห้อง: เติมเฉพาะคนที่ยังไม่เช็คเป็นร่าง (ไม่ทับข้อยกเว้น/ค่าที่ครูกรอกแล้ว) */
export function bulkFillRound(day: CheckDay, roundId: string, mark: MarkInput, ctx: EditContext) {
  const proposals = Object.fromEntries(ctx.rosterIds.map((id) => [id, mark]));
  return fillUnchecked(day, roundId, proposals, "bulk", ctx);
}

/** ข้อเสนอจากใบลา/รอบก่อน: เติมช่องยังไม่เช็คเป็นร่าง พร้อมป้ายที่มา — ครูต้องยืนยันเอง */
export function applySuggestions(
  day: CheckDay,
  roundId: string,
  suggestions: Record<string, MarkInput>,
  source: "leave-suggestion" | "previous-round",
  ctx: EditContext
) {
  return fillUnchecked(day, roundId, suggestions, source, ctx);
}

/**
 * คัดลอกผลรอบเดิมเป็นร่างรอบใหม่ (วันเดียวกันหรือวันอื่น) — คัดลอกเฉพาะสถานะ/ประเภทลา/เหตุผลยกเว้น
 * ไม่คัดลอกมาสาย/กลับก่อน/เวลา/หมายเหตุ (เป็นเหตุการณ์ของวันนั้น) · เฉพาะนักเรียนในรายชื่อปัจจุบัน · ต้องยืนยันใหม่
 */
export function copyRoundAsDraft(
  source: { day: CheckDay; roundId: string },
  target: CheckDay,
  a: RoutineActivity,
  ctx: EditContext
): DomainResult<{ day: CheckDay; round: CheckRound; copied: number }> {
  const src = findRound(source.day, source.roundId);
  if (!src) return fail("ไม่พบรอบต้นทาง");
  if (src.activityId !== a.id) return fail("รอบต้นทางเป็นกิจกรรมอื่น");
  const started = startRound(target, a, ctx);
  if (!started.ok) return started;
  const marks: Record<string, CheckMark> = {};
  for (const [id, m] of Object.entries(src.marks)) {
    if (!ctx.rosterIds.includes(id)) continue;
    const copy: CheckMark = { status: m.status, source: "copied" };
    if (m.leaveType) copy.leaveType = m.leaveType;
    if (m.exemptReason) copy.exemptReason = m.exemptReason;
    marks[id] = copy;
  }
  const round: CheckRound = {
    ...started.value.round,
    marks,
    origin: { kind: "copied", fromDate: source.day.date, fromRoundId: src.id },
  };
  return ok({ day: replaceRound(started.value.day, round), round, copied: Object.keys(marks).length });
}

/** ครูเจ้าของบัญชียืนยันรอบ — คนที่ยังไม่เช็คคงเป็นยังไม่เช็ค (ไม่ถูกนับเป็นขาด) */
export function confirmRound(day: CheckDay, roundId: string, ctx: EditContext): DomainResult<CheckDay> {
  const r = findRound(day, roundId);
  if (!r) return fail("ไม่พบรอบ");
  if (r.state === "confirmed") return fail("รอบนี้ยืนยันแล้ว");
  const outside = Object.keys(r.marks).filter((id) => !ctx.rosterIds.includes(id));
  if (outside.length) return fail("มีผลของนักเรียนที่ไม่อยู่ในรายชื่อห้องที่ตรวจแล้ว — ล้างก่อนยืนยัน");
  // ข้อมูลเก่าไม่มีประวัติรายชื่อของวันนั้น → ยืนยันแล้วก็ยังไม่อ้างว่ารู้รายชื่อย้อนหลัง
  let roster: RosterSnapshot = r.roster;
  const snap = r.roster;
  if (snap.kind === "verified") {
    const now = new Set(ctx.rosterIds);
    const had = new Set(snap.studentIds);
    const added = ctx.rosterIds.filter((id) => !had.has(id));
    // ออกจากห้องก่อนยืนยันและยังไม่มีผล → เอาออกจากรายชื่อของรอบ (มีผลแล้ว = คงไว้ ผลของวันนั้นไม่หาย)
    const removed = snap.studentIds.filter((id) => !now.has(id) && !r.marks[id]);
    if (added.length || removed.length) {
      const change: RosterChange = { at: ctx.at, by: ctx.by, added, reason: "confirm-roster-check" };
      if (removed.length) change.removed = removed;
      roster = {
        ...snap,
        studentIds: [...snap.studentIds.filter((id) => !removed.includes(id)), ...added],
        changes: [...(snap.changes ?? []), change],
      };
    }
  }
  return ok(
    replaceRound(day, {
      ...r,
      state: "confirmed",
      confirmedAt: ctx.at,
      confirmedBy: ctx.by,
      updatedAt: ctx.at,
      roster,
      history: [...r.history, { at: ctx.at, by: ctx.by, action: "confirm", studentId: null, before: null, after: null }],
    })
  );
}

/** ตั้ง "ไม่มีกิจกรรมนี้วันนี้" — ไม่บันทึกนักเรียนว่าไม่ได้ทำ · มีผลเช็คแล้ว = ต้องจัดการผลก่อน */
export function setDayOff(day: CheckDay, activityId: string, ctx: EditContext, note?: string): DomainResult<CheckDay> {
  if (day.rounds.some((r) => r.activityId === activityId && (Object.keys(r.marks).length > 0 || everConfirmed(r)))) {
    return fail("กิจกรรมนี้มีผลเช็คของวันนี้แล้ว จึงตั้งเป็นไม่มีกิจกรรมไม่ได้");
  }
  const entry: DayOff = { at: ctx.at, by: ctx.by };
  if (note?.trim()) entry.note = note.trim();
  return ok({ ...day, rounds: day.rounds.filter((r) => r.activityId !== activityId), dayOff: { ...day.dayOff, [activityId]: entry } });
}

export function clearDayOff(day: CheckDay, activityId: string): DomainResult<CheckDay> {
  if (!day.dayOff[activityId]) return ok(day);
  const dayOff = { ...day.dayOff };
  delete dayOff[activityId];
  return ok({ ...day, dayOff });
}

// ─── สรุป ───
export type StudentDayStatus = "present" | "leave" | "absent" | "exempt" | "unchecked";
export type RoutineDayStatus = "done" | "not_done" | "exempt" | "unchecked";

/** วิธีคิดร้อยละ (คงที่ ระบุทุกผลสรุป): ตัวเศษ = มา/ทำ · ตัวหาร = เช็คแล้ว − ยกเว้น · ยังไม่เช็คไม่อยู่ในตัวหาร */
export const PERCENT_BASIS = "checked-excluding-exempt" as const;
export const PERCENT_BASIS_TEXT = "ร้อยละคิดจากนักเรียนที่เช็คแล้ว ไม่รวมผู้ได้รับยกเว้น (ยังไม่เช็คไม่นับ)";

export interface Percent {
  numerator: number;
  denominator: number;
  basis: typeof PERCENT_BASIS;
  /** null เมื่อตัวหารเป็น 0 */
  value: number | null;
}
const percent = (n: number, d: number): Percent => ({ numerator: n, denominator: d, basis: PERCENT_BASIS, value: d > 0 ? Math.round((n / d) * 1000) / 10 : null });

export interface RosterBasis {
  /** round-snapshot = รายชื่อที่บันทึกไว้กับรอบ · current-roster = วันที่ยังไม่มีรอบ ใช้รายชื่อที่ตรวจแล้วตอนนี้ · unknown = ไม่ทราบ */
  source: "round-snapshot" | "current-roster" | "unknown";
  studentIds: string[] | null;
  note?: string;
}

/** ISO datetime ที่แปลงเป็นเวลาได้จริง */
export function isIsoTime(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && Number.isFinite(Date.parse(v));
}

/** วันที่ไทยของเวลา ISO — เวลาไม่ถูกต้อง = null (ไม่ throw) */
export function thaiDateOf(iso: string): string | null {
  if (!isIsoTime(iso)) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso));
}

function rosterBasis(rounds: CheckRound[], currentRoster: string[] | null, date: string): RosterBasis {
  if (!rounds.length) {
    return currentRoster ? { source: "current-roster", studentIds: [...currentRoster] } : { source: "unknown", studentIds: null, note: UNKNOWN_ROSTER_NOTE };
  }
  if (rounds.some((r) => r.roster.kind === "unknown")) return { source: "unknown", studentIds: null, note: UNKNOWN_ROSTER_NOTE };
  const ids = new Set<string>();
  let otherDay = false;
  let unknownTime = false;
  for (const r of rounds) {
    if (r.roster.kind !== "verified") continue;
    r.roster.studentIds.forEach((i) => ids.add(i));
    const captured = thaiDateOf(r.roster.capturedAt);
    if (captured !== null && captured !== date) otherDay = true;
    if (captured === null) unknownTime = true;
  }
  const basis: RosterBasis = { source: "round-snapshot", studentIds: [...ids] };
  if (otherDay) basis.note = "รายชื่อนี้ตรวจในวันที่บันทึกผล ไม่ใช่วันที่ของผล — อาจต่างจากรายชื่อจริงของวันนั้น";
  if (unknownTime) basis.note = "ไม่ทราบเวลาที่ตรวจรายชื่อของรอบ — ตรวจข้อมูลก่อนใช้ยอดนี้";
  return basis;
}

const outsideNote = (n: number) =>
  `มีผลของนักเรียน ${n} คนที่ไม่อยู่ในรายชื่อของรอบ — ไม่นับรวมในยอด ตรวจรายชื่อหรือข้อมูลก่อนใช้ยอดนี้`;

const PRESENCE_RANK: Record<StudentDayStatus, number> = { present: 4, leave: 3, absent: 2, exempt: 1, unchecked: 0 };

export interface PresenceSummary {
  kind: "attendance" | "assembly";
  roster: RosterBasis;
  /** null เมื่อไม่ทราบรายชื่อ */
  total: number | null;
  rounds: { confirmed: number; draft: number };
  perStudent: Record<string, StudentDayStatus>;
  counts: Record<StudentDayStatus, number> & { late: number; leftEarly: number };
  /** null เมื่อไม่ทราบรายชื่อ */
  checked: number | null;
  percentPresent: Percent;
  /** มีผลแต่ไม่อยู่ในรายชื่อที่ใช้สรุป */
  notInRoster: string[];
  incomplete: boolean;
}

/**
 * สรุปมา/ขาดรายวันของชนิด attendance หรือ assembly — นับคนไม่ซ้ำข้ามรอบ/ข้ามกิจกรรมชนิดเดียวกัน
 * ค่าเริ่มต้นนับเฉพาะรอบที่ยืนยันแล้ว (ร่างแสดงเป็นจำนวนรอบร่าง) · คนเดียวมีหลายผล: มา > ลา > ขาด > ยกเว้น
 */
export function summarizePresence(
  day: CheckDay,
  kind: "attendance" | "assembly",
  opts: { currentRoster?: string[] | null; includeDrafts?: boolean } = {}
): PresenceSummary {
  const all = day.rounds.filter((r) => r.activityKind === kind);
  const used = all.filter((r) => r.state === "confirmed" || opts.includeDrafts);
  const roster = rosterBasis(used.length ? used : all, opts.currentRoster ?? null, day.date);
  const perStudent: Record<string, StudentDayStatus> = {};
  const late = new Set<string>();
  const leftEarly = new Set<string>();
  for (const id of roster.studentIds ?? []) perStudent[id] = "unchecked";
  for (const r of used) {
    for (const [id, m] of Object.entries(r.marks)) {
      const s = m.status as StudentDayStatus;
      if (PRESENCE_RANK[s] > PRESENCE_RANK[perStudent[id] ?? "unchecked"]) perStudent[id] = s;
      if (m.late) late.add(id);
      if (m.leftEarly) leftEarly.add(id);
    }
  }
  const inRoster = roster.studentIds ? new Set(roster.studentIds) : null;
  const notInRoster = inRoster ? Object.keys(perStudent).filter((id) => !inRoster.has(id)) : [];
  const counts = { present: 0, leave: 0, absent: 0, exempt: 0, unchecked: 0, late: 0, leftEarly: 0 };
  for (const [id, s] of Object.entries(perStudent)) {
    if (inRoster && !inRoster.has(id)) continue;
    counts[s] += 1;
  }
  for (const id of late) if (perStudent[id] === "present" && (!inRoster || inRoster.has(id))) counts.late += 1;
  for (const id of leftEarly) if (perStudent[id] === "present" && (!inRoster || inRoster.has(id))) counts.leftEarly += 1;
  const total = roster.studentIds ? roster.studentIds.length : null;
  const checkedKnown = counts.present + counts.leave + counts.absent + counts.exempt;
  if (notInRoster.length) roster.note = outsideNote(notInRoster.length);
  return {
    kind,
    roster,
    total,
    rounds: { confirmed: all.filter((r) => r.state === "confirmed").length, draft: all.filter((r) => r.state === "draft").length },
    perStudent,
    counts,
    checked: total === null ? null : checkedKnown,
    percentPresent: percent(counts.present, checkedKnown - counts.exempt),
    notInRoster,
    incomplete: total === null || counts.unchecked > 0 || notInRoster.length > 0,
  };
}

export interface RoutineSummary {
  activityId: string;
  activityName: string;
  status: ActivityDayStatus | "no-activity";
  roster: RosterBasis;
  total: number | null;
  rounds: { confirmed: number; draft: number };
  perStudent: Record<string, RoutineDayStatus>;
  counts: Record<RoutineDayStatus, number>;
  percentDone: Percent;
  notInRoster: string[];
  incomplete: boolean;
}

const ROUTINE_RANK: Record<RoutineDayStatus, number> = { done: 3, not_done: 2, exempt: 1, unchecked: 0 };

/** สรุปกิจวัตรหนึ่งกิจกรรม (ทำ/ไม่ได้ทำ/ยกเว้น/ยังไม่เช็ค) — "ไม่มีวันนี้" ไม่มียอดของนักเรียน */
export function summarizeRoutine(
  day: CheckDay,
  a: RoutineActivity,
  opts: { currentRoster?: string[] | null; includeDrafts?: boolean } = {}
): RoutineSummary {
  const all = day.rounds.filter((r) => r.activityId === a.id);
  const used = all.filter((r) => r.state === "confirmed" || opts.includeDrafts);
  const status = activityDayStatus(a, day);
  const off = status === "day-off";
  const roster: RosterBasis = off ? { source: "unknown" as const, studentIds: null, note: "ไม่มีกิจกรรมนี้ในวันนี้" } : rosterBasis(used.length ? used : all, opts.currentRoster ?? null, day.date);
  const perStudent: Record<string, RoutineDayStatus> = {};
  for (const id of roster.studentIds ?? []) perStudent[id] = "unchecked";
  for (const r of used) {
    for (const [id, m] of Object.entries(r.marks)) {
      const s = m.status as RoutineDayStatus;
      if (ROUTINE_RANK[s] > ROUTINE_RANK[perStudent[id] ?? "unchecked"]) perStudent[id] = s;
    }
  }
  const inRoster = roster.studentIds ? new Set(roster.studentIds) : null;
  const counts = { done: 0, not_done: 0, exempt: 0, unchecked: 0 };
  for (const [id, s] of Object.entries(perStudent)) if (!inRoster || inRoster.has(id)) counts[s] += 1;
  const notInRoster = inRoster ? Object.keys(perStudent).filter((id) => !inRoster.has(id)) : [];
  if (notInRoster.length) roster.note = outsideNote(notInRoster.length);
  const total = roster.studentIds ? roster.studentIds.length : null;
  return {
    activityId: a.id,
    activityName: all[0]?.activityName ?? currentName(a),
    status: off ? "no-activity" : status,
    roster,
    total,
    rounds: { confirmed: all.filter((r) => r.state === "confirmed").length, draft: all.filter((r) => r.state === "draft").length },
    perStudent,
    counts,
    percentDone: percent(counts.done, counts.done + counts.not_done),
    notInRoster,
    incomplete: !off && (total === null || counts.unchecked > 0 || notInRoster.length > 0),
  };
}

// ─── ข้อขัดกัน (แจ้งทบทวน ไม่แก้ผล) ───
export type ConflictType = "routine-while-not-present" | "assembly-present-class-not-present" | "rounds-disagree";
export interface Conflict {
  id: string;
  type: ConflictType;
  studentId: string;
  roundIds: string[];
  involvesDraft: boolean;
  signature: string;
  message: string;
  acknowledged: boolean;
}

const signatureOf = (day: CheckDay, studentId: string, roundIds: string[]) =>
  roundIds.map((id) => `${id}=${JSON.stringify(findRound(day, id)?.marks[studentId] ?? null)}`).join("|");

/** หาผลที่ขัดกันในวันเดียว (ทุกรอบ รวมร่าง) — ทบทวนแล้วและผลไม่เปลี่ยน = acknowledged */
export function findConflicts(day: CheckDay): Conflict[] {
  const out: Conflict[] = [];
  const push = (type: ConflictType, studentId: string, rounds: CheckRound[], message: string) => {
    const roundIds = rounds.map((r) => r.id).sort();
    const id = `${type}:${studentId}:${roundIds.join(",")}`;
    const signature = signatureOf(day, studentId, roundIds);
    out.push({ id, type, studentId, roundIds, involvesDraft: rounds.some((r) => r.state === "draft"), signature, message, acknowledged: day.reviewed[id]?.signature === signature });
  };
  const byKind = (k: ActivityKind) => day.rounds.filter((r) => r.activityKind === k);
  const students = new Set(day.rounds.flatMap((r) => Object.keys(r.marks)));
  for (const sid of students) {
    const classRounds = byKind("attendance").filter((r) => r.marks[sid]);
    const classPresent = classRounds.some((r) => r.marks[sid].status === "present");
    const classNotPresent = classRounds.filter((r) => ["absent", "leave"].includes(r.marks[sid].status));
    if (!classPresent && classNotPresent.length) {
      const done = byKind("routine").filter((r) => r.marks[sid]?.status === "done");
      if (done.length) push("routine-while-not-present", sid, [...classNotPresent, ...done], "บันทึกว่าขาด/ลาเรียน แต่มีกิจวัตรว่าทำแล้ว");
      const assembly = byKind("assembly").filter((r) => r.marks[sid]?.status === "present");
      if (assembly.length) push("assembly-present-class-not-present", sid, [...classNotPresent, ...assembly], "เข้าแถวแต่บันทึกว่าขาด/ลาเรียน");
    }
    const groups = new Map<string, CheckRound[]>();
    for (const r of day.rounds) if (r.marks[sid]) groups.set(r.activityId, [...(groups.get(r.activityId) ?? []), r]);
    for (const rounds of groups.values()) {
      if (rounds.length < 2) continue;
      const st = new Set(rounds.map((r) => r.marks[sid].status).filter((s) => s !== "exempt"));
      const disagree = (st.has("present") && (st.has("absent") || st.has("leave"))) || (st.has("done") && st.has("not_done"));
      if (disagree) push("rounds-disagree", sid, rounds, "ผลหลายรอบของกิจกรรมเดียวกันไม่ตรงกัน");
    }
  }
  return out;
}

/** ครูทบทวนแล้ว (ผลไม่ถูกแก้) — ผลเปลี่ยนภายหลังจะกลับมาให้ทบทวนอีก */
export function acknowledgeConflict(day: CheckDay, conflict: Conflict, ctx: EditContext): DomainResult<CheckDay> {
  const current = findConflicts(day).find((c) => c.id === conflict.id);
  if (!current) return fail("ไม่พบรายการนี้แล้ว (ผลอาจถูกแก้ไป)");
  return ok({ ...day, reviewed: { ...day.reviewed, [current.id]: { at: ctx.at, by: ctx.by, signature: current.signature } } });
}

// ─── ตรวจรูปแบบข้อมูลที่อ่านจาก storage ───
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const KINDS: readonly string[] = ["attendance", "assembly", "routine"];

export function isActivity(v: unknown): v is RoutineActivity {
  return (
    isObj(v) &&
    isStr(v.id) && !!v.id &&
    KINDS.includes(v.kind as string) &&
    Array.isArray(v.names) && v.names.length > 0 &&
    v.names.every((n) => isObj(n) && isStr(n.name) && isIsoTime(n.from)) &&
    typeof v.order === "number" &&
    typeof v.hidden === "boolean" &&
    validWeekdays(v.weekdays) &&
    isIsoTime(v.createdAt)
  );
}

const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

function isRosterSnapshot(v: unknown): boolean {
  if (!isObj(v)) return false;
  if (v.kind === "unknown") return isStr(v.note);
  if (v.kind !== "verified" || !isStrArray(v.studentIds) || !isIsoTime(v.capturedAt)) return false;
  if (v.changes === undefined) return true;
  return (
    Array.isArray(v.changes) &&
    v.changes.every(
      (c) =>
        isObj(c) &&
        isIsoTime(c.at) &&
        isStr(c.by) &&
        isStrArray(c.added) &&
        (c.removed === undefined || isStrArray(c.removed)) &&
        (c.reason === "marked-after-roster-change" || c.reason === "confirm-roster-check")
    )
  );
}

function isRound(v: unknown): v is CheckRound {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.activityId) || !isStr(v.activityName) || !KINDS.includes(v.activityKind as string)) return false;
  const kind = v.activityKind as ActivityKind;
  if (!Number.isInteger(v.roundNo) || (v.roundNo as number) < 1 || v.id !== `${v.activityId}#${v.roundNo}`) return false;
  if ((v.state !== "draft" && v.state !== "confirmed") || !isObj(v.marks)) return false;
  if (!Object.values(v.marks).every((m) => validateMark(kind, m).ok)) return false;
  const origin = v.origin;
  const originOk = isObj(origin) && ["teacher", "copied", "legacy-unverified"].includes(origin.kind as string);
  // ยืนยันแล้ว ⇔ มีเวลาและผู้ยืนยัน (ไม่มีการเปิดรอบกลับเป็นร่าง)
  const confirmOk =
    v.state === "confirmed" ? isIsoTime(v.confirmedAt) && isStr(v.confirmedBy) && !!v.confirmedBy : v.confirmedAt === null && v.confirmedBy === null;
  const markOrNull = (m: unknown) => m === null || validateMark(kind, m).ok;
  const historyOk =
    Array.isArray(v.history) &&
    v.history.every(
      (e) =>
        isObj(e) &&
        isIsoTime(e.at) &&
        isStr(e.by) &&
        ["set", "clear", "confirm"].includes(e.action as string) &&
        (e.studentId === null || isStr(e.studentId)) &&
        markOrNull(e.before) &&
        markOrNull(e.after)
    );
  return isRosterSnapshot(v.roster) && originOk && isIsoTime(v.createdAt) && isIsoTime(v.updatedAt) && confirmOk && historyOk;
}

export function isCheckDay(v: unknown): v is CheckDay {
  return (
    isObj(v) &&
    v.v === 1 &&
    isStr(v.roomId) &&
    isThaiDate(v.date) &&
    Array.isArray(v.rounds) &&
    v.rounds.every(isRound) &&
    new Set((v.rounds as CheckRound[]).map((r) => r.id)).size === v.rounds.length &&
    isObj(v.dayOff) &&
    Object.values(v.dayOff).every((d) => isObj(d) && isIsoTime(d.at) && isStr(d.by)) &&
    isObj(v.reviewed) &&
    Object.values(v.reviewed).every((d) => isObj(d) && isIsoTime(d.at) && isStr(d.by) && isStr(d.signature))
  );
}
