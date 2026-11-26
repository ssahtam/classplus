// 📌 หน้าที่: อ่านผลเช็คชื่อ/กิจวัตรเก่าแบบ global (legacy-unverified) และนำเข้าเมื่อครูเลือกเอง (SYSTEM-8 / R2)
// คีย์เดิม (DailyTrioAttendanceModal — ไม่แยกบัญชี): `classroom_attendance_<ห้อง>_<วัน>`, `classroom_routines_<ห้อง>_<วัน>`,
//   `classroom_remarks_<ห้อง>_<วัน>`, `classroom_checkin_times_<ห้อง>_<วัน>`
// - อ่านอย่างเดียว: ไม่ลบ/ไม่เขียนทับคีย์เดิม · ไม่ย้ายอัตโนมัติ · ไม่เป็นข้อมูลของบัญชีจนกว่าครูยืนยันนำเข้า
// - ระบบเดิมเติมค่าเอง (ไม่เช็ค = มา, นม/แปรงฟันตามสถานะ, เวลา 07:45/08:15, มื้อกลางวันจากสถานะ) แยกจากค่าที่ครูกรอกไม่ได้
//   → นำเข้าเป็น "ร่าง" ที่มา legacy-unverified เท่านั้น (ไม่ยืนยันแทนครู) · ไม่นำเข้าเวลาและมื้อกลางวัน · รายชื่อของวันนั้น = ไม่ทราบ
// - เฉพาะนักเรียนในรายชื่อที่ตรวจแล้วของห้อง · กิจกรรมที่บัญชีมีผลของวันนั้นแล้ว = ข้าม (ไม่ทับ)
// - เขียนหลายคีย์ผ่าน commitJournaledImport (ล้มกลางทาง = ย้อนทั้งหมด ลองใหม่ได้) · log กันนำเข้าซ้ำ
import {
  DEFAULT_ACTIVITY_SPECS,
  UNKNOWN_ROSTER_NOTE,
  isThaiDate,
  type CheckDay,
  type CheckMark,
  type CheckRound,
} from "@/lib/routine-check/domain";
import { readAccountJson, storeError, type StorageLike, type StoreResult } from "./account-storage";
import { commitJournaledImport, textHash } from "./legacy-import-journal";
import { loadCheckDay, ROUTINE_STORE_NAMES, type RoomAccess } from "./routine-check-store";

export const LEGACY_ROUTINE_PREFIXES = {
  attendance: "classroom_attendance_",
  routines: "classroom_routines_",
  remarks: "classroom_remarks_",
  times: "classroom_checkin_times_",
} as const;

export const LEGACY_ROUTINE_NOTE =
  "คัดลอกจากข้อมูลเช็คชื่อเก่าในเครื่องที่ไม่ทราบเจ้าของ — ระบบเดิมอาจเติมค่าเอง (ไม่เช็ค = มา, ดื่มนม/แปรงฟันตามสถานะมาเรียน) จึงเป็นร่างที่ครูต้องตรวจและยืนยันเอง · ไม่นำเข้าเวลาและมื้อกลางวัน";

const LEGACY_ATTENDANCE = new Set(["present", "absent", "leave", "late"]);
const ACT = {
  class: DEFAULT_ACTIVITY_SPECS.find((s) => s.id === "default:class")!,
  milk: DEFAULT_ACTIVITY_SPECS.find((s) => s.id === "default:milk")!,
  teeth: DEFAULT_ACTIVITY_SPECS.find((s) => s.id === "default:teeth")!,
};

export type LegacyDayStatus = "importable" | "already-imported" | "conflict" | "unreadable";

export interface LegacyRoutineDay {
  date: string;
  status: LegacyDayStatus;
  fingerprint: string;
  /** จำนวนผลที่นำเข้าได้ (เฉพาะนักเรียนในรายชื่อที่ตรวจแล้ว) */
  counts: { attendance: number; milk: number; teeth: number };
  /** นักเรียนในข้อมูลเก่าที่ไม่อยู่ในรายชื่อห้องตอนนี้ (ไม่นำเข้า) */
  outsideRoster: number;
  /** กิจกรรมที่บัญชีมีผลวันนั้นแล้ว (ข้าม) */
  skippedActivities: string[];
  ignored: { times: boolean; lunch: boolean };
  message?: string;
  rows: Array<{ id: string; attendance?: CheckMark; milk?: CheckMark; teeth?: CheckMark; lunch?: boolean; assembly?: string }>;
}

