// 📌 หน้าที่: ตัวช่วยล้วนของหน้า "บันทึกประจำวัน" (SYSTEM-9 / R3) — URL, วันที่, ป้ายสถานะ, ค่าที่ยังบันทึกไม่ได้
import { formatThaiDate, isThaiDate, type ActivityKind, type CheckMark, type CheckRound, type MarkInput, type MarkStatus } from "./domain";

export const DAILY_PATH = "/dashboard/classroom/daily";

/** อ่าน `?date=` — ไม่มี = null (ใช้วันนี้), ผิดรูป = invalid */
export function readDateParam(search: string): { date: string | null; invalid: boolean } {
  const raw = new URLSearchParams(search).get("date");
  if (raw === null || raw === "") return { date: null, invalid: false };
  return isThaiDate(raw) ? { date: raw, invalid: false } : { date: null, invalid: true };
}

/** URL ของหน้าบันทึกประจำวัน (คง query อื่นของหน้าเดิมไว้) */
export function dailyUrl(currentHref: string, roomId: string | null, date: string | null, activityId?: string | null): string {
  const url = new URL(currentHref);
  if (roomId) url.searchParams.set("room", roomId);
  else url.searchParams.delete("room");
  if (date) url.searchParams.set("date", date);
  else url.searchParams.delete("date");
  if (activityId !== undefined) {
    if (activityId) url.searchParams.set("act", activityId);
    else url.searchParams.delete("act");
  }
  return url.toString();
}

/** Entry hints only; the workspace still verifies account/room access before reading or writing. */
export function dailyEntryHref(roomId: string | null, date: string | null, activityId: string | null = null): string {
  if (date !== null && !isThaiDate(date)) throw new Error("วันที่บันทึกไม่ถูกต้อง");
  const url = new URL(dailyUrl(`https://classplus.invalid${DAILY_PATH}`, roomId, date, activityId));
  return `${url.pathname}${url.search}`;
}

/** An explicit unavailable activity must not fall back to a different recording target. */
export function selectDailyActivity<T extends { activity: { id: string }; status: string }>(search: string, entries: readonly T[]): T | null {
  const requested = new URLSearchParams(search).get("act");
  if (requested) return entries.find((entry) => entry.activity.id === requested) ?? null;
  return entries.find((entry) => entry.status === "scheduled") ?? entries[0] ?? null;
}

export function shiftThaiDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
}

/** บริบทของข้อมูลบนหน้าจอ: ผลใดๆ ต้องตรงบริบทปัจจุบันจึงใช้ได้ */
export const contextKey = (userId: string | null, roomId: string | null, date: string) => (userId && roomId ? `${userId}|${roomId}|${date}` : null);

export interface StatusOption {
  status: MarkStatus;
  label: string;
  /** แป้นลัด */
  key: string;
  tone: "success" | "danger" | "warning" | "muted";
}

export function statusOptions(kind: ActivityKind): StatusOption[] {
  if (kind === "routine") {
    return [
      { status: "done", label: "ทำ", key: "1", tone: "success" },
      { status: "not_done", label: "ไม่ได้ทำ", key: "2", tone: "danger" },
      { status: "exempt", label: "ยกเว้น", key: "3", tone: "muted" },
    ];
  }
  return [
    { status: "present", label: "มา", key: "1", tone: "success" },
    { status: "absent", label: "ขาด", key: "2", tone: "danger" },
    { status: "leave", label: "ลา", key: "3", tone: "warning" },
    { status: "exempt", label: "ยกเว้น", key: "4", tone: "muted" },
  ];
}

export const KIND_LABEL: Record<ActivityKind, string> = {
  attendance: "เข้าเรียน (มา/ขาด/ลา)",
  assembly: "เข้าแถว (มา/ขาด/ลา)",
  routine: "กิจวัตร (ทำ/ไม่ได้ทำ)",
};

export const WEEKDAY_LABELS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const LEAVE_LABEL = { sick: "ลาป่วย", personal: "ลากิจ", other: "ลาอื่น ๆ" } as const;

/** ข้อความสั้นของผลเช็ค (ใช้ในประวัติ/ตัวอย่างการวาง) */
export function markText(kind: ActivityKind, m: CheckMark | MarkInput | null | undefined): string {
  if (!m) return "ยังไม่เช็ค";
  const base = statusOptions(kind).find((o) => o.status === m.status)?.label ?? m.status;
  const parts = [m.status === "leave" && m.leaveType ? LEAVE_LABEL[m.leaveType] : base];
  if (m.late) parts.push(m.arrivedAt ? `สาย ${m.arrivedAt}` : "สาย");
  if (m.leftEarly) parts.push(m.leftAt ? `กลับก่อน ${m.leftAt}` : "กลับก่อน");
  if (m.exemptReason) parts.push(m.exemptReason);
  return parts.join(" · ");
}

