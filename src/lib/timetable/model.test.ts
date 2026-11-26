// ใช้: npx tsx --test src/lib/timetable/model.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTsv,
  breakAfter,
  computeWorkload,
  currentThaiTerm,
  emptyTimetable,
  normalizeTimetable,
  periodHours,
  periodProblems,
  slotKey,
  timetableToTsv,
  todaySchedule,
  type TimetableDoc,
} from "./model";

const NOW = new Date(2026, 10, 26, 10, 30); // พฤ. 26 พ.ย. 2569 10:30 (เวลาเครื่อง)

function sample(): TimetableDoc {
  const d = emptyTimetable(NOW);
  d.slots[slotKey(1, "p1")] = { kind: "teach", subject: "คณิตศาสตร์ 2", code: "ค22102", roomLabel: "ม.2/1" };
  d.slots[slotKey(1, "p2")] = { kind: "teach", subject: "คณิตศาสตร์ 2", code: "ค22102", roomLabel: "ม.2/1" };
  d.slots[slotKey(3, "p5")] = { kind: "activity", subject: "ลูกเสือ", roomLabel: "ม.2/1" };
  d.slots[slotKey(4, "p3")] = { kind: "teach", subject: "คณิตเพิ่มเติม", roomLabel: "ม.2/2" };
  d.slots[slotKey(4, "p4")] = { kind: "other", subject: "PLC" };
  d.slots[slotKey(4, "p6")] = { kind: "teach", subject: "คณิตศาสตร์ 2", code: "ค22102", roomLabel: "ม.2/1" };
  d.duties = [
    { id: "a", category: "support", title: "PLC", hoursPerWeek: 2 },
    { id: "b", category: "quality", title: "งานวิชาการ", hoursPerWeek: 3 },
    { id: "c", category: "policy", title: "ส่งเสริมการอ่าน", hoursPerWeek: 1 },
    { id: "d", category: "policy", title: "ผิด", hoursPerWeek: -5 },
  ];
  return d;
}

test("default periods: 8 × 50 minutes, lunch break detected", () => {
  const d = emptyTimetable(NOW);
  assert.equal(d.periods.length, 8);
  assert.equal(periodHours(d.periods[0]), 50 / 60);
  assert.deepEqual(breakAfter(d.periods, 3), { start: "11:50", end: "12:50" });
  assert.equal(breakAfter(d.periods, 0), null);
  assert.deepEqual(periodProblems(d.periods), []);
  assert.equal(periodProblems([{ id: "x", start: "09:00", end: "08:00" }]).length, 1);
  assert.equal(periodProblems([{ id: "x", start: "9.00", end: "10:00" }]).length, 1);
  assert.equal(periodProblems([{ id: "a", start: "08:00", end: "09:00" }, { id: "b", start: "08:30", end: "09:30" }]).length, 1);
});

test("Thai academic year/semester", () => {
  assert.deepEqual(currentThaiTerm(new Date(2026, 10, 26)), { year: "2569", semester: "2" });
  assert.deepEqual(currentThaiTerm(new Date(2027, 1, 10)), { year: "2569", semester: "2" });
  assert.deepEqual(currentThaiTerm(new Date(2026, 5, 1)), { year: "2569", semester: "1" });
});

test("workload: teaching hours from timetable (activities count, 'other' does not) + duties by category", () => {
  const w = computeWorkload(sample());
  assert.equal(w.teachingPeriods, 5);
  assert.equal(w.teachingHours, Math.round((5 * 50 / 60) * 100) / 100);
  const math = w.teachingLines.find((l) => l.label === "ค22102 · คณิตศาสตร์ 2 · ม.2/1");
  assert.equal(math?.periods, 3);
  assert.deepEqual(w.byCategory, { support: 2, quality: 3, policy: 1 });
  assert.equal(w.totalHours, Math.round((5 * 50 / 60 + 6) * 100) / 100);
  assert.equal(w.meetsTotal, false); // ~10.17 < 20
  assert.equal(w.meetsTeaching, false); // ~4.17 < 12
  const noTeachMin = { ...sample(), settings: { minTotalHours: 10, minTeachingHours: null } };
  assert.equal(computeWorkload(noTeachMin).meetsTeaching, null);
  assert.equal(computeWorkload(noTeachMin).meetsTotal, true);
});

test("today: current, next and later periods by local time", () => {
  const today = todaySchedule(sample(), NOW); // พฤหัสบดี 10:30 → คาบ 3 (10:10–11:00) กำลังสอน
  assert.deepEqual(today.map((t) => [t.period.id, t.state]), [["p3", "now"], ["p4", "next"], ["p6", "later"]]);
  const early = todaySchedule(sample(), new Date(2026, 10, 26, 7, 0));
  assert.deepEqual(early.map((t) => t.state), ["next", "later", "later"]);
  assert.deepEqual(todaySchedule(sample(), new Date(2026, 10, 29, 9, 0)), []); // อาทิตย์
});

test("Excel: copy out and paste back keeps subjects, codes and rooms", () => {
  const src = sample();
  const tsv = timetableToTsv(src);
  assert.match(tsv.split("\n")[0], /^วัน\/คาบ\tคาบ 1 08:30-09:20/);
  assert.match(tsv, /ค22102 คณิตศาสตร์ 2 \(ม\.2\/1\)/);
  const { doc, filled } = applyTsv(emptyTimetable(NOW), tsv);
  assert.equal(filled, 6);
  assert.deepEqual(
    { code: doc.slots[slotKey(1, "p1")].code, subject: doc.slots[slotKey(1, "p1")].subject, room: doc.slots[slotKey(1, "p1")].roomLabel },
    { code: "ค22102", subject: "คณิตศาสตร์ 2", room: "ม.2/1" }
  );
  // วางทับด้วยช่องว่าง = ลบ
  const cleared = applyTsv(doc, "จันทร์\t\t").doc;
  assert.equal(cleared.slots[slotKey(1, "p1")], undefined);
});

test("normalize: bad or missing data falls back safely", () => {
  const d = normalizeTimetable({ days: [1, 9, "x", 3], slots: { "1-p1": { subject: "  " }, "1-p2": { subject: "ไทย", kind: "weird" } }, settings: { minTotalHours: "abc" } }, NOW);
  assert.deepEqual(d.days, [1, 3]);
  assert.equal(d.slots["1-p1"], undefined);
  assert.equal(d.slots["1-p2"].kind, "teach");
  assert.equal(d.settings.minTotalHours, 20);
  assert.equal(normalizeTimetable(null, NOW).periods.length, 8);
});
