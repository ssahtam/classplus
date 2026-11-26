// Usage: npx tsx --test src/lib/routine-check/domain.test.ts
// SYSTEM-8 / R1: กติกาเช็คชื่อและกิจวัตร (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PERCENT_BASIS,
  UNKNOWN_ROSTER_NOTE,
  acknowledgeConflict,
  activitiesForDay,
  activityNameAt,
  addActivity,
  applySuggestions,
  bulkFillRound,
  confirmRound,
  copyRoundAsDraft,
  currentName,
  defaultActivities,
  discardDraftRound,
  emptyDay,
  findConflicts,
  formatThaiDate,
  isCheckDay,
  isThaiDate,
  renameActivity,
  reorderActivities,
  setActivityHidden,
  setDayOff,
  setMarks,
  startRound,
  summarizePresence,
  summarizeRoutine,
  thaiDateRange,
  validateMark,
  type CheckDay,
  type EditContext,
  type RoutineActivity,
} from "./domain";

const ROOM = "11111111-1111-4111-8111-111111111111";
const S = ["s1", "s2", "s3", "s4"];
const T0 = "2026-11-09T01:00:00.000Z"; // จันทร์ 08:00 เวลาไทย
const ctx = (at = T0, rosterIds = S): EditContext => ({ by: "teacher-a", at, rosterIds });
const acts = defaultActivities(T0);
const A = (id: string) => acts.find((a) => a.id === `default:${id}`)!;
const MON = "2026-11-09";

function must<T>(r: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}
function open(day: CheckDay, a: RoutineActivity, c = ctx()) {
  return must(startRound(day, a, c));
}

