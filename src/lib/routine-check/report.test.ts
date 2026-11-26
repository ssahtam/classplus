// Usage: npx tsx --test src/lib/routine-check/report.test.ts
// SYSTEM-10 / R5: รายงานบันทึกประจำวันหลายวัน (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UNKNOWN_ROSTER_NOTE,
  confirmRound,
  defaultActivities,
  emptyDay,
  renameActivity,
  setActivityHidden,
  setDayOff,
  setMarks,
  startRound,
  thaiDateRange,
  type CheckDay,
  type EditContext,
  type MarkInput,
  type RoutineActivity,
} from "./domain";
import { buildRoutineReport, monthRange, reportRangeFromSearch } from "./report";

const ROOM = "11111111-1111-4111-8111-111111111111";
const T = (date: string) => `${date}T02:00:00.000Z`;
const ctx = (date: string, roster: string[]): EditContext => ({ by: "teacher-a", at: T(date), rosterIds: roster });
const acts = defaultActivities("2026-11-01T00:00:00.000Z");
const A = (id: string) => acts.find((a) => a.id === `default:${id}`)!;

function must<T>(r: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}
/** หนึ่งรอบของกิจกรรม: marks แล้วยืนยัน (confirm=false = ร่าง) */
function round(day: CheckDay, a: RoutineActivity, roster: string[], marks: Record<string, MarkInput>, confirm = true): CheckDay {
  const c = ctx(day.date, roster);
  const s = must(startRound(day, a, c));
  let d = must(setMarks(s.day, s.round.id, Object.entries(marks).map(([studentId, mark]) => ({ studentId, mark })), c));
  if (confirm) d = must(confirmRound(d, s.round.id, c));
  return d;
}
function days(from: string, to: string, build: Record<string, (d: CheckDay) => CheckDay> = {}) {
  return must(thaiDateRange(from, to)).map((date) => (build[date] ? build[date](emptyDay(ROOM, date)) : emptyDay(ROOM, date)));
}
const P = { status: "present" } as const;
const X = { status: "absent" } as const;
const E = { status: "exempt" } as const;