/** ป้ายที่มาของค่า (ค่าที่ครูไม่ได้กรอกเองต้องเห็นชัด) */
export function sourceLabel(m: CheckMark | null | undefined): string | null {
  switch (m?.source) {
    case "bulk":
      return "จากเช็คทั้งห้อง";
    case "copied":
      return "คัดลอกจากรอบก่อน";
    case "leave-suggestion":
      return "จากใบลา (ข้อเสนอ)";
    case "previous-round":
      return "จากรอบก่อน (ข้อเสนอ)";
    case "legacy-unverified":
      return "ข้อมูลเก่ายังไม่ยืนยัน";
    default:
      return null;
  }
}

export function originLabel(r: CheckRound): string | null {
  if (r.origin.kind === "copied") return `คัดลอกจาก ${formatThaiDate(r.origin.fromDate)} (รอบ ${r.origin.fromRoundId.split("#")[1] ?? "?"})`;
  if (r.origin.kind === "legacy-unverified") return "นำเข้าจากข้อมูลเก่า — ต้องตรวจและยืนยันเอง";
  return null;
}

/** ค่าที่ครูกรอกแต่ยังบันทึกไม่ได้ ผูกกับบริบท (บัญชี+ห้อง+วัน) + รอบ */
export interface PendingEdits {
  key: string;
  roundId: string;
  changes: Record<string, MarkInput | null>;
  message: string;
}

/**
 * SYSTEM-9A: ค่าค้างแยกตามรอบ — บันทึก/ล้มของรอบหนึ่งไม่แทนหรือล้างค่าค้างของรอบอื่น
 * คีย์ = บริบท + รอบ · เปลี่ยนบริบท = ทิ้งเฉพาะของบริบทเดิม (ไม่พาไปบันทึกที่อื่น)
 */
export type PendingMap = Readonly<Record<string, PendingEdits>>;
export const pendingId = (key: string, roundId: string) => `${key}|${roundId}`;

export function pendingFor(map: PendingMap, key: string, roundId: string): Record<string, MarkInput | null> | null {
  return map[pendingId(key, roundId)]?.changes ?? null;
}

/** รวมค่าค้างของรอบเดียวกันกับค่าใหม่ (รอบอื่นไม่เกี่ยว) */
export function mergeRoundChanges(
  map: PendingMap,
  key: string,
  roundId: string,
  changes: Array<{ studentId: string; mark: MarkInput | null }>
): Record<string, MarkInput | null> {
  const base = { ...(pendingFor(map, key, roundId) ?? {}) };
  for (const c of changes) base[c.studentId] = c.mark;
  return base;
}

export function withPending(map: PendingMap, entry: PendingEdits): PendingMap {
  return { ...map, [pendingId(entry.key, entry.roundId)]: entry };
}

export function withoutPending(map: PendingMap, key: string, roundId: string): PendingMap {
  const next = { ...map };
  delete next[pendingId(key, roundId)];
  return next;
}

/** ค่าค้างของบริบทนี้ เรียงตามรอบ */
export function pendingInContext(map: PendingMap, key: string | null): PendingEdits[] {
  return key ? Object.values(map).filter((p) => p.key === key).sort((a, b) => a.roundId.localeCompare(b.roundId)) : [];
}

/** เก็บเฉพาะค่าค้างของบริบทปัจจุบัน — คืนจำนวนรายการที่ถูกทิ้ง */
export function keepContext(map: PendingMap, key: string | null): { map: PendingMap; dropped: number } {
  const kept = Object.fromEntries(Object.entries(map).filter(([, p]) => p.key === key));
  const dropped = Object.keys(map).length - Object.keys(kept).length;
  return { map: dropped ? kept : map, dropped };
}

export const pendingCount = (list: PendingEdits[]) => list.reduce((n, p) => n + Object.keys(p.changes).length, 0);

export const pendingList = (changes: Record<string, MarkInput | null>) =>
  Object.entries(changes).map(([studentId, mark]) => ({ studentId, mark }));

export const formatTime = (iso: string | null | undefined) =>
  iso && Number.isFinite(Date.parse(iso))
    ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(iso))
    : "-";
