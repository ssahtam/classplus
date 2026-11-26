// Usage: npx tsx --test src/lib/routine-check/workspace.test.ts
// SYSTEM-9 / R3: ตัวช่วยหน้าบันทึกประจำวัน
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contextKey,
  dailyUrl,
  dailyEntryHref,
  selectDailyActivity,
  keepContext,
  markText,
  mergeRoundChanges,
  pendingCount,
  pendingFor,
  pendingInContext,
  readDateParam,
  shiftThaiDate,
  sourceLabel,
  statusOptions,
  withPending,
  withoutPending,
  type PendingMap,
} from "./workspace";

test("daily entry keeps the selected room, Thai date and activity, escaping query values", () => {
  const u = new URL(dailyEntryHref("room&1", "2026-11-09", "default:milk"), "http://localhost");
  assert.equal(u.pathname, "/dashboard/classroom/daily");
  assert.equal(u.searchParams.get("room"), "room&1");
  assert.equal(u.searchParams.get("date"), "2026-11-09");
  assert.equal(u.searchParams.get("act"), "default:milk");
  assert.throws(() => dailyEntryHref("r", "2026-02-30", "default:milk"));
  assert.throws(() => dailyEntryHref("r", "", "default:milk"));
  assert.equal(new URL(dailyEntryHref(null, "2026-11-09"), "http://localhost").searchParams.has("room"), false);
});

test("daily activity comes from URL; an unavailable activity never silently selects another", () => {
  const entries = [{ activity: { id: "assembly" }, status: "scheduled" }, { activity: { id: "milk" }, status: "scheduled" }];
  assert.equal(selectDailyActivity("?act=milk", entries), entries[1]);
  assert.equal(selectDailyActivity("?act=missing", entries), null);
  assert.equal(selectDailyActivity("", entries), entries[0]);
  assert.equal(selectDailyActivity("?act=milk", []), null);
  const changed = new URL(dailyUrl("http://localhost/dashboard/classroom/daily?room=r&date=2026-11-09&keep=1", "r", "2026-11-09", "milk"));
  assert.equal(changed.searchParams.get("act"), "milk");
  assert.equal(changed.searchParams.get("keep"), "1");
  assert.equal(new URL(dailyUrl(changed.href, "r", "2026-11-10")).searchParams.get("act"), "milk");
});

test("วันที่ใน URL: ไม่มี = วันนี้, ผิดรูป = invalid; สร้าง URL คง query อื่น; เลื่อนวันข้ามเดือน", () => {
  assert.deepEqual(readDateParam("?room=x"), { date: null, invalid: false });
  assert.deepEqual(readDateParam("?date=2026-11-09"), { date: "2026-11-09", invalid: false });
  assert.deepEqual(readDateParam("?date=2026-02-30"), { date: null, invalid: true });
  const u = new URL(dailyUrl("http://x/dashboard/classroom/daily?keep=1", "r1", "2026-11-09"));
  assert.deepEqual([u.searchParams.get("keep"), u.searchParams.get("room"), u.searchParams.get("date")], ["1", "r1", "2026-11-09"]);
  assert.equal(shiftThaiDate("2026-10-31", 1), "2026-11-01");
  assert.equal(shiftThaiDate("2026-03-01", -1), "2026-02-28");
});

test("9A ค่าค้างแยกตามรอบ: รอบ B บันทึก/ล้มไม่แทนหรือล้างค่าค้างของรอบ A; ต่างบริบททิ้งเฉพาะของบริบทเดิม", () => {
  const key = contextKey("u", "r", "2026-11-09")!;
  const other = contextKey("u", "r", "2026-11-10")!;
  let map: PendingMap = {};
  // A ล้ม
  map = withPending(map, { key, roundId: "a#1", changes: mergeRoundChanges(map, key, "a#1", [{ studentId: "s1", mark: { status: "done" } }]), message: "x" });
  // B ล้ม → A ยังอยู่
  map = withPending(map, { key, roundId: "b#1", changes: mergeRoundChanges(map, key, "b#1", [{ studentId: "s2", mark: null }]), message: "x" });
  assert.deepEqual(pendingFor(map, key, "a#1"), { s1: { status: "done" } });
  assert.deepEqual(pendingFor(map, key, "b#1"), { s2: null });
  // แก้ A เพิ่ม → รวมเฉพาะของ A
  assert.deepEqual(mergeRoundChanges(map, key, "a#1", [{ studentId: "s3", mark: { status: "not_done" } }]), { s1: { status: "done" }, s3: { status: "not_done" } });
  // B สำเร็จ → ล้างเฉพาะ B
  map = withoutPending(map, key, "b#1");
  assert.deepEqual(Object.keys(map).length, 1);
  assert.deepEqual(pendingFor(map, key, "a#1"), { s1: { status: "done" } });
  assert.equal(pendingCount(pendingInContext(map, key)), 1);
  // บริบทอื่นไม่เห็นค่าค้างนี้ และเปลี่ยนบริบททิ้งของเดิม
  assert.deepEqual(pendingInContext(map, other), []);
  const moved = keepContext(map, other);
  assert.equal(moved.dropped, 1);
  assert.deepEqual(moved.map, {});
  assert.equal(keepContext(map, key).dropped, 0);
  assert.equal(contextKey(null, "r", "2026-11-09"), null);
});

test("ป้ายสถานะตามชนิด; ที่มาของค่าที่ครูไม่ได้กรอกเอง; แป้นลัดไม่ซ้ำ", () => {
  assert.deepEqual(statusOptions("routine").map((o) => o.label), ["ทำ", "ไม่ได้ทำ", "ยกเว้น"]);
  assert.deepEqual(statusOptions("attendance").map((o) => o.key), ["1", "2", "3", "4"]);
  assert.equal(markText("attendance", { status: "present", late: true, arrivedAt: "08:40" }), "มา · สาย 08:40");
  assert.equal(markText("attendance", { status: "leave", leaveType: "sick" }), "ลาป่วย");
  assert.equal(markText("routine", null), "ยังไม่เช็ค");
  assert.equal(sourceLabel({ status: "present", source: "teacher" }), null);
  assert.equal(sourceLabel({ status: "present", source: "bulk" }), "จากเช็คทั้งห้อง");
});
