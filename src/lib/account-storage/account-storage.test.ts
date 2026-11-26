// Usage: npx tsx --test src/lib/account-storage/account-storage.test.ts
// SYSTEM-6 / B5A: storage contract แยกบัญชี + ข้อมูลเก่า legacy-unowned (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import { accountKey, readAccountJson, writeAccountJson, type StorageLike } from "./account-storage";
import {
  loadAccountAssignments,
  loadAccountGradebook,
  readAccountActiveRoom,
  saveAccountAssignments,
  saveAccountGradebookScores,
  writeAccountActiveRoom,
} from "./teacher-work-store";
import { applyLegacyImport, planLegacyImport, LEGACY_ASSIGNMENTS_KEY } from "./legacy-teacher-work";
import type { AssignmentItem } from "@/lib/assignments-data";

function memoryStorage(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  let writes = 0;
  const storage: StorageLike & { failWrites?: boolean } = {
    getItem: (k) => (data.has(k) ? data.get(k)! : null),
    setItem: (k, v) => {
      if (storage.failWrites) throw new Error("QuotaExceededError");
      writes++;
      data.set(k, v);
    },
    removeItem: (k) => {
      writes++;
      data.delete(k);
    },
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return { storage, data, writes: () => writes };
}

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const ROOM_A = "a1000000-0000-4000-8000-0000000000a1";
const ROOM_B = "b1000000-0000-4000-8000-0000000000b1";

const assignment = (id: string, classroomId: string, extra: Partial<AssignmentItem> = {}): AssignmentItem => ({
  id,
  title: `SYN ${id}`,
  description: "",
  classroomId,
  roomName: "SYN",
  subjectName: "SYN",
  category: "homework",
  dueDate: "2026-11-06",
  dueTime: "16:00",
  maxScore: 10,
  createdAt: "2026-11-06",
  submissions: {},
  ...extra,
});

test("ไม่มีตัวตน → ไม่อ่าน/ไม่เขียน (unauthenticated) และไม่แตะ storage", () => {
  const m = memoryStorage();
  for (const id of [null, undefined, "", "a b", "x".repeat(200)]) {
    assert.equal(accountKey(id, "x"), null);
    const w = writeAccountJson(m.storage, id, "x", 1);
    assert.equal(w.ok, false);
    assert.equal(!w.ok && w.code, "unauthenticated");
    const r = loadAccountAssignments(id, m.storage);
    assert.equal(!r.ok && r.code, "unauthenticated");
  }
  assert.equal(m.writes(), 0);
});

test("A/B ใช้เครื่องเดียวกัน: ข้อมูลแยกคีย์ ไม่เห็นและไม่ทับกัน", () => {
  const m = memoryStorage();
  assert.ok(saveAccountAssignments(A, [assignment("t-a", ROOM_A)], m.storage).ok);
  assert.ok(saveAccountAssignments(B, [assignment("t-b", ROOM_B)], m.storage).ok);
  const a = loadAccountAssignments(A, m.storage);
  const b = loadAccountAssignments(B, m.storage);
  assert.deepEqual(a.ok && a.value.map((x) => x.id), ["t-a"]);
  assert.deepEqual(b.ok && b.value.map((x) => x.id), ["t-b"]);
  assert.ok(saveAccountGradebookScores(A, ROOM_A, { s1: { a1: 0, a2: null } }, m.storage).ok);
  const gA = loadAccountGradebook(A, ROOM_A, m.storage);
  const gB = loadAccountGradebook(B, ROOM_A, m.storage);
  assert.deepEqual(gA.ok && gA.value.scores, { s1: { a1: 0, a2: null } }, "0 stays 0, null stays null");
  assert.equal(gB.ok && gB.value.scores, null);
  writeAccountActiveRoom(A, ROOM_A, "SYN", m.storage);
  assert.equal(readAccountActiveRoom(A, m.storage), ROOM_A);
  assert.equal(readAccountActiveRoom(B, m.storage), null);
});

test("บัญชีใหม่เริ่มว่าง ไม่ seed งาน/คะแนนตัวอย่าง และไม่อ่านคีย์ global เดิม", () => {
  const m = memoryStorage({
    [LEGACY_ASSIGNMENTS_KEY]: JSON.stringify([assignment("legacy-1", ROOM_A)]),
    [`gradebook_scores_${ROOM_A}`]: JSON.stringify({ s1: { a1: 9 } }),
  });
  const a = loadAccountAssignments(A, m.storage);
  assert.deepEqual(a.ok && a.value, []);
  const g = loadAccountGradebook(A, ROOM_A, m.storage);
  assert.deepEqual(g.ok && g.value, { assignments: null, scores: null, provenance: null });
});

test("storage เสีย/บันทึกไม่ได้ → error ไม่ใช่สำเร็จ", () => {
  const m = memoryStorage({ [accountKey(A, "assignments.v1")!]: "{not json" });
  const r = loadAccountAssignments(A, m.storage);
  assert.equal(!r.ok && r.code, "corrupt");
  m.storage.failWrites = true;
  const w = saveAccountAssignments(A, [], m.storage);
  assert.equal(!w.ok && w.code, "write-failed");
  assert.equal(!saveAccountGradebookScores(A, ROOM_A, { s: { a: Number.NaN } }, m.storage).ok, true, "invalid score rejected");
  const blocked = readAccountJson(null, A, "x", (v): v is number => typeof v === "number");
  assert.equal(!blocked.ok && blocked.code, "unavailable");
});

test("legacy: ไม่ปรากฏจนยืนยัน · เฉพาะห้องของบัญชี · ยกเลิกไม่เปลี่ยนข้อมูล · ยืนยันแล้วเข้าเฉพาะบัญชีที่เลือก ต้นฉบับยังอยู่ · กันซ้ำ", () => {
  const legacyAssignments = JSON.stringify([assignment("legacy-1", ROOM_A), assignment("legacy-b", ROOM_B), assignment("demo", "demo-room-1")]);
  const legacyScores = JSON.stringify({ s1: { a1: 0, a2: null }, ghost: { a1: 7 } });
  const m = memoryStorage({ [LEGACY_ASSIGNMENTS_KEY]: legacyAssignments, [`gradebook_scores_${ROOM_A}`]: legacyScores });
  const before = new Map(m.data);
  const owned = new Map([[ROOM_A, new Set(["s1"])]]);

  const plan = planLegacyImport(m.storage, A, owned);
  assert.ok(plan.ok);
  const byClass = plan.ok ? plan.value.map((e) => `${e.kind}:${e.classId}:${e.status}`) : [];
  assert.deepEqual(byClass.sort(), [
    `assignment:${ROOM_A}:importable`,
    `assignment:${ROOM_B}:not-owned`,
    "assignment:demo-room-1:not-owned",
    `gradebook:${ROOM_A}:importable`,
  ].sort());
  assert.deepEqual(m.data, before, "preview writes nothing");
  assert.deepEqual(loadAccountAssignments(A, m.storage).ok && loadAccountAssignments(A, m.storage), { ok: true, value: [] });

  // ยกเลิก = ไม่เรียก apply; เลือกว่าง = ไม่เปลี่ยนอะไร
  const none = applyLegacyImport(m.storage, A, owned, []);
  assert.ok(none.ok);
  assert.deepEqual(m.data, before);

  // เลือกทั้งหมด รวมรายการของห้องอื่น → นำเข้าเฉพาะห้องของบัญชี
  const keys = plan.ok ? plan.value.map((e) => e.key) : [];
  const done = applyLegacyImport(m.storage, A, owned, keys, new Date("2026-11-06T00:00:00Z"));
  assert.ok(done.ok);
  assert.equal(done.ok && done.value.importedAssignments, 1);
  assert.deepEqual(done.ok && done.value.importedGradebooks, [ROOM_A]);
  assert.equal(m.data.get(LEGACY_ASSIGNMENTS_KEY), legacyAssignments, "original untouched");
  assert.equal(m.data.get(`gradebook_scores_${ROOM_A}`), legacyScores, "original untouched");
  const g = loadAccountGradebook(A, ROOM_A, m.storage);
  assert.deepEqual(g.ok && g.value.scores, { s1: { a1: 0, a2: null } }, "0/null kept; non-roster student dropped");
  assert.equal(g.ok && g.value.provenance?.source, "legacy-unowned-import");
  assert.equal(loadAccountAssignments(B, m.storage).ok && (loadAccountAssignments(B, m.storage) as { value: unknown[] }).value.length, 0, "B untouched");

  // นำเข้าซ้ำ → already-imported ไม่เพิ่มซ้ำ
  const again = planLegacyImport(m.storage, A, owned);
  assert.ok(again.ok && again.value.filter((e) => e.classId === ROOM_A).every((e) => e.status === "already-imported"));
  const second = applyLegacyImport(m.storage, A, owned, keys);
  assert.equal(second.ok && second.value.importedAssignments, 0);
  const list = loadAccountAssignments(A, m.storage);
  assert.equal(list.ok && list.value.length, 1);
});

test("legacy ชนกับข้อมูลปัจจุบัน → conflict ไม่ทับเงียบ", () => {
  const m = memoryStorage({
    [LEGACY_ASSIGNMENTS_KEY]: JSON.stringify([assignment("same-id", ROOM_A, { title: "SYN LEGACY" })]),
    [`gradebook_scores_${ROOM_A}`]: JSON.stringify({ s1: { a1: 3 } }),
  });
  saveAccountAssignments(A, [assignment("same-id", ROOM_A, { title: "SYN CURRENT" })], m.storage);
  saveAccountGradebookScores(A, ROOM_A, { s1: { a1: 9 } }, m.storage);
  const owned = new Map([[ROOM_A, new Set(["s1"])]]);
  const plan = planLegacyImport(m.storage, A, owned);
  assert.ok(plan.ok && plan.value.every((e) => e.status === "conflict"));
  const res = applyLegacyImport(m.storage, A, owned, plan.ok ? plan.value.map((e) => e.key) : []);
  assert.ok(res.ok && res.value.skipped.length === 2);
  const cur = loadAccountAssignments(A, m.storage);
  assert.equal(cur.ok && cur.value[0].title, "SYN CURRENT");
  const g = loadAccountGradebook(A, ROOM_A, m.storage);
  assert.deepEqual(g.ok && g.value.scores, { s1: { a1: 9 } });
});

test("legacy: ไม่มีตัวตน → ไม่วางแผน/ไม่นำเข้า", () => {
  const m = memoryStorage({ [LEGACY_ASSIGNMENTS_KEY]: JSON.stringify([assignment("x", ROOM_A)]) });
  const plan = planLegacyImport(m.storage, null, new Map([[ROOM_A, new Set()]]));
  assert.equal(!plan.ok && plan.code, "unauthenticated");
  const res = applyLegacyImport(m.storage, null, new Map([[ROOM_A, new Set()]]), ["assignment:x"]);
  assert.equal(res.ok, false);
  assert.equal(m.writes(), 0);
});
