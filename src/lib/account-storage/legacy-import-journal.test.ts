// Usage: npx tsx --test src/lib/account-storage/legacy-import-journal.test.ts
// SYSTEM-6A: นำเข้าข้อมูลเก่าล้มเหลวทุกขั้นการเขียน → ไม่เหลือคะแนนที่ไม่มีป้ายที่มา, กู้คืน/ลองใหม่ได้, ไม่ทับข้อมูลครู (ข้อมูลสังเคราะห์)
import { test } from "node:test";
import assert from "node:assert/strict";
import { accountKey, type StorageLike } from "./account-storage";
import { loadAccountAssignments, loadAccountGradebook, saveAccountAssignments } from "./teacher-work-store";
import {
  applyLegacyImport,
  planLegacyImport,
  LEGACY_ASSIGNMENTS_KEY,
  LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX,
  LEGACY_GRADEBOOK_SCORES_PREFIX,
} from "./legacy-teacher-work";
import { LEGACY_JOURNAL_NAME } from "./legacy-import-journal";
import type { AssignmentItem } from "@/lib/assignments-data";

const A = "aaaaaaaa-0000-4000-8000-0000000006a1";
const ROOM = "a6100000-0000-4000-8000-0000000006aa";
const S1 = "58100000-0000-4000-8000-000000000001";
const S2 = "58100000-0000-4000-8000-000000000002";

type FaultStorage = StorageLike & {
  data: Map<string, string>;
  /** setItem ครั้งที่ n (นับจาก 1 หลัง arm) โยน QuotaExceededError */
  failSetAt: number | null;
  /** หลังล้มครั้งแรก: setItem/removeItem ล้มทุกครั้ง (จำลองย้อนกลับไม่ได้/ปิดแท็บกลางทาง) */
  stuck: boolean;
  stuckAfterFail: boolean;
  failRemoveOnce: string | null;
  sets: number;
  setKeys: string[];
};

function faultStorage(seed: Record<string, string>): FaultStorage {
  const s: FaultStorage = {
    data: new Map(Object.entries(seed)),
    failSetAt: null,
    stuck: false,
    stuckAfterFail: false,
    failRemoveOnce: null,
    sets: 0,
    setKeys: [],
    getItem: (k) => (s.data.has(k) ? s.data.get(k)! : null),
    setItem: (k, v) => {
      if (s.stuck) throw new Error("QuotaExceededError");
      s.sets += 1;
      if (s.failSetAt !== null && s.sets === s.failSetAt) {
        if (s.stuckAfterFail) s.stuck = true;
        throw new Error("QuotaExceededError");
      }
      s.setKeys.push(k);
      s.data.set(k, v);
    },
    removeItem: (k) => {
      if (s.stuck) throw new Error("blocked");
      if (s.failRemoveOnce && k.endsWith(s.failRemoveOnce)) {
        s.failRemoveOnce = null;
        throw new Error("blocked");
      }
      s.data.delete(k);
    },
    key: (i) => [...s.data.keys()][i] ?? null,
    get length() {
      return s.data.size;
    },
  };
  return s;
}