test("ช่วงเดือน/ข้ามปี: เดือนกุมภาพันธ์, ปีอธิกสุรทิน, from/to ข้ามปี, ค่าผิดรูป", () => {
  assert.deepEqual(must(monthRange("2026-02")), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(must(monthRange("2028-02")), { from: "2028-02-01", to: "2028-02-29" });
  assert.equal(monthRange("2026-13").ok, false);
  assert.deepEqual(must(reportRangeFromSearch("?from=2026-12-30&to=2027-01-02", "2026-11-09")), { from: "2026-12-30", to: "2027-01-02", month: null });
  assert.deepEqual(must(reportRangeFromSearch("?date=2026-12-05", "2026-11-09")), { from: "2026-12-01", to: "2026-12-31", month: "2026-12" });
  assert.deepEqual(must(reportRangeFromSearch("", "2026-11-09")).month, "2026-11");
  assert.equal(reportRangeFromSearch("?from=2026-12-30", "2026-11-09").ok, false, "both ends required");
  assert.equal(reportRangeFromSearch("?from=2026-01-01&to=2026-06-01", "2026-11-09").ok, false, "range too long");
  const cross = days("2026-12-30", "2027-01-02", { "2026-12-31": (d) => round(d, A("class"), ["s1"], { s1: P }), "2027-01-02": (d) => round(d, A("class"), ["s1"], { s1: X }) });
  const r = must(buildRoutineReport(cross, acts, { activityIds: ["default:class"] }));
  assert.deepEqual(r.recordedDates, ["2026-12-31", "2027-01-02"]);
  assert.deepEqual([r.activities[0].personDays.present, r.activities[0].personDays.absent], [1, 1]);
});

test("รวมหลายวัน: คน-วัน, ร้อยละจาก Σตัวเศษ/Σตัวหาร (ไม่เฉลี่ยร้อยละรายวัน), หลายรอบในวันเดียวไม่นับซ้ำ", () => {
  const ds = days("2026-11-09", "2026-11-12", {
    // วันที่ 9: 2 รอบ คนเดิม → มา 2 คน (ไม่ใช่ 4)
    "2026-11-09": (d) => round(round(d, A("class"), ["s1", "s2"], { s1: P, s2: P }), A("class"), ["s1", "s2"], { s1: P, s2: P }),
    // วันที่ 10: มา 1 จาก 4 (25%)
    "2026-11-10": (d) => round(d, A("class"), ["s1", "s2", "s3", "s4"], { s1: P, s2: X, s3: X, s4: X }),
  });
  const r = must(buildRoutineReport(ds, acts, { activityIds: ["default:class"] }));
  const t = r.activities[0];
  assert.equal(r.unit, "คน-วัน");
  assert.equal(t.personDays.present, 3, "2 + 1 person-days");
  assert.equal(t.personDays.absent, 3);
  assert.deepEqual([t.percent.numerator, t.percent.denominator, t.percent.value], [3, 6, 50], "3/6 = 50%, not (100%+25%)/2");
  assert.deepEqual(t.days, { confirmed: 2, "draft-only": 0, "day-off": 0, "no-record": 2 });
  assert.equal(r.daily["default:class"]["2026-11-11"].status, "no-record", "no record ≠ absent");
  assert.equal(r.daily["default:class"]["2026-11-11"].counts, null);
});

test("ร่างไม่นับ · วันงดกิจกรรม · ยกเว้นไม่อยู่ในตัวหาร · กิจกรรมอิสระ (มาเรียนไม่ทำให้ดื่มนมนับ)", () => {
  const ds = days("2026-11-09", "2026-11-11", {
    "2026-11-09": (d) => round(round(d, A("class"), ["s1", "s2", "s3"], { s1: P, s2: P, s3: E }), A("milk"), ["s1", "s2", "s3"], { s1: { status: "done" } }, false),
    "2026-11-10": (d) => must(setDayOff(round(d, A("class"), ["s1", "s2", "s3"], { s1: P }), "default:milk", ctx("2026-11-10", ["s1"]))),
  });
  const r = must(buildRoutineReport(ds, acts, { activityIds: ["default:class", "default:milk"] }));
  const cls = r.activities.find((a) => a.activityId === "default:class")!;
  const milk = r.activities.find((a) => a.activityId === "default:milk")!;
  assert.deepEqual([cls.percent.numerator, cls.percent.denominator], [3, 3], "day9: 2/2 (exempt out) + day10: 1/1 (unchecked out)");
  assert.equal(cls.personDays.exempt, 1);
  assert.equal(cls.personDays.unchecked, 2, "day10 s2/s3 unchecked, not absent");
  assert.deepEqual(milk.days, { confirmed: 0, "draft-only": 1, "day-off": 1, "no-record": 1 });
  assert.equal(milk.personDays.done, 0, "draft and class attendance never count as milk");
  assert.equal(milk.percent.value, null);
});

test("รายชื่อรายวันจาก snapshot: เพิ่มภายหลัง/ย้ายออก = ไม่อยู่ในรายชื่อวันนั้น · รายชื่อไม่ทราบแยกนับ ไม่ใช้รายชื่อปัจจุบัน", () => {
  const ds = days("2026-11-09", "2026-11-11", {
    "2026-11-09": (d) => round(d, A("class"), ["s1", "s2"], { s1: P, s2: X }),
    "2026-11-10": (d) => round(d, A("class"), ["s1", "s3"], { s1: P, s3: P }), // s2 ย้ายออก s3 เข้าใหม่
    "2026-11-11": (d) => {
      const x = round(d, A("class"), ["s1"], { s1: X });
      return { ...x, rounds: x.rounds.map((rr) => ({ ...rr, roster: { kind: "unknown" as const, note: UNKNOWN_ROSTER_NOTE } })) };
    },
  });
  const r = must(buildRoutineReport(ds, acts, { activityIds: ["default:class"] }));
  const t = r.activities[0];
  assert.equal(t.rosterUnknownDays, 1);
  assert.equal(r.daily["default:class"]["2026-11-11"].total, null);
  const byId = Object.fromEntries(r.students["default:class"].map((s) => [s.studentId, s]));
  assert.deepEqual(byId.s2.cells, { "2026-11-09": "absent", "2026-11-10": "not-in-roster", "2026-11-11": "unknown-roster" });
  assert.deepEqual(byId.s3.cells, { "2026-11-09": "not-in-roster", "2026-11-10": "present", "2026-11-11": "unknown-roster" });
  assert.deepEqual([byId.s1.byStatus.present, byId.s1.byStatus.absent], [2, 1]);
  assert.equal(byId.s3.notInRosterDays, 1);
  assert.equal(t.personDays.present, 3, "day9 s1 + day10 s1,s3");
});

test("เปลี่ยนชื่อ/ซ่อนกิจกรรม: ประวัติใช้ชื่อเดิม ยอดไม่เปลี่ยน · ซ่อนแต่มีบันทึก = ยังอยู่ในรายงาน · ซ่อนไม่มีบันทึก = ไม่แสดง", () => {
  const ds = days("2026-11-09", "2026-11-10", { "2026-11-09": (d) => round(d, A("milk"), ["s1"], { s1: { status: "done" } }) });
  let list = must(renameActivity(acts, "default:milk", "นมกล่อง", "2026-11-20T00:00:00.000Z"));
  list = must(setActivityHidden(list, "default:milk", true));
  list = must(setActivityHidden(list, "default:teeth", true));
  const r = must(buildRoutineReport(ds, list));
  const milk = r.activities.find((a) => a.activityId === "default:milk")!;
  assert.equal(milk.name, "นมกล่อง");
  assert.deepEqual(milk.historicNames, ["ดื่มนม"]);
  assert.equal(r.daily["default:milk"]["2026-11-09"].name, "ดื่มนม");
  assert.equal(milk.personDays.done, 1);
  assert.equal(r.activities.some((a) => a.activityId === "default:teeth"), false);
});

test("ข้อมูลรายวันไม่เรียง/ว่าง = error ไม่สร้างรายงานบางส่วน", () => {
  assert.equal(buildRoutineReport([], acts).ok, false);
  const ds = days("2026-11-09", "2026-11-10");
  assert.equal(buildRoutineReport([ds[1], ds[0]], acts).ok, false);
});