test("วันที่ไทย: ตรวจรูปแบบ/วันมีจริง ช่วงวัน และแสดง พ.ศ.", () => {
  assert.equal(isThaiDate("2026-11-09"), true);
  for (const bad of ["2026-02-30", "2026-1-9", "09/11/2026", ""]) assert.equal(isThaiDate(bad), false, bad);
  assert.deepEqual(must(thaiDateRange("2026-10-30", "2026-11-02")), ["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  assert.equal(thaiDateRange("2026-11-02", "2026-11-01").ok, false);
  assert.ok(formatThaiDate(MON).includes("2569"), formatThaiDate(MON));
});

test("ค่าเริ่มต้น 5 กิจกรรม แยกชนิด; สถานะต้องตรงความหมายของชนิด; ไม่มีเวลาโดยไม่มีเหตุการณ์", () => {
  assert.deepEqual(acts.map((a) => [currentName(a), a.kind]), [["เข้าแถว", "assembly"], ["เข้าเรียน", "attendance"], ["ดื่มนม", "routine"], ["กินข้าว", "routine"], ["แปรงฟัน", "routine"]]);
  assert.equal(validateMark("routine", { status: "present", source: "teacher" }).ok, false, "routine has no 'present'");
  assert.equal(validateMark("attendance", { status: "done", source: "teacher" }).ok, false, "attendance has no 'done'");
  assert.equal(validateMark("attendance", { status: "absent", late: true, source: "teacher" }).ok, false, "late only when present");
  assert.equal(validateMark("assembly", { status: "present", leftEarly: true, source: "teacher" }).ok, false, "left early only for class");
  assert.equal(validateMark("attendance", { status: "present", arrivedAt: "08:15", source: "teacher" }).ok, false, "time needs late flag");
  assert.equal(validateMark("attendance", { status: "present", late: true, arrivedAt: "8:15", source: "teacher" }).ok, false);
  assert.ok(validateMark("attendance", { status: "present", late: true, arrivedAt: "08:15", leftEarly: true, source: "teacher" }).ok);
  assert.equal(validateMark("attendance", { status: "present", leaveType: "sick", source: "teacher" }).ok, false);
});

test("ไม่มีบันทึก = ยังไม่เช็ค (ไม่ใช่มา/ขาด); ยอดแยกทั้งห้อง เช็คแล้ว ยังไม่เช็ค ยกเว้น; ตัวหารระบุชัด; ร่างไม่ถูกนับ", () => {
  let day = emptyDay(ROOM, MON);
  const none = summarizePresence(day, "attendance", { currentRoster: S });
  assert.equal(none.roster.source, "current-roster");
  assert.deepEqual([none.total, none.checked, none.counts.unchecked, none.counts.present, none.counts.absent], [4, 0, 4, 0, 0]);
  assert.equal(none.percentPresent.value, null, "no fake 0% / 100%");
  const { day: d1, round } = open(day, A("class"));
  day = must(setMarks(d1, round.id, [{ studentId: "s1", mark: { status: "present" } }, { studentId: "s2", mark: { status: "absent" } }, { studentId: "s3", mark: { status: "exempt", exemptReason: "SYN" } }], ctx()));
  const draft = summarizePresence(day, "attendance");
  assert.equal(draft.counts.present, 0, "draft not counted");
  assert.deepEqual(draft.rounds, { confirmed: 0, draft: 1 });
  day = must(confirmRound(day, round.id, ctx()));
  const s = summarizePresence(day, "attendance");
  assert.deepEqual(
    { total: s.total, checked: s.checked, present: s.counts.present, absent: s.counts.absent, exempt: s.counts.exempt, unchecked: s.counts.unchecked },
    { total: 4, checked: 3, present: 1, absent: 1, exempt: 1, unchecked: 1 }
  );
  assert.deepEqual(s.percentPresent, { numerator: 1, denominator: 2, basis: PERCENT_BASIS, value: 50 }, "checked − exempt; unchecked excluded");
  assert.equal(s.incomplete, true);
  assert.equal(s.perStudent.s4, "unchecked");
});

test("เช็คทั้งห้องเติมเฉพาะยังไม่เช็คเป็นร่าง ไม่ทับข้อยกเว้น; รอบยืนยันแล้วเติมไม่ได้", () => {
  const { day: d0, round } = open(emptyDay(ROOM, MON), A("class"));
  let day = must(setMarks(d0, round.id, [{ studentId: "s2", mark: { status: "leave", leaveType: "sick" } }, { studentId: "s3", mark: { status: "exempt" } }], ctx()));
  const bulk = must(bulkFillRound(day, round.id, { status: "present" }, ctx()));
  assert.deepEqual(bulk.filled.sort(), ["s1", "s4"]);
  day = bulk.day;
  const r = day.rounds[0];
  assert.equal(r.marks.s2.status, "leave");
  assert.equal(r.marks.s3.status, "exempt");
  assert.equal(r.marks.s1.source, "bulk");
  assert.equal(r.state, "draft", "bulk never confirms");
  day = must(confirmRound(day, round.id, ctx()));
  assert.equal(bulkFillRound(day, round.id, { status: "present" }, ctx()).ok, false);
});

test("กิจกรรมอิสระ: มาเรียน ≠ ดื่มนม/กินข้าว/แปรงฟัน; ขาดเข้าแถวแต่เข้าเรียนทัน; มาสาย/กลับก่อนใช้เวลาที่ครูกรอกเท่านั้น", () => {
  let day = emptyDay(ROOM, MON);
  const a = open(day, A("assembly"));
  day = must(setMarks(a.day, a.round.id, [{ studentId: "s1", mark: { status: "absent" } }], ctx()));
  const c = open(day, A("class"));
  day = must(setMarks(c.day, c.round.id, [{ studentId: "s1", mark: { status: "present", late: true, arrivedAt: "09:10" } }, { studentId: "s2", mark: { status: "present", leftEarly: true } }], ctx()));
  for (const r of day.rounds) day = must(confirmRound(day, r.id, ctx()));
  const cls = summarizePresence(day, "attendance");
  const asm = summarizePresence(day, "assembly");
  assert.equal(cls.perStudent.s1, "present");
  assert.equal(asm.perStudent.s1, "absent");
  assert.deepEqual([cls.counts.late, cls.counts.leftEarly], [1, 1]);
  assert.equal(day.rounds[1].marks.s2.leftAt, undefined, "no fabricated time");
  const milk = summarizeRoutine(day, A("milk"), { currentRoster: S });
  assert.equal(milk.counts.unchecked, 4, "present does not imply milk");
  assert.equal(milk.counts.done, 0);
  assert.deepEqual(findConflicts(day), [], "absent assembly + present class is not a conflict");
});

test("หลายรอบต่อวัน: สรุปมาเรียนนับคนไม่ซ้ำ; ผลขัดกันแจ้งทบทวน ไม่แก้ผล; ทบทวนแล้วผลเปลี่ยน = กลับมา", () => {
  let day = emptyDay(ROOM, MON);
  const r1 = open(day, A("class"));
  day = must(setMarks(r1.day, r1.round.id, S.map((id) => ({ studentId: id, mark: { status: "present" as const } })), ctx()));
  const r2 = open(day, A("class"), ctx("2026-11-09T06:00:00.000Z"));
  assert.equal(r2.round.roundNo, 2);
  day = must(setMarks(r2.day, r2.round.id, [{ studentId: "s1", mark: { status: "present" } }, { studentId: "s2", mark: { status: "absent" } }], ctx()));
  for (const r of day.rounds) day = must(confirmRound(day, r.id, ctx()));
  const s = summarizePresence(day, "attendance");
  assert.equal(s.counts.present, 4, "distinct students, not 6 marks");
  assert.equal(s.total, 4);
  const conflicts = findConflicts(day);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].type, "rounds-disagree");
  assert.equal(conflicts[0].studentId, "s2");
  const before = JSON.stringify(day.rounds);
  day = must(acknowledgeConflict(day, conflicts[0], ctx()));
  assert.equal(JSON.stringify(day.rounds), before, "review never edits marks");
  assert.equal(findConflicts(day)[0].acknowledged, true);
  day = must(setMarks(day, r2.round.id, [{ studentId: "s2", mark: { status: "leave" } }], ctx()));
  assert.equal(findConflicts(day)[0].acknowledged, false, "changed marks reopen the review");
});