const item = (id: string, extra: Partial<AssignmentItem> = {}): AssignmentItem => ({
  id,
  title: `SYN ${id}`,
  description: "",
  classroomId: ROOM,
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

const LEGACY_LIST = JSON.stringify([item("legacy-1")]);
const LEGACY_GB_ASSIGNMENTS = JSON.stringify([{ id: "a1", title: "SYN legacy", category: "homework", maxScore: 10, weight: 10 }]);
const LEGACY_GB_SCORES = JSON.stringify({ [S1]: { a1: 6 }, [S2]: { a1: 0 }, ghost: { a1: 9 } });
const owned = new Map([[ROOM, new Set([S1, S2])]]);

/** บัญชีที่มีงานของครูเอง (มีภาพแนบ) + ข้อมูลเก่าที่นำเข้าได้ 2 รายการ */
function setup() {
  const s = faultStorage({
    [LEGACY_ASSIGNMENTS_KEY]: LEGACY_LIST,
    [LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX + ROOM]: LEGACY_GB_ASSIGNMENTS,
    [LEGACY_GRADEBOOK_SCORES_PREFIX + ROOM]: LEGACY_GB_SCORES,
  });
  const own = item("teacher-own", { submissions: { [S1]: { status: "on_time", score: 0, image: "data:image/png;base64,SYN" } } });
  assert.ok(saveAccountAssignments(A, [own], s).ok);
  const ownRaw = s.data.get(accountKey(A, "assignments.v1")!)!;
  const plan = planLegacyImport(s, A, owned);
  assert.ok(plan.ok);
  const keys = plan.ok ? plan.value.map((e) => e.key) : [];
  assert.equal(keys.length, 2);
  assert.ok(plan.ok && plan.value.every((e) => e.status === "importable"));
  s.sets = 0;
  s.setKeys = [];
  return { s, keys, ownRaw };
}

function assertCleanAndLegacyUntouched(s: FaultStorage, ownRaw: string, label: string) {
  const g = loadAccountGradebook(A, ROOM, s);
  assert.ok(g.ok, `${label}: load ok`);
  assert.deepEqual(g.ok && g.value, { assignments: null, scores: null, provenance: null }, `${label}: no half-imported data`);
  const list = loadAccountAssignments(A, s);
  assert.deepEqual(list.ok && list.value.map((a) => a.id), ["teacher-own"], `${label}: teacher list unchanged`);
  assert.equal(s.data.get(accountKey(A, "assignments.v1")!), ownRaw, `${label}: teacher list byte-identical (image kept)`);
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), false, `${label}: journal cleared`);
  assert.equal(s.data.has(accountKey(A, "legacy.imports.v1")!), false, `${label}: import log not written`);
  assert.equal(s.data.get(LEGACY_ASSIGNMENTS_KEY), LEGACY_LIST);
  assert.equal(s.data.get(LEGACY_GRADEBOOK_ASSIGNMENTS_PREFIX + ROOM), LEGACY_GB_ASSIGNMENTS);
  assert.equal(s.data.get(LEGACY_GRADEBOOK_SCORES_PREFIX + ROOM), LEGACY_GB_SCORES);
  const replan = planLegacyImport(s, A, owned);
  assert.ok(replan.ok && replan.value.every((e) => e.status === "importable"), `${label}: retry not blocked by conflict`);
}

function assertImported(s: FaultStorage, label: string) {
  const g = loadAccountGradebook(A, ROOM, s);
  assert.ok(g.ok, label);
  assert.equal(g.ok && g.value.provenance?.source, "legacy-unowned-import", `${label}: provenance present`);
  assert.deepEqual(g.ok && g.value.scores, { [S1]: { a1: 6 }, [S2]: { a1: 0 } }, `${label}: 0 stays 0, ghost dropped`);
  const list = loadAccountAssignments(A, s);
  assert.deepEqual(list.ok && list.value.map((a) => a.id), ["teacher-own", "legacy-1"], label);
  const replan = planLegacyImport(s, A, owned);
  assert.ok(replan.ok && replan.value.every((e) => e.status === "already-imported"), `${label}: no re-import`);
}

test("นำเข้าสำเร็จ: ลำดับเขียน journal → provenance → ชิ้นงาน → คะแนน → list → log แล้วลบ journal", () => {
  const { s, keys } = setup();
  const res = applyLegacyImport(s, A, owned, keys, new Date("2026-11-06T00:00:00Z"));
  assert.ok(res.ok);
  const prefix = accountKey(A, "x")!.slice(0, -1);
  const names = s.setKeys.map((k) => k.slice(prefix.length));
  assert.deepEqual(names, [
    LEGACY_JOURNAL_NAME,
    `gradebook.provenance.v1:${ROOM}`,
    `gradebook.assignments.v1:${ROOM}`,
    `gradebook.scores.v1:${ROOM}`,
    "assignments.v1",
    "legacy.imports.v1",
  ]);
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), false);
  assertImported(s, "success");
});