interface Parsed {
  attendance: Record<string, string> | null;
  routines: Record<string, { milk?: unknown; teeth?: unknown; lunch?: unknown }> | null;
  remarks: Record<string, string> | null;
  hasTimes: boolean;
  assessments: Record<string, unknown>;
  raw: string;
}

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function readParsed(storage: StorageLike, roomId: string, date: string): Parsed | "unreadable" | null {
  const get = (prefix: string) => storage.getItem(`${prefix}${roomId}_${date}`);
  const raws = { a: get(LEGACY_ROUTINE_PREFIXES.attendance), r: get(LEGACY_ROUTINE_PREFIXES.routines), m: get(LEGACY_ROUTINE_PREFIXES.remarks), t: get(LEGACY_ROUTINE_PREFIXES.times), assessments: get("classroom_assessments_") };
  if (raws.a === null && raws.r === null && raws.assessments === null) return null;
  try {
    const a: unknown = raws.a === null ? null : JSON.parse(raws.a);
    const r: unknown = raws.r === null ? null : JSON.parse(raws.r);
    const m: unknown = raws.m === null ? null : JSON.parse(raws.m);
    const assessments: unknown = raws.assessments === null ? {} : JSON.parse(raws.assessments);
    if (!isMap(assessments)) return "unreadable";
    if ((a !== null && !isMap(a)) || (r !== null && !isMap(r)) || (m !== null && !isMap(m))) return "unreadable";
    return {
      attendance: a as Record<string, string> | null,
      routines: r as Parsed["routines"],
      remarks: m as Record<string, string> | null,
      hasTimes: raws.t !== null,
      assessments,
      raw: JSON.stringify([raws.a, raws.r, raws.m]),
    };
  } catch {
    return "unreadable";
  }
}

/** วันที่ที่มีข้อมูลเก่าของห้องนี้ (สแกนชื่อคีย์ — ไม่อ่านห้องอื่น) */
function legacyDates(storage: StorageLike, roomId: string): string[] {
  const dates = new Set<string>();
  const n = storage.length ?? 0;
  for (let i = 0; i < n; i++) {
    const key = storage.key?.(i);
    if (!key) continue;
    for (const prefix of [LEGACY_ROUTINE_PREFIXES.attendance, LEGACY_ROUTINE_PREFIXES.routines, "classroom_assessments_"]) {
      const head = `${prefix}${roomId}_`;
      if (key.startsWith(head) && isThaiDate(key.slice(head.length))) dates.add(key.slice(head.length));
    }
  }
  return [...dates].sort();
}

interface ImportLog {
  v: 1;
  fingerprints: string[];
  log: Array<{ date: string; fingerprint: string; importedAt: string }>;
}
const isLog = (v: unknown): v is ImportLog => isMap(v) && v.v === 1 && Array.isArray(v.fingerprints) && Array.isArray(v.log);