test("ขาด/ลาเรียนแต่กิจวัตรว่าทำ หรือเข้าแถวแต่ขาดเรียน → รายการทบทวน (รวมร่าง)", () => {
  let day = emptyDay(ROOM, MON);
  const c = open(day, A("class"));
  day = must(setMarks(c.day, c.round.id, [{ studentId: "s1", mark: { status: "absent" } }, { studentId: "s2", mark: { status: "leave" } }], ctx()));
  const m = open(day, A("milk"));
  day = must(setMarks(m.day, m.round.id, [{ studentId: "s1", mark: { status: "done" } }], ctx()));
  const a = open(day, A("assembly"));
  day = must(setMarks(a.day, a.round.id, [{ studentId: "s2", mark: { status: "present" } }], ctx()));
  const types = findConflicts(day).map((x) => `${x.type}:${x.studentId}:${x.involvesDraft}`).sort();
  assert.deepEqual(types, ["assembly-present-class-not-present:s2:true", "routine-while-not-present:s1:true"]);
});

test("ใบลา/รอบก่อน = ข้อเสนอร่าง ไม่ทับ ไม่ยืนยัน; คัดลอกรอบเป็นร่าง ระบุที่มา ไม่คัดลอกเวลา/มาสาย ต้องยืนยันใหม่", () => {
  let mon = emptyDay(ROOM, MON);
  const c = open(mon, A("class"));
  mon = must(setMarks(c.day, c.round.id, [{ studentId: "s1", mark: { status: "present", late: true, arrivedAt: "08:40", note: "SYN" } }, { studentId: "s2", mark: { status: "leave", leaveType: "sick" } }], ctx()));
  mon = must(confirmRound(mon, c.round.id, ctx()));
  const TUE = "2026-11-10";
  const roster = ["s1", "s2", "s3"]; // s4 ย้ายออก
  const copied = must(copyRoundAsDraft({ day: mon, roundId: c.round.id }, emptyDay(ROOM, TUE), A("class"), ctx("2026-11-10T01:00:00.000Z", roster)));
  const r = copied.round;
  assert.equal(r.state, "draft");
  assert.deepEqual(r.origin, { kind: "copied", fromDate: MON, fromRoundId: c.round.id });
  assert.deepEqual(r.marks.s1, { status: "present", source: "copied" }, "no late/time/note copied");
  assert.deepEqual(r.marks.s2, { status: "leave", leaveType: "sick", source: "copied" });
  assert.equal(summarizePresence(copied.day, "attendance").counts.present, 0, "copy not confirmed");
  const sug = must(applySuggestions(copied.day, r.id, { s2: { status: "present" }, s3: { status: "leave", leaveType: "personal" }, s4: { status: "leave" } }, "leave-suggestion", ctx("2026-11-10T01:00:00.000Z", roster)));
  assert.deepEqual(sug.filled, ["s3"]);
  assert.deepEqual(sug.skipped.sort(), ["s2", "s4"], "existing value kept; outside roster skipped");
  assert.equal(sug.day.rounds[0].marks.s3.source, "leave-suggestion");
});

