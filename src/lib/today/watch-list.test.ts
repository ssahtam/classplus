// PHASE-1 Today: นักเรียนที่ต้องดูแล — เกณฑ์ขาด ≥2 / สาย ≥3 ใน 14 วัน นับเฉพาะนักเรียนปัจจุบันของห้อง
// Usage: npx tsx --test src/lib/today/watch-list.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarizeWatchList, watchWindowStart } from "./watch-list";

const rooms = [
  { id: "r1", roomName: "ม.2/1" },
  { id: "r2", roomName: "ม.2/3" },
];
const students = [
  { id: "s1", roomId: "r1", name: "เอ", number: 1 },
  { id: "s2", roomId: "r1", name: "บี", number: 2 },
  { id: "s3", roomId: "r2", name: "ซี", number: 1 },
  { id: "s4", roomId: "r2", name: "ดี", number: 2 },
];
const row = (student_id: string, classroom_id: string, date: string, status: string) => ({ student_id, classroom_id, date, status });

describe("watch-list", () => {
  it("window = 14 days including today, across month boundary", () => {
    assert.equal(watchWindowStart("2026-11-20"), "2026-11-07");
    assert.equal(watchWindowStart("2026-03-05"), "2026-02-20");
  });

  it("selects absent >= 2 or late >= 3, sorted by absent then late", () => {
    const rows = [
      row("s1", "r1", "2026-11-18", "absent"),
      row("s1", "r1", "2026-11-19", "absent"),
      row("s1", "r1", "2026-11-20", "absent"),
      row("s2", "r1", "2026-11-18", "absent"), // 1 ขาด → ไม่ถึงเกณฑ์
      row("s2", "r1", "2026-11-19", "late"),
      row("s3", "r2", "2026-11-16", "late"),
      row("s3", "r2", "2026-11-17", "late"),
      row("s3", "r2", "2026-11-18", "late"),
      row("s4", "r2", "2026-11-18", "present"),
    ];
    const { entries, total } = summarizeWatchList(rooms, students, rows);
    assert.equal(total, 2);
    assert.deepEqual(entries.map((e) => [e.studentId, e.roomName, e.absent, e.late]), [
      ["s1", "ม.2/1", 3, 0],
      ["s3", "ม.2/3", 0, 3],
    ]);
  });

  it("ignores rows of other rooms, unknown students, duplicate dates and bad status", () => {
    const rows = [
      row("s1", "r2", "2026-11-18", "absent"), // ห้องไม่ตรงกับนักเรียน
      row("x9", "r1", "2026-11-18", "absent"), // ไม่ใช่นักเรียนปัจจุบัน
      row("s1", "r1", "2026-11-19", "absent"),
      row("s1", "r1", "2026-11-19", "absent"), // วันซ้ำนับครั้งเดียว
      row("s1", "r1", "2026-11-20", "ABSENT"),
    ];
    assert.equal(summarizeWatchList(rooms, students, rows).total, 0);
  });

  it("limits entries but reports full total", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, roomId: "r1", name: `n${i}`, number: i + 1 }));
    const rows = many.flatMap((s) => [row(s.id, "r1", "2026-11-18", "absent"), row(s.id, "r1", "2026-11-19", "absent")]);
    const r = summarizeWatchList(rooms, many, rows);
    assert.equal(r.entries.length, 5);
    assert.equal(r.total, 8);
    assert.deepEqual(r.entries.map((e) => e.number), [1, 2, 3, 4, 5]);
  });
});