function buildRounds(p: Parsed, roster: Set<string>, at: string) {
  const marks = { class: {} as Record<string, CheckMark>, milk: {} as Record<string, CheckMark>, teeth: {} as Record<string, CheckMark> };
  const outside = new Set<string>();
  for (const [id, item] of Object.entries(p.assessments)) {
    if (!roster.has(id) && isMap(item) && typeof item.assembly === "string") outside.add(id);
  }
  for (const [id, st] of Object.entries(p.attendance ?? {})) {
    if (!LEGACY_ATTENDANCE.has(st)) continue;
    if (!roster.has(id)) {
      outside.add(id);
      continue;
    }
    const m: CheckMark = { status: st === "late" ? "present" : (st as CheckMark["status"]), source: "legacy-unverified" };
    if (st === "late") m.late = true; // ไม่นำเวลาเดิมมา (อาจเป็นค่าที่ระบบเติม)
    const note = p.remarks?.[id];
    if (typeof note === "string" && note.trim()) m.note = note.trim().slice(0, 500);
    marks.class[id] = m;
  }
  for (const [id, v] of Object.entries(p.routines ?? {})) {
    if (!isMap(v)) continue;
    if (!roster.has(id)) {
      outside.add(id);
      continue;
    }
    for (const k of ["milk", "teeth"] as const) {
      if (typeof v[k] === "boolean") marks[k][id] = { status: v[k] ? "done" : "not_done", source: "legacy-unverified" };
    }
  }
  const round = (spec: (typeof ACT)[keyof typeof ACT], m: Record<string, CheckMark>): CheckRound => ({
    id: `${spec.id}#1`,
    activityId: spec.id,
    activityName: spec.name,
    activityKind: spec.kind,
    roundNo: 1,
    state: "draft",
    marks: m,
    roster: { kind: "unknown", note: UNKNOWN_ROSTER_NOTE },
    origin: { kind: "legacy-unverified", note: LEGACY_ROUTINE_NOTE },
    createdAt: at,
    updatedAt: at,
    confirmedAt: null,
    confirmedBy: null,
    history: [],
  });
  return {
    rounds: { class: round(ACT.class, marks.class), milk: round(ACT.milk, marks.milk), teeth: round(ACT.teeth, marks.teeth) },
    outside: outside.size,
  };
}

/** ดูตัวอย่างข้อมูลเก่าของห้องนี้ (ไม่เขียนอะไร) */
export function scanLegacyRoutineData(storage: StorageLike, access: RoomAccess, selectedDates?: readonly string[]): StoreResult<LegacyRoutineDay[]> {
  const logRes = readAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.legacyImports(access.roomId), isLog);
  if (!logRes.ok) return logRes;
  const done = new Set(logRes.value?.fingerprints ?? []);
  const roster = new Set(access.studentIds);
  const out: LegacyRoutineDay[] = [];
  let dates: string[];
  try {
    dates = selectedDates ? [...new Set(selectedDates.filter(isThaiDate))] : legacyDates(storage, access.roomId);
  } catch {
    return storeError("unavailable");
  }
  for (const date of dates) {
    let p: ReturnType<typeof readParsed>;
    try { p = readParsed(storage, access.roomId, date); } catch { return storeError("unavailable"); }
    if (p === null) continue;
    const base = { date, outsideRoster: 0, skippedActivities: [] as string[], counts: { attendance: 0, milk: 0, teeth: 0 } };
    if (p === "unreadable") {
      out.push({ ...base, rows: [], status: "unreadable", fingerprint: "", ignored: { times: false, lunch: false }, message: "ข้อมูลเก่าวันนี้อ่านไม่ได้ (รูปแบบเสีย) — ไม่นำเข้า" });
      continue;
    }
    const fingerprint = `${access.roomId}:${date}:${textHash(p.raw)}`;
    const day = loadCheckDay(access, date, storage);
    if (!day.ok) return day;
    const built = buildRounds(p, roster, "");
    const rows: LegacyRoutineDay["rows"] = [];
    for (const id of roster) {
      const routine = p.routines?.[id];
      const assessment = p.assessments[id];
      const lunch = isMap(routine) && typeof routine.lunch === "boolean" ? routine.lunch : undefined;
      const assembly = isMap(assessment) && typeof assessment.assembly === "string" ? assessment.assembly : undefined;
      const attendance = built.rounds.class.marks[id], milk = built.rounds.milk.marks[id], teeth = built.rounds.teeth.marks[id];
      if (attendance || milk || teeth || lunch !== undefined || assembly !== undefined) rows.push({ id, attendance, milk, teeth, lunch, assembly });
    }
    const skipped = (["class", "milk", "teeth"] as const).filter((k) => day.value.rounds.some((r) => r.activityId === ACT[k].id) || day.value.dayOff[ACT[k].id]);
    const counts = {
      attendance: skipped.includes("class") ? 0 : Object.keys(built.rounds.class.marks).length,
      milk: skipped.includes("milk") ? 0 : Object.keys(built.rounds.milk.marks).length,
      teeth: skipped.includes("teeth") ? 0 : Object.keys(built.rounds.teeth.marks).length,
    };
    const status: LegacyDayStatus = done.has(fingerprint)
      ? "already-imported"
      : counts.attendance + counts.milk + counts.teeth === 0
      ? "conflict"
      : "importable";
    out.push({
      date,
      rows,
      status,
      fingerprint,
      counts,
      outsideRoster: built.outside,
      skippedActivities: skipped.map((k) => ACT[k].name),
      ignored: { times: p.hasTimes, lunch: true },
      message: status === "conflict" ? "ไม่มีผลที่จะเพิ่มเป็นร่างสำหรับวันนี้" : undefined,
    });
  }
  return { ok: true, value: out };
}