test("แก้หลังยืนยันเก็บผู้แก้ เวลา ค่าเดิม; ร่างที่เคยยืนยันลบไม่ได้; นักเรียนนอก roster บันทึกไม่ได้", () => {
  let day = emptyDay(ROOM, MON);
  const c = open(day, A("class"));
  day = must(setMarks(c.day, c.round.id, [{ studentId: "s1", mark: { status: "absent" } }], ctx()));
  assert.equal(day.rounds[0].history.length, 0, "draft edits are not revisions");
  day = must(confirmRound(day, c.round.id, ctx()));
  const T1 = "2026-11-09T03:00:00.000Z";
  day = must(setMarks(day, c.round.id, [{ studentId: "s1", mark: { status: "present", late: true } }, { studentId: "s2", mark: null }], { ...ctx(T1), by: "teacher-a" }));
  const h = day.rounds[0].history;
  assert.deepEqual(h.map((e) => e.action), ["confirm", "set"], "clearing an unchecked student is not an event");
  assert.deepEqual([h[1].by, h[1].at, h[1].before?.status, h[1].after?.status], ["teacher-a", T1, "absent", "present"]);
  assert.equal(discardDraftRound(day, c.round.id).ok, false);
  const bad = setMarks(day, c.round.id, [{ studentId: "intruder", mark: { status: "present" } }], ctx());
  assert.equal(bad.ok, false);
});

test("ไม่มีกิจกรรมวันนี้: ไม่บันทึกใครว่าไม่ได้ทำ, เช็คไม่ได้จนยกเลิก, มีผลแล้วตั้งไม่ได้", () => {
  let day = must(setDayOff(emptyDay(ROOM, MON), A("milk").id, ctx(), "นมไม่มาส่ง"));
  const s = summarizeRoutine(day, A("milk"), { currentRoster: S });
  assert.equal(s.status, "no-activity");
  assert.deepEqual(s.counts, { done: 0, not_done: 0, exempt: 0, unchecked: 0 });
  assert.equal(startRound(day, A("milk"), ctx()).ok, false);
  const t = open(day, A("teeth"));
  day = must(setMarks(t.day, t.round.id, [{ studentId: "s1", mark: { status: "done" } }], ctx()));
  assert.equal(setDayOff(day, A("teeth").id, ctx()).ok, false);
  assert.equal(activitiesForDay(acts, day).find((e) => e.activity.id === A("milk").id)?.status, "day-off");
});

test("เปลี่ยนชื่อ/ซ่อน/เรียงกิจกรรม: ประวัติคงชื่อเดิม และรายการที่ซ่อนยังเปิดประวัติวันนั้นได้", () => {
  let list = must(addActivity(acts, { name: " ออมทรัพย์ ", kind: "routine", weekdays: [1, 3] }, T0, "act-save"));
  assert.equal(addActivity(list, { name: "ออมทรัพย์", kind: "routine" }, T0, "act-dup").ok, false, "duplicate visible name");
  const save = list.find((a) => a.id === "act-save")!;
  let day = emptyDay(ROOM, MON);
  const r = open(day, save);
  day = must(setMarks(r.day, r.round.id, [{ studentId: "s1", mark: { status: "done" } }], ctx()));
  const T1 = "2026-11-20T01:00:00.000Z";
  list = must(renameActivity(list, "act-save", "ออมเงิน", T1));
  list = must(setActivityHidden(list, "act-save", true));
  const renamed = list.find((a) => a.id === "act-save")!;
  assert.equal(activityNameAt(renamed, T0), "ออมทรัพย์");
  assert.equal(currentName(renamed), "ออมเงิน");
  const entry = activitiesForDay(list, day).find((e) => e.activity.id === "act-save")!;
  assert.equal(entry.status, "hidden");
  assert.equal(entry.name, "ออมทรัพย์", "history shows the name used that day");
  assert.equal(summarizeRoutine(day, renamed).activityName, "ออมทรัพย์");
  assert.equal(activitiesForDay(list, emptyDay(ROOM, "2026-11-11")).some((e) => e.activity.id === "act-save"), false, "hidden: not offered on new days");
  assert.equal(reorderActivities(list, ["act-save"]).ok, false);
  assert.equal(must(reorderActivities(list, [...list].reverse().map((a) => a.id)))[0].order, list.length - 1);
});

