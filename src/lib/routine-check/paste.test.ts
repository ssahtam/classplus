// Usage: npx tsx --test src/lib/routine-check/paste.test.ts
// SYSTEM-9 / R3: วางข้อมูลจาก Excel (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptedStatusWords, parsePastedMarks, type PasteStudent } from "./paste";

const S: PasteStudent[] = [
  { id: "id-1", number: 1, name: "SYN หนึ่ง" },
  { id: "id-2", number: 2, name: "SYN สอง" },
  { id: "id-3", number: 3, name: "SYN สาม" },
];

test("แท็บจาก Excel + หัวตาราง: เลขที่/รหัส จับคู่ได้, สาย/กลับก่อนรับเวลา, ลาป่วย/ลากิจ", () => {
  const r = parsePastedMarks("เลขที่\tสถานะ\tเวลา\n1\tมา\n2\tสาย\t8:40\nid-3\tกลับก่อน\t14.30\n", "attendance", S);
  assert.equal(r.headerSkipped, true);
  assert.equal(r.errors, 0);
  assert.deepEqual(r.changes, [
    { studentId: "id-1", mark: { status: "present" } },
    { studentId: "id-2", mark: { status: "present", late: true, arrivedAt: "08:40" } },
    { studentId: "id-3", mark: { status: "present", leftEarly: true, leftAt: "14:30" } },
  ]);
  const leave = parsePastedMarks("1,ลาป่วย\n2,ลากิจ", "attendance", S);
  assert.deepEqual(leave.changes.map((c) => c.mark.leaveType), ["sick", "personal"]);
});

test("ไม่เดาจากชื่อ; เลขที่ไม่มี/ซ้ำในห้อง; นักเรียนซ้ำหลายบรรทัด; สถานะผิดชนิด; เวลาไม่มีเหตุการณ์ → error และไม่มี changes", () => {
  const r = parsePastedMarks("SYN หนึ่ง\tมา\n9\tมา\n2\tทำ\n1\tมา\t08:00\n3\tมา\n3\tขาด", "attendance", S);
  assert.deepEqual(
    r.rows.map((x) => [x.line, x.ok]),
    [[1, false], [2, false], [3, false], [4, false], [5, false], [6, false]]
  );
  assert.match(r.rows[0].error!, /ไม่จับคู่จากชื่อ/);
  assert.match(r.rows[1].error!, /ไม่มีเลขที่ 9/);
  assert.match(r.rows[2].error!, /ใช้กับกิจกรรมนี้ไม่ได้/);
  assert.match(r.rows[3].error!, /เวลาใช้กับ/);
  assert.match(r.rows[4].error!, /ซ้ำหลายบรรทัด/);
  assert.equal(r.errors, 6);
  assert.deepEqual(r.changes, [], "never partial");
  const dupNumber = parsePastedMarks("1\tมา", "attendance", [...S, { id: "id-x", number: 1, name: "SYN ซ้ำเลข" }]);
  assert.match(dupNumber.rows[0].error!, /ซ้ำในห้อง/);
});

test("กิจวัตร: ทำ/ไม่ได้ทำ/ยกเว้น; คำของการมาเรียนใช้ไม่ได้; เข้าแถวไม่มีกลับก่อน; แสดงค่าเดิมที่จะถูกแทน", () => {
  const r = parsePastedMarks("1\tทำ\n2\tไม่ได้ทำ\n3\tยกเว้น", "routine", S, { "id-1": { status: "not_done", source: "bulk" } });
  assert.equal(r.errors, 0);
  assert.deepEqual(r.changes.map((c) => c.mark.status), ["done", "not_done", "exempt"]);
  assert.deepEqual(r.rows[0].replaces, { status: "not_done", source: "bulk" });
  assert.equal(parsePastedMarks("1\tมา", "routine", S).errors, 1);
  assert.equal(parsePastedMarks("1\tกลับก่อน", "assembly", S).errors, 1);
  assert.ok(acceptedStatusWords("routine").includes("ไม่ได้ทำ"));
  assert.ok(!acceptedStatusWords("assembly").includes("กลับก่อน"));
});

// ─── SYSTEM-9A regressions: ห้ามเดาว่าแถวผิดเป็นหัวตาราง ───
const S2: PasteStudent[] = [
  { id: "s1", number: 1, name: "SYN 1" },
  { id: "s2", number: 2, name: "SYN 2" },
];

test("9A แถวแรกระบุนักเรียนแล้วสถานะผิด (invalid / มีคำว่า 'สถานะ') = error ไม่ใช่หัวตาราง และไม่มี changes", () => {
  for (const bad of ["invalid", "สถานะผิด", "ไม่มีสถานะ", "status?"]) {
    const r = parsePastedMarks(`1\t${bad}\n2\tมา`, "attendance", S2);
    assert.equal(r.headerSkipped, false, bad);
    assert.equal(r.errors, 1, bad);
    assert.deepEqual(r.changes, [], `${bad}: never partial`);
    assert.equal(r.rows[0].line, 1);
    assert.equal(r.rows[0].ok, false);
    assert.ok(r.rows[0].error!.includes(bad), `error names the bad value: ${r.rows[0].error}`);
    assert.equal(r.rows[1].ok, true, "other rows still previewed");
  }
});

test("9A แถวแรกเลขที่/รหัสผิด = error ไม่ใช่หัวตาราง (รวมคำที่คล้ายหัวตาราง)", () => {
  for (const bad of ["99", "student-id-x", "เลขที่1", "ชื่อนักเรียน"]) {
    const r = parsePastedMarks(`${bad}\tมา\n2\tมา`, "attendance", S2);
    assert.equal(r.headerSkipped, false, bad);
    assert.equal(r.errors, 1, bad);
    assert.deepEqual(r.changes, [], bad);
    assert.equal(r.rows[0].line, 1, bad);
  }
  // ทั้งรหัสและสถานะผิด แต่มีคำคล้ายหัวตาราง → ยังต้องเป็น error (เดิมถูกข้ามเป็นหัวตาราง)
  for (const bad of ["รหัสผิด	สถานะไม่ชัด", "id-unknown	invalid", "เลขที่หาย	ไม่รู้"]) {
    const r = parsePastedMarks(`${bad}
2	มา`, "attendance", S2);
    assert.equal(r.headerSkipped, false, bad);
    assert.equal(r.errors, 1, bad);
    assert.deepEqual(r.changes, [], bad);
    assert.equal(r.rows[0].line, 1, bad);
  }
});

test("9A หัวตารางจริง (ทุกช่องเป็นชื่อคอลัมน์ที่รู้จัก) ยังข้ามได้ และเลขบรรทัดของแถวถัดไปถูกต้อง", () => {
  for (const header of ["เลขที่\tสถานะ", "เลขที่\tสถานะ\tเวลา", "รหัสนักเรียน\tสถานะ", "No\tStatus\tTime", "id,status"]) {
    const r = parsePastedMarks(`${header}\n1\tมา\n2\tขาด`.replace(/,/g, header.includes(",") ? "," : ","), "attendance", S2);
    assert.equal(r.headerSkipped, true, header);
    assert.equal(r.errors, 0, header);
    assert.deepEqual(r.rows.map((x) => x.line), [2, 3], header);
  }
  const midHeader = parsePastedMarks("1\tมา\nเลขที่\tสถานะ", "attendance", S2);
  assert.equal(midHeader.headerSkipped, false, "only the first line can be a header");
  assert.equal(midHeader.errors, 1);
});