for (const [step, label] of [
  [1, "journal"],
  [2, "provenance"],
  [3, "gradebook assignments"],
  [4, "scores"],
  [5, "assignment list"],
  [6, "import log"],
] as const) {
  test(`quota ล้มตอนเขียน ${label} → error, ย้อนกลับครบ, ลองใหม่สำเร็จ`, () => {
    const { s, keys, ownRaw } = setup();
    s.failSetAt = step;
    const res = applyLegacyImport(s, A, owned, keys);
    assert.equal(res.ok, false, label);
    assert.equal(!res.ok && res.code, "write-failed");
    s.failSetAt = null;
    assertCleanAndLegacyUntouched(s, ownRaw, label);
    const retry = applyLegacyImport(s, A, owned, keys);
    assert.ok(retry.ok, `${label}: retry ok`);
    assertImported(s, `${label} retry`);
  });
}

for (const [step, label] of [
  [2, "provenance"],
  [4, "scores"],
  [5, "assignment list"],
  [6, "import log"],
] as const) {
  test(`ล้มตอนเขียน ${label} และย้อนกลับไม่ได้ (พื้นที่ยังเต็ม) → ผู้อ่านได้ error ไม่ใช่คะแนนที่ไม่มีป้าย · พื้นที่กลับมาแล้วกู้ได้`, () => {
    const { s, keys, ownRaw } = setup();
    s.failSetAt = step;
    s.stuckAfterFail = true;
    const res = applyLegacyImport(s, A, owned, keys);
    assert.equal(res.ok, false);
    assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), true, "journal kept for recovery");
    const g = loadAccountGradebook(A, ROOM, s);
    assert.equal(g.ok, false, `${label}: half-imported gradebook must not load as normal data`);
    const list = loadAccountAssignments(A, s);
    assert.equal(list.ok, false, `${label}: half-imported list must not load as normal data`);
    const plan = planLegacyImport(s, A, owned);
    assert.equal(plan.ok, false, `${label}: plan blocked until recovery`);
    // พื้นที่กลับมา: การอ่านครั้งถัดไปกู้คืนเอง แล้วนำเข้าใหม่ได้
    s.stuck = false;
    s.failSetAt = null;
    assertCleanAndLegacyUntouched(s, ownRaw, `${label} recovered`);
    assert.ok(applyLegacyImport(s, A, owned, keys).ok);
    assertImported(s, `${label} retry`);
  });
}

test("commit แล้วแต่ลบ journal ไม่สำเร็จ → ผลสำเร็จ, การอ่านครั้งถัดไปล้าง journal และแสดงข้อมูลพร้อมที่มา", () => {
  const { s, keys } = setup();
  s.failRemoveOnce = LEGACY_JOURNAL_NAME;
  const res = applyLegacyImport(s, A, owned, keys);
  assert.ok(res.ok);
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), true);
  assertImported(s, "committed");
  assert.equal(s.data.has(accountKey(A, LEGACY_JOURNAL_NAME)!), false);
});

test("journal ค้างแต่ครูแก้คะแนนหลังจากนั้น (ค่าไม่ตรงค่าที่นำเข้า) → ไม่ทับข้อมูลครู และแจ้ง error", () => {
  const { s, keys } = setup();
  s.failSetAt = 6; // log ล้ม
  s.stuckAfterFail = true;
  assert.equal(applyLegacyImport(s, A, owned, keys).ok, false);
  s.stuck = false;
  s.failSetAt = null;
  const scoresKey = accountKey(A, `gradebook.scores.v1:${ROOM}`)!;
  const teacher = JSON.stringify({ [S1]: { a1: 3 } });
  s.data.set(scoresKey, teacher);
  const g = loadAccountGradebook(A, ROOM, s);
  assert.equal(g.ok, false);
  assert.equal(s.data.get(scoresKey), teacher, "teacher value not overwritten");
});

test("journal เสียหาย → ไม่แสดงข้อมูลบัญชี (corrupt) และไม่ลบอะไร", () => {
  const { s } = setup();
  s.data.set(accountKey(A, LEGACY_JOURNAL_NAME)!, "{not json");
  const g = loadAccountGradebook(A, ROOM, s);
  assert.equal(!g.ok && g.code, "corrupt");
  assert.equal(s.data.get(accountKey(A, LEGACY_JOURNAL_NAME)!), "{not json");
});