test("รายชื่อย้อนหลัง: ใช้ snapshot ของรอบ; ไม่ทราบ = ระบุข้อจำกัด ไม่ใช้รายชื่อปัจจุบันแทน; ตรวจคนละวัน = มีหมายเหตุ", () => {
  let day = emptyDay(ROOM, MON);
  const r = open(day, A("class"), ctx(T0, ["s1", "s2"]));
  day = must(confirmRound(r.day, r.round.id, ctx(T0, ["s1", "s2"])));
  const s = summarizePresence(day, "attendance", { currentRoster: S });
  assert.equal(s.roster.source, "round-snapshot");
  assert.equal(s.total, 2, "the round's roster, not today's 4");
  const unknown: CheckDay = { ...day, rounds: [{ ...day.rounds[0], roster: { kind: "unknown", note: UNKNOWN_ROSTER_NOTE } }] };
  const u = summarizePresence(unknown, "attendance", { currentRoster: S });
  assert.deepEqual([u.roster.source, u.total, u.checked], ["unknown", null, null]);
  assert.equal(u.roster.note, UNKNOWN_ROSTER_NOTE);
  const late = emptyDay(ROOM, "2026-11-02");
  const b = open(late, A("class"), ctx(T0));
  assert.ok(summarizePresence(b.day, "attendance", { includeDrafts: true }).roster.note?.includes("ไม่ใช่วันที่ของผล"));
});

test("รูปแบบวันที่อ่านจาก storage: ค่าผิดชนิด/สถานะผิดความหมาย/รอบซ้ำ = ไม่ผ่าน", () => {
  const { day } = open(emptyDay(ROOM, MON), A("class"));
  assert.equal(isCheckDay(day), true);
  assert.equal(isCheckDay({ ...day, date: "2026-13-01" }), false);
  assert.equal(isCheckDay({ ...day, rounds: [day.rounds[0], day.rounds[0]] }), false);
  const badMark = { ...day.rounds[0], marks: { s1: { status: "done", source: "teacher" } } };
  assert.equal(isCheckDay({ ...day, rounds: [badMark] }), false);
});

// ─── SYSTEM-8A regressions ───
test("8A เพิ่มนักเรียนหลังยืนยัน: snapshot ขยายพร้อมบันทึกผู้เพิ่ม/เวลา ยอดไม่ตัดเงียบ (attendance + routine)", () => {
  const T1 = "2026-11-09T03:00:00.000Z";
  for (const [act, mark] of [
    [A("class"), { status: "present" as const }],
    [A("milk"), { status: "done" as const }],
  ] as const) {
    let day = emptyDay(ROOM, MON);
    const r = open(day, act, ctx(T0, ["s1"]));
    day = must(setMarks(r.day, r.round.id, [{ studentId: "s1", mark }], ctx(T0, ["s1"])));
    day = must(confirmRound(day, r.round.id, ctx(T0, ["s1"])));
    day = must(setMarks(day, r.round.id, [{ studentId: "s2", mark }], ctx(T1, ["s1", "s2"])));
    const round = day.rounds[0];
    assert.equal(round.roster.kind, "verified");
    if (round.roster.kind === "verified") {
      assert.deepEqual(round.roster.studentIds, ["s1", "s2"]);
      assert.equal(round.roster.capturedAt, T0, "original capture time kept");
      assert.deepEqual(round.roster.changes, [{ at: T1, by: "teacher-a", added: ["s2"], reason: "marked-after-roster-change" }]);
    }
    if (act.kind === "routine") {
      const s = summarizeRoutine(day, act);
      assert.deepEqual([s.counts.done, s.total, s.notInRoster, s.incomplete], [2, 2, [], false], act.id);
    } else {
      const s = summarizePresence(day, "attendance");
      assert.deepEqual([s.counts.present, s.total, s.notInRoster, s.incomplete], [2, 2, [], false], act.id);
    }
  }
});