/** นำเข้าวันที่ครูเลือก (ร่าง legacy-unverified) — ต้นฉบับไม่เปลี่ยน · วันที่นำเข้าแล้ว/ชน = ข้าม */
export function importLegacyRoutineDays(
  storage: StorageLike,
  access: RoomAccess,
  dates: string[],
  now: Date = new Date(),
  reviewed?: LegacyRoutineDay
): StoreResult<{ imported: string[]; skipped: string[] }> {
  const scan = scanLegacyRoutineData(storage, access, dates);
  if (!scan.ok) return scan;
  if (reviewed && (dates.length !== 1 || JSON.stringify(scan.value[0]) !== JSON.stringify(reviewed))) {
    return storeError("write-failed", "ข้อมูลเปลี่ยนหลังเปิดดู กรุณาตรวจอีกครั้งก่อนสร้างร่าง");
  }
  const at = now.toISOString();
  const roster = new Set(access.studentIds);
  const pick = scan.value.filter((d) => dates.includes(d.date) && d.status === "importable");
  const skipped = dates.filter((d) => !pick.some((p) => p.date === d));
  if (!pick.length) return { ok: true, value: { imported: [], skipped } };

  const writes: Array<{ name: string; value: unknown }> = [];
  for (const entry of pick) {
    let p: ReturnType<typeof readParsed>;
    try { p = readParsed(storage, access.roomId, entry.date); } catch { return storeError("unavailable"); }
    if (!p || p === "unreadable" || entry.fingerprint !== `${access.roomId}:${entry.date}:${textHash(p.raw)}`) return storeError("corrupt", `${entry.date}: ข้อมูลเก่าเปลี่ยนระหว่างนำเข้า ลองใหม่`);
    const cur = loadCheckDay(access, entry.date, storage);
    if (!cur.ok) return cur;
    const built = buildRounds(p, roster, at);
    const day: CheckDay = cur.value;
    if ((["class", "milk", "teeth"] as const).some((k) => Boolean(day.rounds.some((r) => r.activityId === ACT[k].id) || day.dayOff[ACT[k].id]) !== entry.skippedActivities.includes(ACT[k].name))) return storeError("write-failed", "ผลวันนี้เปลี่ยนแล้ว กรุณาตรวจอีกครั้ง");
    const add = (["class", "milk", "teeth"] as const)
      .filter((k) => !entry.skippedActivities.includes(ACT[k].name) && Object.keys(built.rounds[k].marks).length > 0)
      .map((k) => built.rounds[k]);
    writes.push({ name: ROUTINE_STORE_NAMES.day(access.roomId, entry.date), value: { ...day, rounds: [...day.rounds, ...add] } });
  }

  const logRes = readAccountJson(storage, access.userId, ROUTINE_STORE_NAMES.legacyImports(access.roomId), isLog);
  if (!logRes.ok) return logRes;
  const prev = logRes.value ?? { v: 1 as const, fingerprints: [], log: [] };
  const log: ImportLog = {
    v: 1,
    fingerprints: [...prev.fingerprints, ...pick.map((p) => p.fingerprint)],
    log: [...prev.log, ...pick.map((p) => ({ date: p.date, fingerprint: p.fingerprint, importedAt: at }))],
  };
  const res = commitJournaledImport(storage, access.userId, {
    stamp: at,
    fingerprints: pick.map((p) => p.fingerprint),
    writes,
    list: null,
    log: { name: ROUTINE_STORE_NAMES.legacyImports(access.roomId), value: log },
  });
  if (!res.ok) return res;
  return { ok: true, value: { imported: pick.map((p) => p.date), skipped } };
}