test("8A นักเรียนย้ายออก: ผลของวันนั้นยังนับตาม snapshot; ล้างแล้วเป็นยังไม่เช็ค; ผลนอก snapshot = notInRoster + incomplete สอดคล้องกัน", () => {
  let day = emptyDay(ROOM, MON);
  const r = open(day, A("class"), ctx(T0, ["s1", "s2"]));
  day = must(setMarks(r.day, r.round.id, [{ studentId: "s1", mark: { status: "present" } }, { studentId: "s2", mark: { status: "present" } }], ctx(T0, ["s1", "s2"])));
  day = must(confirmRound(day, r.round.id, ctx(T0, ["s1", "s2"])));
  const moved = ctx("2026-11-09T05:00:00.000Z", ["s1"]);
  assert.equal(setMarks(day, r.round.id, [{ studentId: "s2", mark: { status: "absent" } }], moved).ok, false, "cannot record a student who left");
  let s = summarizePresence(day, "attendance");
  assert.deepEqual([s.counts.present, s.total, s.incomplete], [2, 2, false], "that day's snapshot still counts s2");
  day = must(setMarks(day, r.round.id, [{ studentId: "s2", mark: null }], moved));
  s = summarizePresence(day, "attendance");
  assert.deepEqual([s.counts.present, s.counts.unchecked, s.total, s.incomplete, s.perStudent.s2], [1, 1, 2, true, "unchecked"]);
  // ผลที่ไม่อยู่ใน snapshot (ข้อมูลไม่สอดคล้อง) ต้องแสดงตรงกันทุกช่อง
  // ทุกคนใน snapshot เช็คครบแล้ว (unchecked = 0) แต่มีผลนอก snapshot
  const full = { s1: { status: "present" as const, source: "teacher" as const }, s2: { status: "present" as const, source: "teacher" as const } };
  const odd: CheckDay = { ...day, rounds: [{ ...day.rounds[0], marks: { ...full, x9: { status: "present", source: "teacher" } } }] };
  const o = summarizePresence(odd, "attendance");
  assert.deepEqual(o.notInRoster, ["x9"]);
  assert.equal(o.counts.unchecked, 0);
  assert.equal(o.incomplete, true, "inconsistent data is never reported complete");
  assert.equal(o.counts.present, 2, "outside-snapshot mark not silently added to totals");
  assert.ok(o.roster.note?.includes("ไม่อยู่ในรายชื่อ"), "summary explains the mismatch");
  const sumCounts = o.counts.present + o.counts.absent + o.counts.leave + o.counts.exempt + o.counts.unchecked;
  assert.equal(sumCounts, o.total, "counts add up to total");
  const routine = summarizeRoutine({ ...odd, rounds: [] }, A("milk"), { currentRoster: ["s1"] });
  assert.deepEqual([routine.notInRoster, routine.total], [[], 1]);
});

test("8A timestamp/ความสอดคล้องเสีย → isCheckDay ไม่ผ่าน และ summary ไม่ crash แม้ได้ข้อมูลเสีย", () => {
  let day = emptyDay(ROOM, MON);
  const r = open(day, A("class"));
  day = must(setMarks(r.day, r.round.id, [{ studentId: "s1", mark: { status: "present" } }], ctx()));
  day = must(confirmRound(day, r.round.id, ctx()));
  day = must(setMarks(day, r.round.id, [{ studentId: "s1", mark: { status: "absent" } }], ctx()));
  day = must(setDayOff(day, A("milk").id, ctx()));
  assert.equal(isCheckDay(day), true);
  const clone = () => JSON.parse(JSON.stringify(day));
  const cases: Array<[string, (d: any) => void]> = [
    ["roster.capturedAt", (d) => (d.rounds[0].roster.capturedAt = "invalid-date")],
    ["createdAt", (d) => (d.rounds[0].createdAt = "2026-13-40T99:00:00Z")],
    ["updatedAt", (d) => (d.rounds[0].updatedAt = "")],
    ["confirmedAt", (d) => (d.rounds[0].confirmedAt = "yesterday")],
    ["confirmed without confirmedAt", (d) => (d.rounds[0].confirmedAt = null)],
    ["draft with confirmedBy", (d) => ((d.rounds[0].state = "draft"), (d.rounds[0].confirmedAt = null))],
    ["history.at", (d) => (d.rounds[0].history[1].at = "x")],
    ["history.before", (d) => (d.rounds[0].history[1].before = { status: "done", source: "teacher" })],
    ["dayOff.at", (d) => (d.dayOff[A("milk").id].at = "x")],
    ["id ≠ activityId#roundNo", (d) => (d.rounds[0].id = "default:milk#1")],
    ["roundNo", (d) => ((d.rounds[0].roundNo = 0), (d.rounds[0].id = "default:class#0"))],
    ["roster ids not strings", (d) => (d.rounds[0].roster.studentIds = [1])],
    ["roster change at", (d) => (d.rounds[0].roster.changes = [{ at: "x", by: "t", added: ["s1"], reason: "marked-after-roster-change" }])],
  ];
  for (const [name, tamper] of cases) {
    const bad = clone();
    tamper(bad);
    assert.equal(isCheckDay(bad), false, name);
    assert.doesNotThrow(() => summarizePresence(bad as CheckDay, "attendance"), name);
  }
});
